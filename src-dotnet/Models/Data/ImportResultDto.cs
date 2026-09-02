namespace SmartVault.Sidecar.Models;

/// <summary>导入结果摘要。</summary>
public sealed class ImportResultDto
{
    public string Mode { get; set; } = "replace";
    public int TagCount { get; set; }
    public int CategoryCount { get; set; }
    public int ItemCount { get; set; }
    public int ActivityCount { get; set; }

    /// <summary>随备份携带的应用偏好（若有）；前端据此还原设置。</summary>
    public AppSettingsDto? Settings { get; set; }
}
