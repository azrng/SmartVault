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
    /// <summary>事项活动；旧备份缺失时按空列表处理。</summary>
    public List<ActivityEventDto> Activities { get; set; } = new();

    /// <summary>应用偏好（可选）；旧备份为 null。</summary>
    public AppSettingsDto? Settings { get; set; }
}
