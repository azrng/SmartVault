namespace SmartVault.Sidecar.Models;

/// <summary>WebDAV 连接测试结果。</summary>
public sealed class SyncTestResultDto
{
    /// <summary>是否连接成功。</summary>
    public bool Ok { get; set; }

    /// <summary>面向用户的可读结果说明（成功或失败原因）。</summary>
    public string Message { get; set; } = string.Empty;
}
