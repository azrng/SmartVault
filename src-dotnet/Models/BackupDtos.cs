namespace SmartVault.Sidecar.Models;

/// <summary>逻辑备份内容（内存 / ZIP 内各 JSON 文件汇总）。</summary>
public sealed class BackupDto
{
    public string Format { get; set; } = "smartvault-backup";
    public int Version { get; set; } = 1;
    public string ExportedAt { get; set; } = string.Empty;
    public List<TagDto> Tags { get; set; } = new();
    public List<CategoryDto> Categories { get; set; } = new();
    public List<ItemDto> Items { get; set; } = new();
}

/// <summary>ZIP 包内 manifest.json</summary>
public sealed class BackupManifestDto
{
    public string Format { get; set; } = "smartvault-backup";
    public int Version { get; set; } = 1;
    public string ExportedAt { get; set; } = string.Empty;
    public string App { get; set; } = "SmartVault";
    public string[] Files { get; set; } = Array.Empty<string>();
    public BackupCountsDto Counts { get; set; } = new();
}

public sealed class BackupCountsDto
{
    public int Tags { get; set; }
    public int Categories { get; set; }
    public int Items { get; set; }
}

/// <summary>导出 ZIP 包（base64 便于跨 JSON-RPC 传输）。</summary>
public sealed class BackupZipDto
{
    public string FileName { get; set; } = "smartvault-backup.zip";
    public string MimeType { get; set; } = "application/zip";
    public string Base64 { get; set; } = string.Empty;
    public int TagCount { get; set; }
    public int CategoryCount { get; set; }
    public int ItemCount { get; set; }
}

public sealed class ImportBackupRequest
{
    /// <summary>目前仅支持 replace（全量覆盖）。</summary>
    public string Mode { get; set; } = "replace";
    public BackupDto Backup { get; set; } = new();
}

public sealed class ImportZipRequest
{
    public string Mode { get; set; } = "replace";
    public string Base64 { get; set; } = string.Empty;
}

public sealed class ImportResultDto
{
    public string Mode { get; set; } = "replace";
    public int TagCount { get; set; }
    public int CategoryCount { get; set; }
    public int ItemCount { get; set; }
}

public sealed class StatsSummaryDto
{
    public int TotalItems { get; set; }
    public int NoteCount { get; set; }
    public int TodoCount { get; set; }
    public int OpenTodoCount { get; set; }
    public int DoneTodoCount { get; set; }
    public int ArchivedCount { get; set; }
    public int OverdueCount { get; set; }
    public int DueTodayCount { get; set; }
    public int CompletedLast7Days { get; set; }
    public int CreatedLast7Days { get; set; }
    public Dictionary<string, int> ByQuadrant { get; set; } = new();
    public List<TagStatDto> TopTags { get; set; } = new();
    public List<CategoryStatDto> TopCategories { get; set; } = new();
}

public sealed class TagStatDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Color { get; set; } = string.Empty;
    public int Count { get; set; }
}

public sealed class CategoryStatDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Icon { get; set; } = string.Empty;
    public string Color { get; set; } = string.Empty;
    public int Count { get; set; }
}
