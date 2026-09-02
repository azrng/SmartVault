using System.IO.Compression;
using System.Text;
using System.Text.Json;
using SmartVault.Sidecar.Db;
using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.JsonRpc;
using SmartVault.Sidecar.Models;
using SmartVault.Sidecar.Repositories;

namespace SmartVault.Sidecar.Services;

/// <summary>备份导入导出（含 ZIP 打包与全量覆盖导入，全异步）。</summary>
public sealed class BackupService
{
    private readonly IItemRepository _items;
    private readonly ITagRepository _tags;
    private readonly ICategoryRepository _categories;
    private readonly IUnitOfWork _unitOfWork;

    public BackupService(IItemRepository items, ITagRepository tags, ICategoryRepository categories, IUnitOfWork unitOfWork)
    {
        _items = items;
        _tags = tags;
        _categories = categories;
        _unitOfWork = unitOfWork;
    }

    /// <summary>导出逻辑备份对象（含活跃与归档事项、标签、分类与可选应用偏好）。</summary>
    /// <param name="settings">应用偏好；非空时随备份携带。</param>
    public async Task<BackupDto> Export(AppSettingsDto? settings = null)
    {
        var all = await _items.ListAll(new ItemListQuery
        {
            ArchiveScope = "all",
            Kind = "all",
            Done = "all",
            Limit = 0
        }).ConfigureAwait(false);
        var tags = await _tags.List().ConfigureAwait(false);
        var categories = await _categories.List().ConfigureAwait(false);
        var activityResult = await _items.ListActivity(new ActivityListQuery
        {
            ArchiveScope = "all",
            EventType = "all",
            Limit = 0
        }).ConfigureAwait(false);
        var activities = activityResult.Activities.Select(ToActivityEvent).ToList();

        return new BackupDto
        {
            Format = "smartvault-backup",
            Version = 2,
            ExportedAt = DateTime.UtcNow.ToString("o"),
            Tags = tags,
            Categories = categories,
            Items = all,
            Activities = activities,
            Settings = settings
        };
    }

    /// <summary>
    /// 导出为 ZIP 包（多文件）：manifest / tags / categories / items / [settings] / README。
    /// </summary>
    /// <param name="settings">应用偏好；非空时额外写入 settings.json。</param>
    public async Task<BackupZipDto> ExportZip(AppSettingsDto? settings = null)
    {
        var backup = await Export(settings).ConfigureAwait(false);
        var stamp = DateTime.Now.ToString("yyyyMMdd-HHmmss");
        var fileName = $"智匣备份-{stamp}.zip";

        using var ms = new MemoryStream();
        using (var zip = new ZipArchive(ms, ZipArchiveMode.Create, leaveOpen: true))
        {
            // 文件清单：有偏好时在 README 前插入 settings.json
            var files = new List<string> { "manifest.json", "tags.json", "categories.json", "items.json", "activities.json" };
            if (settings != null)
            {
                files.Add("settings.json");
            }
            files.Add("README.txt");

            var manifest = new BackupManifestDto
            {
                Format = "smartvault-backup",
                Version = 2,
                ExportedAt = backup.ExportedAt,
                App = "SmartVault",
                Files = files.ToArray(),
                Counts = new BackupCountsDto
                {
                    Tags = backup.Tags.Count,
                    Categories = backup.Categories.Count,
                    Items = backup.Items.Count,
                    Activities = backup.Activities.Count
                }
            };

            WriteZipJson(zip, "manifest.json", manifest);
            WriteZipJson(zip, "tags.json", backup.Tags);
            WriteZipJson(zip, "categories.json", backup.Categories);
            WriteZipJson(zip, "items.json", backup.Items);
            WriteZipJson(zip, "activities.json", backup.Activities);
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
            ItemCount = backup.Items.Count,
            ActivityCount = backup.Activities.Count
        };
    }

    /// <summary>从 ZIP base64 解析并全量覆盖导入。</summary>
    public async Task<ImportResultDto> ImportFromZip(string base64)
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

        var result = await ImportReplace(backup).ConfigureAwait(false);
        result.Settings = backup.Settings;
        return result;
    }

    /// <summary>
    /// 全量覆盖导入：清空现有数据后写入备份内容。
    /// 合并模式实现成本高（同名冲突、关联重映射），本期不做。
    /// </summary>
    public async Task<ImportResultDto> ImportReplace(BackupDto backup)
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
        var activities = backup.Activities ?? new List<ActivityEventDto>();

        // 事务边界在 Service 层；表数据写入下沉到各 Repository（见分层依赖规则）
        using var tx = _unitOfWork.BeginTransaction();
        try
        {
            await _items.ReplaceAll(items, tx).ConfigureAwait(false);
            await _items.ReplaceAllActivity(activities, tx).ConfigureAwait(false);
            await _tags.ReplaceAll(tags, tx).ConfigureAwait(false);
            await _categories.ReplaceAll(categories, tx).ConfigureAwait(false);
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
            ActivityCount = activities.Count,
            Settings = backup.Settings
        };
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
          - activities.json  事项活动历史（可选，旧备份可能没有）
          - settings.json    应用偏好（若有：通知/快速记录/主题/快捷键）
          - README.txt       本说明

        统计: 标签 {manifest.Counts.Tags} · 分类 {manifest.Counts.Categories} · 事项 {manifest.Counts.Items} · 活动 {manifest.Counts.Activities}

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
        var activities = ReadEntryList<ActivityEventDto>(zip, "activities.json");
        var settings = ReadEntryNullable<AppSettingsDto>(zip, "settings.json");

        return new BackupDto
        {
            Format = manifest?.Format ?? "smartvault-backup",
            Version = manifest?.Version > 0 ? manifest.Version : 1,
            ExportedAt = manifest?.ExportedAt ?? DateTime.UtcNow.ToString("o"),
            Tags = tags,
            Categories = categories,
            Items = items,
            Activities = activities,
            Settings = settings
        };
    }

    private static ActivityEventDto ToActivityEvent(ActivityEntryDto entry) => new()
    {
        Id = entry.Id,
        ItemId = entry.ItemId,
        EventType = entry.EventType,
        OccurredAt = entry.OccurredAt,
        ContentSnapshot = entry.ContentSnapshot,
        FromProgress = entry.FromProgress,
        ToProgress = entry.ToProgress
    };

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
}
