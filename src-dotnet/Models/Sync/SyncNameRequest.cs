namespace SmartVault.Sidecar.Models;

/// <summary>按文件名定位云端备份的请求（恢复 / 删除）：WebDAV 凭据 + 备份文件名。</summary>
public sealed class SyncNameRequest
{
    /// <summary>WebDAV 服务地址。</summary>
    public string Url { get; set; } = string.Empty;

    /// <summary>账号。</summary>
    public string User { get; set; } = string.Empty;

    /// <summary>应用专用密码。</summary>
    public string Token { get; set; } = string.Empty;

    /// <summary>云端备份文件名，如 smartvault-20260729-103000.zip。</summary>
    public string Name { get; set; } = string.Empty;
}
