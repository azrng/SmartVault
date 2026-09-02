using Microsoft.Data.Sqlite;

namespace SmartVault.Sidecar.Db;

/// <summary>
/// SQLite 初始化、迁移与种子。连接在进程内复用（sidecar 串行处理请求，无并发）。
/// 数据库文件置于用户 LocalApplicationData/SmartVault 下，不硬编码绝对路径。
/// </summary>
public static class Database
{
    /// <summary>进程内复用的 SQLite 连接（sidecar 串行处理，无并发）。</summary>
    public static SqliteConnection Connection { get; private set; } = null!;

    /// <summary>当前数据库文件完整路径。</summary>
    public static string DbPath { get; private set; } = string.Empty;

    /// <summary>打开数据库、执行迁移与首次种子数据。</summary>
    /// <remarks>
    /// 数据目录优先级：环境变量 SMARTVAULT_DATA_DIR → 默认 %LOCALAPPDATA%\SmartVault。
    /// </remarks>
    public static void Initialize()
    {
        var dir = Environment.GetEnvironmentVariable("SMARTVAULT_DATA_DIR");
        if (string.IsNullOrWhiteSpace(dir))
        {
            dir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "SmartVault");
        }
        Directory.CreateDirectory(dir);
        DbPath = Path.Combine(dir, "smartvault.db");
        var connStr = new SqliteConnectionStringBuilder
        {
            DataSource = DbPath,
            Mode = SqliteOpenMode.ReadWriteCreate
        }.ToString();

        Connection = new SqliteConnection(connStr);
        Connection.Open();

        Migrate();
        Seed();
    }

    private static void Execute(string sql)
    {
        using var cmd = Connection.CreateCommand();
        cmd.CommandText = sql;
        cmd.ExecuteNonQuery();
    }

    private static void Migrate()
    {
        foreach (var sql in SchemaSql)
        {
            Execute(sql);
        }
        // 兼容已存在的数据库：增量列
        AddColumnIfMissing("items", "remind_at", "TEXT");
        AddColumnIfMissing("items", "reminded_at", "TEXT");
        AddColumnIfMissing("items", "pinned_at", "TEXT");
        AddColumnIfMissing("items", "sort_order", "INTEGER NOT NULL DEFAULT 0");
        AddColumnIfMissing("items", "recurrence", "TEXT NOT NULL DEFAULT 'none'");
        AddColumnIfMissing("items", "planned_for_week", "TEXT");
        AddColumnIfMissing("items", "progress", "INTEGER NOT NULL DEFAULT 0");
        AddColumnIfMissing("items", "progress_before_completion", "INTEGER");
        AddColumnIfMissing("tags", "sort_order", "INTEGER NOT NULL DEFAULT 0");
        AddColumnIfMissing("categories", "sort_order", "INTEGER NOT NULL DEFAULT 0");
        EnsureActivityBaselines();
    }

    private static void AddColumnIfMissing(string table, string column, string type)
    {
        try
        {
            Execute($"ALTER TABLE {table} ADD COLUMN {column} {type}");
        }
        catch (SqliteException)
        {
            // 列已存在，忽略
        }
    }

    /// <summary>
    /// 为活动功能上线前已存在的事项补一条创建基线。
    /// 旧版只有当前状态，无法还原历史进度；基线只使用可确认的创建时间和当前内容。
    /// 使用稳定 ID，重复启动不会重复写入。
    /// </summary>
    private static void EnsureActivityBaselines()
    {
        Execute("""
            INSERT OR IGNORE INTO item_events
                (id, item_id, event_type, occurred_at, content_snapshot, from_progress, to_progress)
            SELECT i.id || '_created', i.id, 'created', i.created_at, i.content, NULL,
                   CASE WHEN i.kind = 'todo' THEN 0 ELSE NULL END
            FROM items i
            WHERE NOT EXISTS (
                SELECT 1 FROM item_events e
                WHERE e.item_id = i.id AND e.event_type = 'created'
            )
            """);
    }

    private static void Seed()
    {
        using var check = Connection.CreateCommand();
        check.CommandText = "SELECT COUNT(*) FROM items";
        var count = Convert.ToInt64(check.ExecuteScalar());
        if (count > 0)
        {
            return;
        }

        var now = DateTime.UtcNow;
        string Iso(int daysAgo, int hour = 10) =>
            new DateTime(now.Year, now.Month, now.Day, hour, 0, 0, DateTimeKind.Utc).AddDays(-daysAgo)
                .ToString("o");

        // 标签
        var tags = new (string id, string name, string color)[]
        {
            ("tag_eff", "效率", "#2563eb"),
            ("tag_ops", "运维", "#16a34a"),
            ("tag_mgmt", "内部管理", "#d97706"),
            ("tag_study", "学习", "#7c3aed")
        };
        foreach (var t in tags)
        {
            InsertTag(t.id, t.name, t.color);
        }

        // 分类
        InsertCategory("cat_ai", "AI 做的事情", "#2563eb", "🤖", "用 AI 推进的各种项目，横跨效率、运维、内部管理", 0);
        InsertCategory("cat_life", "生活琐事", "#16a34a", "🌿", string.Empty, 1);

        // 事项（与前端 mock 一致的示例）
        AddItem("item_1", "评估几款 AI 代码审查工具，选一个接入流水线", "todo", "q2", Iso(-2), null, Iso(0, 9), new[] { "tag_eff" }, new[] { "cat_ai" });
        AddItem("item_2", "想法：用 AI 做一个日报生成器，自动汇总昨天提交", "note", null, null, null, Iso(0, 11), new[] { "tag_eff" }, new[] { "cat_ai" });
        AddItem("item_3", "给运维脚本加自动告警，失败时通知到群", "todo", "q3", null, null, Iso(1, 14), new[] { "tag_ops" }, new[] { "cat_ai" });
        AddItem("item_4", "用 AI 重构内部管理后台，拆分臃肿的报表模块", "todo", "q2", null, Iso(1, 17), Iso(2, 9), new[] { "tag_mgmt" }, new[] { "cat_ai" });
        AddItem("item_5", "修复登录偶发闪退（高优先级）", "todo", "q1", Iso(0, 18), null, Iso(0, 8), new[] { "tag_mgmt" }, Array.Empty<string>());
        AddItem("item_6", "买一包耶加雪菲咖啡豆", "note", null, null, null, Iso(2, 20), Array.Empty<string>(), new[] { "cat_life" });
        AddItem("item_7", "整理云盘里三年前的旧文件", "todo", "q4", null, null, Iso(3, 15), Array.Empty<string>(), new[] { "cat_life" });
    }

    private static void InsertTag(string id, string name, string color)
    {
        using var cmd = Connection.CreateCommand();
        cmd.CommandText = "INSERT INTO tags (id, name, color) VALUES ($id, $name, $color)";
        cmd.Parameters.AddWithValue("$id", id);
        cmd.Parameters.AddWithValue("$name", name);
        cmd.Parameters.AddWithValue("$color", color);
        cmd.ExecuteNonQuery();
    }

    private static void InsertCategory(string id, string name, string color, string icon, string description, int sortOrder)
    {
        using var cmd = Connection.CreateCommand();
        cmd.CommandText = """
            INSERT INTO categories (id, name, color, icon, description, sort_order)
            VALUES ($id, $name, $color, $icon, $desc, $sort)
            """;
        cmd.Parameters.AddWithValue("$id", id);
        cmd.Parameters.AddWithValue("$name", name);
        cmd.Parameters.AddWithValue("$color", color);
        cmd.Parameters.AddWithValue("$icon", icon);
        cmd.Parameters.AddWithValue("$desc", description);
        cmd.Parameters.AddWithValue("$sort", sortOrder);
        cmd.ExecuteNonQuery();
    }

    private static void AddItem(
        string id, string content, string kind, string? quadrant,
        string? dueAt, string? doneAt, string createdAt,
        string[] tagIds, string[] categoryIds)
    {
        using (var cmd = Connection.CreateCommand())
        {
            cmd.CommandText = """
                INSERT INTO items (id, content, kind, quadrant, due_at, done_at, created_at, updated_at, archived_at)
                VALUES ($id, $content, $kind, $q, $due, $done, $created, $created, NULL)
                """;
            cmd.Parameters.AddWithValue("$id", id);
            cmd.Parameters.AddWithValue("$content", content);
            cmd.Parameters.AddWithValue("$kind", kind);
            cmd.Parameters.AddWithValue("$q", (object?)quadrant ?? DBNull.Value);
            cmd.Parameters.AddWithValue("$due", (object?)dueAt ?? DBNull.Value);
            cmd.Parameters.AddWithValue("$done", (object?)doneAt ?? DBNull.Value);
            cmd.Parameters.AddWithValue("$created", createdAt);
            cmd.ExecuteNonQuery();
        }

        foreach (var tagId in tagIds)
        {
            using var cmd = Connection.CreateCommand();
            cmd.CommandText = "INSERT OR IGNORE INTO item_tags (item_id, tag_id) VALUES ($item, $tag)";
            cmd.Parameters.AddWithValue("$item", id);
            cmd.Parameters.AddWithValue("$tag", tagId);
            cmd.ExecuteNonQuery();
        }

        foreach (var categoryId in categoryIds)
        {
            using var cmd = Connection.CreateCommand();
            cmd.CommandText = "INSERT OR IGNORE INTO item_categories (item_id, category_id) VALUES ($item, $cat)";
            cmd.Parameters.AddWithValue("$item", id);
            cmd.Parameters.AddWithValue("$cat", categoryId);
            cmd.ExecuteNonQuery();
        }

        using var activity = Connection.CreateCommand();
        activity.CommandText = """
            INSERT OR IGNORE INTO item_events
                (id, item_id, event_type, occurred_at, content_snapshot, from_progress, to_progress)
            VALUES ($id, $item, 'created', $occurred, $content, NULL, $progress)
            """;
        activity.Parameters.AddWithValue("$id", $"{id}_created");
        activity.Parameters.AddWithValue("$item", id);
        activity.Parameters.AddWithValue("$occurred", createdAt);
        activity.Parameters.AddWithValue("$content", content);
        activity.Parameters.AddWithValue("$progress", kind == "todo" ? 0 : DBNull.Value);
        activity.ExecuteNonQuery();
    }

    private static readonly string[] SchemaSql =
    {
        """
        CREATE TABLE IF NOT EXISTS items (
          id TEXT PRIMARY KEY,
          content TEXT NOT NULL,
          kind TEXT NOT NULL DEFAULT 'note',
          quadrant TEXT,
          due_at TEXT,
          done_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          archived_at TEXT,
          planned_for_week TEXT,
          progress INTEGER NOT NULL DEFAULT 0,
          progress_before_completion INTEGER
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS tags (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL UNIQUE,
          color TEXT NOT NULL DEFAULT '#64748b',
          sort_order INTEGER NOT NULL DEFAULT 0
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS item_events (
          id TEXT PRIMARY KEY,
          item_id TEXT NOT NULL,
          event_type TEXT NOT NULL,
          occurred_at TEXT NOT NULL,
          content_snapshot TEXT NOT NULL DEFAULT '',
          from_progress INTEGER,
          to_progress INTEGER
        )
        """,
        "CREATE INDEX IF NOT EXISTS idx_item_events_occurred_at ON item_events (occurred_at DESC, id DESC)",
        "CREATE INDEX IF NOT EXISTS idx_item_events_item_id ON item_events (item_id, occurred_at DESC)",
        """
        CREATE TABLE IF NOT EXISTS categories (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          color TEXT NOT NULL DEFAULT '#2563eb',
          icon TEXT NOT NULL DEFAULT '📂',
          description TEXT NOT NULL DEFAULT '',
          sort_order INTEGER NOT NULL DEFAULT 0
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS item_tags (
          item_id TEXT NOT NULL,
          tag_id TEXT NOT NULL,
          PRIMARY KEY (item_id, tag_id)
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS item_categories (
          item_id TEXT NOT NULL,
          category_id TEXT NOT NULL,
          PRIMARY KEY (item_id, category_id)
        )
        """
    };
}
