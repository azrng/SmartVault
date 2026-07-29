namespace SmartVault.Sidecar.Models;

/// <summary>仅需 id 的请求（删除、详情等）。</summary>
public sealed class IdRequest
{
    public string Id { get; set; } = string.Empty;
}
