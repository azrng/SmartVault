namespace SmartVault.Sidecar.Models;

/// <summary>WebDAV 连接凭据（由主进程从加密配置读取并注入，sidecar 不持久化、不落日志）。</summary>
public sealed class SyncCredentialsRequest
{
    /// <summary>WebDAV 服务地址，如 https://dav.jianguoyun.com/dav/ 。</summary>
    public string Url { get; set; } = string.Empty;

    /// <summary>账号（坚果云登录邮箱）。</summary>
    public string User { get; set; } = string.Empty;

    /// <summary>应用专用密码（非登录密码）。</summary>
    public string Token { get; set; } = string.Empty;
}
