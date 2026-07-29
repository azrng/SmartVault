namespace SmartVault.Sidecar.Models;

/// <summary>导出请求：携带可选的应用偏好，写入备份包 settings.json。</summary>
public sealed class ExportSettingsRequest
{
    /// <summary>应用偏好；为 null 则不写入 settings.json（兼容旧调用）。</summary>
    public AppSettingsDto? Settings { get; set; }
}
