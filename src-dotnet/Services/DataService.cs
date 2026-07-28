using Microsoft.Data.Sqlite;
using SmartVault.Sidecar.Db;
using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.Models;
using SmartVault.Sidecar.Repositories;

namespace SmartVault.Sidecar.Services;

/// <summary>备份导入导出与统计。</summary>
public sealed class DataService
{
    private readonly ItemRepository _items;
    private readonly TagRepository _tags;
    private readonly CategoryRepository _categories;

    public DataService(ItemRepository items, TagRepository tags, CategoryRepository categories)
    {
        _items = items;
        _tags = tags;
        _categories = categories;
    }

    public BackupDto Export()
    {
        // 导出全部（含归档），用两次 list 合并
        var active = _items.List(new ItemListQuery { Archived = false, Kind = "all", Done = "all" });
        var archived = _items.List(new ItemListQuery { Archived = true, Kind = "all", Done = "all" });
        var all = active.Concat(archived).OrderByDescending(i => i.CreatedAt).ToList();

        return new BackupDto
        {
            Format = "smartvault-backup",
            Version = 1,
            ExportedAt = DateTime.UtcNow.ToString("o"),
            Tags = _tags.List(),
            Categories = _categories.List(),
            Items = all
        };
    }

    /// <summary>
    /// 全量覆盖导入：清空现有数据后写入备份内容。
    /// 合并模式实现成本高（同名冲突、关联重映射），本期不做。
    /// </summary>
    public ImportResultDto ImportReplace(BackupDto backup)
    {
        if (backup is null)
        {
            throw new DomainException("invalid_params", "备份内容为空");
        }

        if (!string.Equals(backup.Format, "smartvault-backup", StringComparison.OrdinalIgnoreCase)
            && backup.Version < 1
            && (backup.Items?.Count ?? 0) == 0
            && (backup.Tags?.Count ?? 0) == 0
            && (backup.Categories?.Count ?? 0) == 0)
        {
            // 宽松：允许缺 format 但必须有有效内容
        }

        if (!string.IsNullOrEmpty(backup.Format)
            && !string.Equals(backup.Format, "smartvault-backup", StringComparison.OrdinalIgnoreCase))
        {
            throw new DomainException("invalid_backup", $"不支持的备份格式: {backup.Format}");
        }

        var tags = backup.Tags ?? new List<TagDto>();
        var categories = backup.Categories ?? new List<CategoryDto>();
        var items = backup.Items ?? new List<ItemDto>();

        using var tx = Database.Connection.BeginTransaction();
        try
        {
            Exec(tx, "DELETE FROM item_tags");
            Exec(tx, "DELETE FROM item_categories");
            Exec(tx, "DELETE FROM items");
            Exec(tx, "DELETE FROM tags");
            Exec(tx, "DELETE FROM categories");

            foreach (var tag in tags)
            {
                if (string.IsNullOrWhiteSpace(tag.Id) || string.IsNullOrWhiteSpace(tag.Name))
                {
                    continue;
                }
                using var cmd = Database.Connection.CreateCommand();
                cmd.Transaction = tx;
                cmd.CommandText = "INSERT INTO tags (id, name, color) VALUES ($id, $name, $color)";
                cmd.Parameters.AddWithValue("$id", tag.Id);
                cmd.Parameters.AddWithValue("$name", tag.Name.Trim());
                cmd.Parameters.AddWithValue("$color", string.IsNullOrWhiteSpace(tag.Color) ? "#64748b" : tag.Color);
                cmd.ExecuteNonQuery();
            }

            foreach (var cat in categories)
            {
                if (string.IsNullOrWhiteSpace(cat.Id) || string.IsNullOrWhiteSpace(cat.Name))
                {
                    continue;
                }
                using var cmd = Database.Connection.CreateCommand();
                cmd.Transaction = tx;
                cmd.CommandText = """
                    INSERT INTO categories (id, name, color, icon, description, sort_order)
                    VALUES ($id, $name, $color, $icon, $desc, $sort)
                    """;
                cmd.Parameters.AddWithValue("$id", cat.Id);
                cmd.Parameters.AddWithValue("$name", cat.Name.Trim());
                cmd.Parameters.AddWithValue("$color", string.IsNullOrWhiteSpace(cat.Color) ? "#2563eb" : cat.Color);
                cmd.Parameters.AddWithValue("$icon", string.IsNullOrWhiteSpace(cat.Icon) ? "📂" : cat.Icon);
                cmd.Parameters.AddWithValue("$desc", cat.Description ?? string.Empty);
                cmd.Parameters.AddWithValue("$sort", cat.SortOrder);
                cmd.ExecuteNonQuery();
            }

            foreach (var item in items)
            {
                if (string.IsNullOrWhiteSpace(item.Id) || string.IsNullOrWhiteSpace(item.Content))
                {
                    continue;
                }
                InsertItemFull(tx, item);
            }

            tx.Commit();
        }
        catch
        {
            tx.Rollback();
            throw;
        }

        return new ImportResultDto
        {
            Mode = "replace",
            TagCount = tags.Count,
            CategoryCount = categories.Count,
            ItemCount = items.Count
        };
    }

    public StatsSummaryDto GetStats()
    {
        var now = DateTime.UtcNow;
        var todayStart = new DateTime(now.Year, now.Month, now.Day, 0, 0, 0, DateTimeKind.Utc);
        var todayEnd = todayStart.AddDays(1);
        var weekAgo = todayStart.AddDays(-7);

        var active = _items.List(new ItemListQuery { Archived = false, Kind = "all", Done = "all" });
        var archived = _items.List(new ItemListQuery { Archived = true, Kind = "all", Done = "all" });
        var all = active.Concat(archived).ToList();

        var notes = active.Count(i => i.Kind == ItemKind.Note);
        var todos = active.Where(i => i.Kind == ItemKind.Todo).ToList();
        var openTodos = todos.Where(i => i.DoneAt is null).ToList();
        var doneTodos = todos.Where(i => i.DoneAt is not null).ToList();

        bool TryParse(string? iso, out DateTime dt)
        {
            dt = default;
            return !string.IsNullOrEmpty(iso) && DateTime.TryParse(iso, null,
                System.Globalization.DateTimeStyles.RoundtripKind, out dt);
        }

        var overdue = openTodos.Count(i =>
            TryParse(i.DueAt, out var d) && d < todayStart);
        var dueToday = openTodos.Count(i =>
            TryParse(i.DueAt, out var d) && d >= todayStart && d < todayEnd);
        var completedLast7 = doneTodos.Count(i =>
            TryParse(i.DoneAt, out var d) && d >= weekAgo);
        var createdLast7 = active.Count(i =>
            TryParse(i.CreatedAt, out var d) && d >= weekAgo);

        var byQ = new Dictionary<string, int>
        {
            ["q1"] = 0, ["q2"] = 0, ["q3"] = 0, ["q4"] = 0
        };
        foreach (var t in openTodos)
        {
            if (t.Quadrant is null) continue;
            var key = t.Quadrant.Value.ToString().ToLowerInvariant();
            if (byQ.ContainsKey(key)) byQ[key]++;
        }

        var tagMap = _tags.List().ToDictionary(t => t.Id);
        var tagCounts = new Dictionary<string, int>();
        foreach (var item in active)
        {
            foreach (var tid in item.TagIds)
            {
                tagCounts[tid] = tagCounts.GetValueOrDefault(tid) + 1;
            }
        }

        var topTags = tagCounts
            .OrderByDescending(kv => kv.Value)
            .Take(8)
            .Select(kv =>
            {
                tagMap.TryGetValue(kv.Key, out var tag);
                return new TagStatDto
                {
                    Id = kv.Key,
                    Name = tag?.Name ?? kv.Key,
                    Color = tag?.Color ?? "#64748b",
                    Count = kv.Value
                };
            })
            .ToList();

        var catMap = _categories.List().ToDictionary(c => c.Id);
        var catCounts = new Dictionary<string, int>();
        foreach (var item in active)
        {
            foreach (var cid in item.CategoryIds)
            {
                catCounts[cid] = catCounts.GetValueOrDefault(cid) + 1;
            }
        }

        var topCats = catCounts
            .OrderByDescending(kv => kv.Value)
            .Take(8)
            .Select(kv =>
            {
                catMap.TryGetValue(kv.Key, out var cat);
                return new CategoryStatDto
                {
                    Id = kv.Key,
                    Name = cat?.Name ?? kv.Key,
                    Icon = cat?.Icon ?? "📂",
                    Color = cat?.Color ?? "#2563eb",
                    Count = kv.Value
                };
            })
            .ToList();

        return new StatsSummaryDto
        {
            TotalItems = active.Count,
            NoteCount = notes,
            TodoCount = todos.Count,
            OpenTodoCount = openTodos.Count,
            DoneTodoCount = doneTodos.Count,
            ArchivedCount = archived.Count,
            OverdueCount = overdue,
            DueTodayCount = dueToday,
            CompletedLast7Days = completedLast7,
            CreatedLast7Days = createdLast7,
            ByQuadrant = byQ,
            TopTags = topTags,
            TopCategories = topCats
        };
    }

    private static void Exec(SqliteTransaction tx, string sql)
    {
        using var cmd = Database.Connection.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = sql;
        cmd.ExecuteNonQuery();
    }

    private static void InsertItemFull(SqliteTransaction tx, ItemDto item)
    {
        var kind = item.Kind == ItemKind.Todo ? "todo" : "note";
        var quadrant = item.Kind == ItemKind.Todo && item.Quadrant is not null
            ? item.Quadrant.Value.ToString().ToLowerInvariant()
            : null;
        var created = string.IsNullOrWhiteSpace(item.CreatedAt) ? DateTime.UtcNow.ToString("o") : item.CreatedAt;
        var updated = string.IsNullOrWhiteSpace(item.UpdatedAt) ? created : item.UpdatedAt;

        using (var cmd = Database.Connection.CreateCommand())
        {
            cmd.Transaction = tx;
            cmd.CommandText = """
                INSERT INTO items (id, content, kind, quadrant, due_at, done_at, remind_at, reminded_at, created_at, updated_at, archived_at)
                VALUES ($id, $content, $kind, $q, $due, $done, $remind, $reminded, $created, $updated, $archived)
                """;
            cmd.Parameters.AddWithValue("$id", item.Id);
            cmd.Parameters.AddWithValue("$content", item.Content.Trim());
            cmd.Parameters.AddWithValue("$kind", kind);
            cmd.Parameters.AddWithValue("$q", (object?)quadrant ?? DBNull.Value);
            cmd.Parameters.AddWithValue("$due", (object?)item.DueAt ?? DBNull.Value);
            cmd.Parameters.AddWithValue("$done", (object?)item.DoneAt ?? DBNull.Value);
            cmd.Parameters.AddWithValue("$remind", (object?)item.RemindAt ?? DBNull.Value);
            cmd.Parameters.AddWithValue("$reminded", (object?)item.RemindedAt ?? DBNull.Value);
            cmd.Parameters.AddWithValue("$created", created);
            cmd.Parameters.AddWithValue("$updated", updated);
            cmd.Parameters.AddWithValue("$archived", (object?)item.ArchivedAt ?? DBNull.Value);
            cmd.ExecuteNonQuery();
        }

        foreach (var tagId in item.TagIds ?? new List<string>())
        {
            using var cmd = Database.Connection.CreateCommand();
            cmd.Transaction = tx;
            cmd.CommandText = "INSERT OR IGNORE INTO item_tags (item_id, tag_id) VALUES ($item, $tag)";
            cmd.Parameters.AddWithValue("$item", item.Id);
            cmd.Parameters.AddWithValue("$tag", tagId);
            cmd.ExecuteNonQuery();
        }

        foreach (var catId in item.CategoryIds ?? new List<string>())
        {
            using var cmd = Database.Connection.CreateCommand();
            cmd.Transaction = tx;
            cmd.CommandText = "INSERT OR IGNORE INTO item_categories (item_id, category_id) VALUES ($item, $cat)";
            cmd.Parameters.AddWithValue("$item", item.Id);
            cmd.Parameters.AddWithValue("$cat", catId);
            cmd.ExecuteNonQuery();
        }
    }
}
