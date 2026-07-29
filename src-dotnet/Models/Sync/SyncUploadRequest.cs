namespace SmartVault.Sidecar.Models;

/// <summary>上传备份请求：WebDAV 凭据 + 历史保留数量。</summary>
public sealed class SyncUploadRequest
{
    /// <summary>WebDAV 服务地址。</summary>
    public string Url { get; set; } = string.Empty;

    /// <summary>账号。</summary>
    public string User { get; set; } = string.Empty;

    /// <summary>应用专用密码。</summary>
    public string Token { get; set; } = string.Empty;

    /// <summary>云端保留的最近备份数量，超出则在上传后删除最旧的。</summary>
    public int KeepCount { get; set; } = 10;

    /// <summary>应用偏好（由主进程注入）；非空时写入备份包 settings.json。</summary>
    public AppSettingsDto? Settings { get; set; }
}
