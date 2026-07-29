using System.IO.Compression;
using System.Text;
using System.Text.Json;
using Microsoft.Data.Sqlite;
using SmartVault.Sidecar.Db;
using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.JsonRpc;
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

    /// <summary>导出逻辑备份对象（含活跃与归档事项、标签、分类与可选应用偏好）。</summary>
    /// <param name="settings">应用偏好；非空时随备份携带。</param>
    public BackupDto Export(AppSettingsDto? settings = null)
    {
        var all = _items.ListAll(new ItemListQuery
        {
            ArchiveScope = "all",
            Kind = "all",
            Done = "all",
            Limit = 0
        });

        return new BackupDto
        {
            Format = "smartvault-backup",
            Version = 1,
            ExportedAt = DateTime.UtcNow.ToString("o"),
            Tags = _tags.List(),
            Categories = _categories.List(),
            Items = all,
            Settings = settings
        };
    }

    /// <summary>
    /// 导出为 ZIP 包（多文件）：manifest / tags / categories / items / [settings] / README。
    /// </summary>
    /// <param name="settings">应用偏好；非空时额外写入 settings.json。</param>
    public BackupZipDto ExportZip(AppSettingsDto? settings = null)
    {
        var backup = Export(settings);
        var stamp = DateTime.Now.ToString("yyyyMMdd-HHmmss");
        var fileName = $"智匣备份-{stamp}.zip";

        using var ms = new MemoryStream();
        using (var zip = new ZipArchive(ms, ZipArchiveMode.Create, leaveOpen: true))
        {
            // 文件清单：有偏好时在 README 前插入 settings.json
            var files = new List<string> { "manifest.json", "tags.json", "categories.json", "items.json" };
            if (settings != null)
            {
                files.Add("settings.json");
            }
            files.Add("README.txt");

            var manifest = new BackupManifestDto
            {
                Format = "smartvault-backup",
                Version = 1,
                ExportedAt = backup.ExportedAt,
                App = "SmartVault",
                Files = files.ToArray(),
                Counts = new BackupCountsDto
                {
                    Tags = backup.Tags.Count,
                    Categories = backup.Categories.Count,
                    Items = backup.Items.Count
                }
            };

            WriteZipJson(zip, "manifest.json", manifest);
            WriteZipJson(zip, "tags.json", backup.Tags);
            WriteZipJson(zip, "categories.json", backup.Categories);
            WriteZipJson(zip, "items.json", backup.Items);
            if (settings != null)
            {
                WriteZipJson(zip, "settings.json", settings);
            }
            WriteZipText(zip, "README.txt", BuildReadme(manifest));
        }

        return new BackupZipDto
        {
            FileName = fileName,
            MimeType = "application/zip",
            Base64 = Convert.ToBase64String(ms.ToArray()),
            TagCount = backup.Tags.Count,
            CategoryCount = backup.Categories.Count,
            ItemCount = backup.Items.Count
        };
    }

    /// <summary>从 ZIP base64 解析并全量覆盖导入。</summary>
    public ImportResultDto ImportFromZip(string base64)
    {
        if (string.IsNullOrWhiteSpace(base64))
        {
            throw new DomainException("invalid_params", "备份内容为空");
        }

        byte[] bytes;
        try
        {
            bytes = Convert.FromBase64String(base64.Trim());
        }
        catch (FormatException)
        {
            throw new DomainException("invalid_backup", "备份 ZIP 数据不是合法的 Base64");
        }

        BackupDto backup;
        try
        {
            using var ms = new MemoryStream(bytes);
            using var zip = new ZipArchive(ms, ZipArchiveMode.Read);
            backup = ReadBackupFromZip(zip);
        }
        catch (InvalidDataException ex)
        {
            throw new DomainException("invalid_backup", $"无法读取 ZIP：{ex.Message}");
        }
        catch (JsonException ex)
        {
            throw new DomainException("invalid_backup", $"备份内容解析失败：{ex.Message}");
        }

        var result = ImportReplace(backup);
        result.Settings = backup.Settings;
        return result;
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
                cmd.CommandText = "INSERT INTO tags (id, name, color, sort_order) VALUES ($id, $name, $color, $sort)";
                cmd.Parameters.AddWithValue("$id", tag.Id);
                cmd.Parameters.AddWithValue("$name", tag.Name.Trim());
                cmd.Parameters.AddWithValue("$color", string.IsNullOrWhiteSpace(tag.Color) ? "#64748b" : tag.Color);
                cmd.Parameters.AddWithValue("$sort", tag.SortOrder);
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
            ItemCount = items.Count,
            Settings = backup.Settings
        };
    }

    /// <summary>汇总统计：总量、象限、近 7 天、热门标签/分类等。</summary>
    public StatsSummaryDto GetStats()
    {
        var now = DateTime.UtcNow;
        var todayStart = new DateTime(now.Year, now.Month, now.Day, 0, 0, 0, DateTimeKind.Utc);
        var todayEnd = todayStart.AddDays(1);
        var weekAgo = todayStart.AddDays(-7);

        var active = _items.List(new ItemListQuery { Archived = false, Kind = "all", Done = "all" }).Items;
        var archived = _items.List(new ItemListQuery { Archived = true, Kind = "all", Done = "all" }).Items;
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

    private static void WriteZipJson<T>(ZipArchive zip, string entryName, T value)
    {
        var entry = zip.CreateEntry(entryName, CompressionLevel.Optimal);
        using var stream = entry.Open();
        using var writer = new StreamWriter(stream, new UTF8Encoding(encoderShouldEmitUTF8Identifier: false));
        var json = JsonSerializer.Serialize(value, PrettyJson);
        writer.Write(json);
    }

    private static void WriteZipText(ZipArchive zip, string entryName, string text)
    {
        var entry = zip.CreateEntry(entryName, CompressionLevel.Optimal);
        using var stream = entry.Open();
        using var writer = new StreamWriter(stream, new UTF8Encoding(encoderShouldEmitUTF8Identifier: false));
        writer.Write(text);
    }

    private static readonly JsonSerializerOptions PrettyJson = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        WriteIndented = true,
        Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        Converters = { new System.Text.Json.Serialization.JsonStringEnumConverter(JsonNamingPolicy.CamelCase) }
    };

    private static string BuildReadme(BackupManifestDto manifest) =>
        $"""
        智匣（SmartVault）数据备份包
        ============================

        格式: {manifest.Format}
        版本: {manifest.Version}
        导出时间(UTC): {manifest.ExportedAt}

        包内文件:
          - manifest.json    元数据与计数
          - tags.json        标签
          - categories.json  分类
          - items.json       事项（含归档）
          - settings.json    应用偏好（若有：通知/快速记录/主题/快捷键）
          - README.txt       本说明

        统计: 标签 {manifest.Counts.Tags} · 分类 {manifest.Counts.Categories} · 事项 {manifest.Counts.Items}

        导入说明:
          请在智匣「设置 → 数据」中选择本 ZIP 导入。
          导入为全量覆盖，会替换当前全部本地数据。
        """;

    private static BackupDto ReadBackupFromZip(ZipArchive zip)
    {
        // 兼容旧版单 JSON 误存为 zip 的情况：若只有一个 .json 且是完整 backup
        var entries = zip.Entries
            .Where(e => !string.IsNullOrEmpty(e.Name) && !e.FullName.EndsWith('/'))
            .ToList();

        var hasSplit =
            entries.Any(e => NameEquals(e, "tags.json"))
            || entries.Any(e => NameEquals(e, "items.json"))
            || entries.Any(e => NameEquals(e, "manifest.json"));

        if (!hasSplit)
        {
            var singleJson = entries.FirstOrDefault(e =>
                e.Name.EndsWith(".json", StringComparison.OrdinalIgnoreCase));
            if (singleJson != null)
            {
                var raw = ReadEntryText(singleJson);
                var legacy = JsonSerializer.Deserialize<BackupDto>(raw, JsonRpcOptions.Default)
                    ?? throw new DomainException("invalid_backup", "无法解析备份 JSON");
                return legacy;
            }
            throw new DomainException("invalid_backup", "ZIP 中未找到有效的备份文件");
        }

        var manifestEntry = FindEntry(zip, "manifest.json");
        BackupManifestDto? manifest = null;
        if (manifestEntry != null)
        {
            manifest = JsonSerializer.Deserialize<BackupManifestDto>(
                ReadEntryText(manifestEntry), JsonRpcOptions.Default);
            if (manifest != null
                && !string.IsNullOrEmpty(manifest.Format)
                && !string.Equals(manifest.Format, "smartvault-backup", StringComparison.OrdinalIgnoreCase))
            {
                throw new DomainException("invalid_backup", $"不支持的备份格式: {manifest.Format}");
            }
        }

        var tags = ReadEntryList<TagDto>(zip, "tags.json");
        var categories = ReadEntryList<CategoryDto>(zip, "categories.json");
        var items = ReadEntryList<ItemDto>(zip, "items.json");
        var settings = ReadEntryNullable<AppSettingsDto>(zip, "settings.json");

        return new BackupDto
        {
            Format = manifest?.Format ?? "smartvault-backup",
            Version = manifest?.Version > 0 ? manifest.Version : 1,
            ExportedAt = manifest?.ExportedAt ?? DateTime.UtcNow.ToString("o"),
            Tags = tags,
            Categories = categories,
            Items = items,
            Settings = settings
        };
    }

    private static List<T> ReadEntryList<T>(ZipArchive zip, string name)
    {
        var entry = FindEntry(zip, name);
        if (entry is null)
        {
            return new List<T>();
        }
        var raw = ReadEntryText(entry);
        return JsonSerializer.Deserialize<List<T>>(raw, JsonRpcOptions.Default) ?? new List<T>();
    }

    private static T? ReadEntryNullable<T>(ZipArchive zip, string name)
    {
        var entry = FindEntry(zip, name);
        if (entry is null)
        {
            return default;
        }
        var raw = ReadEntryText(entry);
        return JsonSerializer.Deserialize<T>(raw, JsonRpcOptions.Default);
    }

    private static ZipArchiveEntry? FindEntry(ZipArchive zip, string fileName) =>
        zip.Entries.FirstOrDefault(e => NameEquals(e, fileName));

    private static bool NameEquals(ZipArchiveEntry entry, string fileName) =>
        string.Equals(Path.GetFileName(entry.FullName.Replace('\\', '/')), fileName, StringComparison.OrdinalIgnoreCase);

    private static string ReadEntryText(ZipArchiveEntry entry)
    {
        using var stream = entry.Open();
        using var reader = new StreamReader(stream, Encoding.UTF8);
        return reader.ReadToEnd();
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
                INSERT INTO items (id, content, kind, quadrant, due_at, done_at, remind_at, reminded_at, created_at, updated_at, archived_at, pinned_at, sort_order, recurrence)
                VALUES ($id, $content, $kind, $q, $due, $done, $remind, $reminded, $created, $updated, $archived, $pinned, $sort, $recurrence)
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
            cmd.Parameters.AddWithValue("$pinned", (object?)item.PinnedAt ?? DBNull.Value);
            cmd.Parameters.AddWithValue("$sort", item.SortOrder);
            cmd.Parameters.AddWithValue("$recurrence", string.IsNullOrWhiteSpace(item.Recurrence) ? "none" : item.Recurrence);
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
