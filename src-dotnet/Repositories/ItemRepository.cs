using Microsoft.Data.Sqlite;
using SmartVault.Sidecar.Db;
using SmartVault.Sidecar.Models;

namespace SmartVault.Sidecar.Repositories;

/// <summary>事项表数据访问：查询、写入与关联标签/分类。</summary>
public sealed class ItemRepository
{
    /// <summary>按条件列出事项（时间倒序）。筛选逻辑与前端 mock listItems 对齐。</summary>
    public List<ItemDto> List(ItemListQuery query)
    {
        using var cmd = Database.Connection.CreateCommand();
        cmd.CommandText = "SELECT * FROM items WHERE 1=1";

        void Add(string clause)
        {
            cmd.CommandText += " AND " + clause;
        }
        void Param(string name, object value)
        {
            cmd.Parameters.AddWithValue(name, value);
        }

        if (query.Archived)
        {
            Add("archived_at IS NOT NULL");
        }
        else
        {
            Add("archived_at IS NULL");
        }

        if (query.Kind is "note" or "todo")
        {
            Add("kind = $kind");
            Param("$kind", query.Kind);
        }

        if (query.Quadrant is "q1" or "q2" or "q3" or "q4")
        {
            Add("quadrant = $q");
            Param("$q", query.Quadrant);
        }

        if (!string.IsNullOrEmpty(query.CategoryId) && query.CategoryId != "all")
        {
            Add("EXISTS (SELECT 1 FROM item_categories ic WHERE ic.item_id = items.id AND ic.category_id = $cat)");
            Param("$cat", query.CategoryId);
        }

        if (!string.IsNullOrEmpty(query.TagId) && query.TagId != "all")
        {
            Add("EXISTS (SELECT 1 FROM item_tags it WHERE it.item_id = items.id AND it.tag_id = $tag)");
            Param("$tag", query.TagId);
        }

        var keyword = query.Keyword?.Trim() ?? string.Empty;
        if (keyword.Length > 0)
        {
            Add("content LIKE $kw");
            Param("$kw", $"%{keyword}%");
        }

        if (query.Done == "open")
        {
            Add("done_at IS NULL");
        }
        else if (query.Done == "done")
        {
            Add("done_at IS NOT NULL");
        }

        // 置顶优先，再按象限内 sort_order，最后创建时间倒序
        cmd.CommandText += " ORDER BY CASE WHEN pinned_at IS NULL THEN 1 ELSE 0 END, pinned_at DESC, sort_order ASC, created_at DESC";

        var items = new List<ItemDto>();
        using (var reader = cmd.ExecuteReader())
        {
            while (reader.Read())
            {
                items.Add(ReadItemBase(reader));
            }
        }
        // 读取者已关闭，再装载关联（共享连接上不能嵌套 DataReader）
        foreach (var item in items)
        {
            AttachLinks(item);
        }
        return items;
    }

    /// <summary>按主键查找事项；不存在返回 null。</summary>
    public ItemDto? FindById(string id)
    {
        using var cmd = Database.Connection.CreateCommand();
        cmd.CommandText = "SELECT * FROM items WHERE id = $id LIMIT 1";
        cmd.Parameters.AddWithValue("$id", id);
        ItemDto? item = null;
        using (var reader = cmd.ExecuteReader())
        {
            if (reader.Read())
            {
                item = ReadItemBase(reader);
            }
        }
        if (item != null)
        {
            AttachLinks(item);
        }
        return item;
    }

    /// <summary>插入事项及其标签/分类关联（事务）。</summary>
    public void Insert(ItemDto item)
    {
        using var tx = Database.Connection.BeginTransaction();
        InsertRow(item);
        ReplaceLinks(item.Id, item.TagIds, item.CategoryIds, tx);
        tx.Commit();
    }

    /// <summary>更新字段与可选关联；改提醒时清空 reminded_at 以便重新触发。</summary>
    public void Update(
        string id,
        string? content,
        string? dueAt,
        string? remindAt,
        List<string>? tagIds,
        List<string>? categoryIds,
        string? recurrence = null)
    {
        using var tx = Database.Connection.BeginTransaction();
        // dueAt/remindAt 由编辑表单始终提供（字符串或 null=清空），故总是写入；改提醒时重置 reminded 以便重新触发
        var sets = new List<string> { "due_at = $due", "remind_at = $remind", "reminded_at = NULL", "updated_at = $updated" };
        using var cmd = Database.Connection.CreateCommand();
        cmd.Transaction = tx;
        cmd.Parameters.AddWithValue("$due", (object?)dueAt ?? DBNull.Value);
        cmd.Parameters.AddWithValue("$remind", (object?)remindAt ?? DBNull.Value);
        cmd.Parameters.AddWithValue("$updated", DateTime.UtcNow.ToString("o"));
        if (content != null)
        {
            sets.Add("content = $content");
            cmd.Parameters.AddWithValue("$content", content);
        }
        if (recurrence != null)
        {
            sets.Add("recurrence = $recurrence");
            cmd.Parameters.AddWithValue("$recurrence", recurrence);
        }
        cmd.CommandText = $"UPDATE items SET {string.Join(", ", sets)} WHERE id = $id";
        cmd.Parameters.AddWithValue("$id", id);
        cmd.ExecuteNonQuery();

        if (tagIds != null || categoryIds != null)
        {
            ReplaceLinks(id, tagIds, categoryIds, tx);
        }
        tx.Commit();
    }

    /// <summary>设置或取消置顶。</summary>
    public void SetPinned(string id, bool pinned)
    {
        using var cmd = Database.Connection.CreateCommand();
        cmd.CommandText = "UPDATE items SET pinned_at=$p, updated_at=$u WHERE id=$id";
        cmd.Parameters.AddWithValue("$p", pinned ? DateTime.UtcNow.ToString("o") : (object)DBNull.Value);
        cmd.Parameters.AddWithValue("$u", DateTime.UtcNow.ToString("o"));
        cmd.Parameters.AddWithValue("$id", id);
        cmd.ExecuteNonQuery();
    }

    /// <summary>按给定 id 顺序重写同一象限内的 sort_order。</summary>
    public void Reorder(string quadrant, List<string> orderedIds)
    {
        using var tx = Database.Connection.BeginTransaction();
        for (var i = 0; i < orderedIds.Count; i++)
        {
            using var cmd = Database.Connection.CreateCommand();
            cmd.Transaction = tx;
            cmd.CommandText = "UPDATE items SET sort_order=$s, updated_at=$u WHERE id=$id AND quadrant=$q";
            cmd.Parameters.AddWithValue("$s", i);
            cmd.Parameters.AddWithValue("$u", DateTime.UtcNow.ToString("o"));
            cmd.Parameters.AddWithValue("$id", orderedIds[i]);
            cmd.Parameters.AddWithValue("$q", quadrant);
            cmd.ExecuteNonQuery();
        }
        tx.Commit();
    }

    /// <summary>为事项追加标签（批量打标）。</summary>
    public void AddTags(string id, List<string> tagIds)
    {
        using var tx = Database.Connection.BeginTransaction();
        foreach (var tagId in tagIds)
        {
            using var cmd = Database.Connection.CreateCommand();
            cmd.Transaction = tx;
            cmd.CommandText = "INSERT OR IGNORE INTO item_tags (item_id, tag_id) VALUES ($item, $tag)";
            cmd.Parameters.AddWithValue("$item", id);
            cmd.Parameters.AddWithValue("$tag", tagId);
            cmd.ExecuteNonQuery();
        }
        using var touch = Database.Connection.CreateCommand();
        touch.Transaction = tx;
        touch.CommandText = "UPDATE items SET updated_at=$u WHERE id=$id";
        touch.Parameters.AddWithValue("$u", DateTime.UtcNow.ToString("o"));
        touch.Parameters.AddWithValue("$id", id);
        touch.ExecuteNonQuery();
        tx.Commit();
    }

    /// <summary>note↔todo 互转；todo→note 时清空象限、截止、完成与提醒。</summary>
    public void Convert(string id, ItemKind targetKind, Quadrant? quadrant)
    {
        using var cmd = Database.Connection.CreateCommand();
        if (targetKind == ItemKind.Todo)
        {
            cmd.CommandText = "UPDATE items SET kind='todo', quadrant=$q, updated_at=$u WHERE id=$id";
            cmd.Parameters.AddWithValue("$q", (object?)(quadrant?.ToString().ToLowerInvariant()) ?? DBNull.Value);
        }
        else
        {
            cmd.CommandText = "UPDATE items SET kind='note', quadrant=NULL, due_at=NULL, done_at=NULL, remind_at=NULL, reminded_at=NULL, updated_at=$u WHERE id=$id";
        }
        cmd.Parameters.AddWithValue("$u", DateTime.UtcNow.ToString("o"));
        cmd.Parameters.AddWithValue("$id", id);
        cmd.ExecuteNonQuery();
    }

    /// <summary>拖拽改象限；若原为 note 则同时转为 todo（Q10）。</summary>
    public void MoveQuadrant(string id, Quadrant quadrant)
    {
        using var cmd = Database.Connection.CreateCommand();
        cmd.CommandText = """
            UPDATE items
            SET kind = CASE WHEN kind='note' THEN 'todo' ELSE kind END,
                quadrant = $q,
                updated_at = $u
            WHERE id = $id
            """;
        cmd.Parameters.AddWithValue("$q", quadrant.ToString().ToLowerInvariant());
        cmd.Parameters.AddWithValue("$u", DateTime.UtcNow.ToString("o"));
        cmd.Parameters.AddWithValue("$id", id);
        cmd.ExecuteNonQuery();
    }

    /// <summary>设置或清除完成时间。</summary>
    public void SetDone(string id, bool done)
    {
        using var cmd = Database.Connection.CreateCommand();
        cmd.CommandText = "UPDATE items SET done_at=$d, updated_at=$u WHERE id=$id";
        cmd.Parameters.AddWithValue("$d", done ? DateTime.UtcNow.ToString("o") : (object)DBNull.Value);
        cmd.Parameters.AddWithValue("$u", DateTime.UtcNow.ToString("o"));
        cmd.Parameters.AddWithValue("$id", id);
        cmd.ExecuteNonQuery();
    }

    /// <summary>设置或清除归档时间。</summary>
    public void SetArchived(string id, bool archived)
    {
        using var cmd = Database.Connection.CreateCommand();
        cmd.CommandText = "UPDATE items SET archived_at=$a, updated_at=$u WHERE id=$id";
        cmd.Parameters.AddWithValue("$a", archived ? DateTime.UtcNow.ToString("o") : (object)DBNull.Value);
        cmd.Parameters.AddWithValue("$u", DateTime.UtcNow.ToString("o"));
        cmd.Parameters.AddWithValue("$id", id);
        cmd.ExecuteNonQuery();
    }

    /// <summary>已到点且未提醒过的事项（未完成、未归档），按提醒时间升序。</summary>
    public List<ItemDto> ListDueReminders()
    {
        var items = new List<ItemDto>();
        using var cmd = Database.Connection.CreateCommand();
        cmd.CommandText = """
            SELECT * FROM items
            WHERE remind_at IS NOT NULL
              AND reminded_at IS NULL
              AND remind_at <= $now
              AND done_at IS NULL
              AND archived_at IS NULL
            ORDER BY remind_at ASC
            """;
        cmd.Parameters.AddWithValue("$now", DateTime.UtcNow.ToString("o"));
        using (var reader = cmd.ExecuteReader())
        {
            while (reader.Read())
            {
                items.Add(ReadItemBase(reader));
            }
        }
        foreach (var item in items)
        {
            AttachLinks(item);
        }
        return items;
    }

    /// <summary>写入 reminded_at，表示已推送过提醒。</summary>
    public void MarkReminded(string id)
    {
        using var cmd = Database.Connection.CreateCommand();
        cmd.CommandText = "UPDATE items SET reminded_at = $now WHERE id = $id";
        cmd.Parameters.AddWithValue("$now", DateTime.UtcNow.ToString("o"));
        cmd.Parameters.AddWithValue("$id", id);
        cmd.ExecuteNonQuery();
    }

    /// <summary>返回事项所属分类 id 列表。</summary>
    public List<string> CategoryIdsOf(string id)
    {
        return LinkIds(id, "item_categories", "category_id");
    }

    private static ItemDto ReadItemBase(SqliteDataReader reader)
    {
        var id = reader.GetString(reader.GetOrdinal("id"));
        return new ItemDto
        {
            Id = id,
            Content = reader.GetString(reader.GetOrdinal("content")),
            Kind = Enum.Parse<ItemKind>(reader.GetString(reader.GetOrdinal("kind")), true),
            Quadrant = reader.IsDBNull(reader.GetOrdinal("quadrant"))
                ? null
                : Enum.Parse<Quadrant>(reader.GetString(reader.GetOrdinal("quadrant")), true),
            DueAt = reader.IsDBNull(reader.GetOrdinal("due_at")) ? null : reader.GetString(reader.GetOrdinal("due_at")),
            DoneAt = reader.IsDBNull(reader.GetOrdinal("done_at")) ? null : reader.GetString(reader.GetOrdinal("done_at")),
            CreatedAt = reader.GetString(reader.GetOrdinal("created_at")),
            UpdatedAt = reader.GetString(reader.GetOrdinal("updated_at")),
            ArchivedAt = reader.IsDBNull(reader.GetOrdinal("archived_at"))
                ? null
                : reader.GetString(reader.GetOrdinal("archived_at")),
            RemindAt = OptionalText(reader, "remind_at"),
            RemindedAt = OptionalText(reader, "reminded_at"),
            PinnedAt = OptionalText(reader, "pinned_at"),
            SortOrder = OptionalInt(reader, "sort_order"),
            Recurrence = OptionalText(reader, "recurrence") ?? "none"
        };
    }

    private static string? OptionalText(SqliteDataReader reader, string column)
    {
        try
        {
            var ord = reader.GetOrdinal(column);
            return reader.IsDBNull(ord) ? null : reader.GetString(ord);
        }
        catch (IndexOutOfRangeException)
        {
            return null;
        }
    }

    private static int OptionalInt(SqliteDataReader reader, string column)
    {
        try
        {
            var ord = reader.GetOrdinal(column);
            return reader.IsDBNull(ord) ? 0 : System.Convert.ToInt32(reader.GetValue(ord));
        }
        catch (IndexOutOfRangeException)
        {
            return 0;
        }
    }

    private static void AttachLinks(ItemDto item)
    {
        item.TagIds = LinkIds(item.Id, "item_tags", "tag_id");
        item.CategoryIds = LinkIds(item.Id, "item_categories", "category_id");
    }

    private static void InsertRow(ItemDto item)
    {
        using var cmd = Database.Connection.CreateCommand();
        cmd.CommandText = """
            INSERT INTO items (id, content, kind, quadrant, due_at, done_at, remind_at, created_at, updated_at, archived_at, pinned_at, sort_order, recurrence)
            VALUES ($id, $content, $kind, $q, $due, $done, $remind, $created, $created, $archived, $pinned, $sort, $recurrence)
            """;
        cmd.Parameters.AddWithValue("$id", item.Id);
        cmd.Parameters.AddWithValue("$content", item.Content);
        cmd.Parameters.AddWithValue("$kind", item.Kind.ToString().ToLowerInvariant());
        cmd.Parameters.AddWithValue("$q", (object?)(item.Quadrant?.ToString().ToLowerInvariant()) ?? DBNull.Value);
        cmd.Parameters.AddWithValue("$due", (object?)item.DueAt ?? DBNull.Value);
        cmd.Parameters.AddWithValue("$done", (object?)item.DoneAt ?? DBNull.Value);
        cmd.Parameters.AddWithValue("$remind", (object?)item.RemindAt ?? DBNull.Value);
        cmd.Parameters.AddWithValue("$created", item.CreatedAt);
        cmd.Parameters.AddWithValue("$archived", (object?)item.ArchivedAt ?? DBNull.Value);
        cmd.Parameters.AddWithValue("$pinned", (object?)item.PinnedAt ?? DBNull.Value);
        cmd.Parameters.AddWithValue("$sort", item.SortOrder);
        cmd.Parameters.AddWithValue("$recurrence", string.IsNullOrWhiteSpace(item.Recurrence) ? "none" : item.Recurrence);
        cmd.ExecuteNonQuery();
    }

    private static void ReplaceLinks(string itemId, List<string>? tagIds, List<string>? categoryIds, SqliteTransaction tx)
    {
        if (tagIds != null)
        {
            ReplaceLinkTable(itemId, "item_tags", "tag_id", tagIds, tx);
        }
        if (categoryIds != null)
        {
            ReplaceLinkTable(itemId, "item_categories", "category_id", categoryIds, tx);
        }
    }

    private static void ReplaceLinkTable(string itemId, string table, string column, List<string> ids, SqliteTransaction tx)
    {
        using var del = Database.Connection.CreateCommand();
        del.Transaction = tx;
        del.CommandText = $"DELETE FROM {table} WHERE item_id = $item";
        del.Parameters.AddWithValue("$item", itemId);
        del.ExecuteNonQuery();

        foreach (var linkId in ids)
        {
            using var ins = Database.Connection.CreateCommand();
            ins.Transaction = tx;
            ins.CommandText = $"INSERT OR IGNORE INTO {table} (item_id, {column}) VALUES ($item, $v)";
            ins.Parameters.AddWithValue("$item", itemId);
            ins.Parameters.AddWithValue("$v", linkId);
            ins.ExecuteNonQuery();
        }
    }

    private static List<string> LinkIds(string itemId, string table, string column)
    {
        var ids = new List<string>();
        using var cmd = Database.Connection.CreateCommand();
        cmd.CommandText = $"SELECT {column} FROM {table} WHERE item_id = $item";
        cmd.Parameters.AddWithValue("$item", itemId);
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            ids.Add(reader.GetString(0));
        }
        return ids;
    }
}
