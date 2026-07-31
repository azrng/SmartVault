namespace SmartVault.Sidecar.Models;

/// <summary>item.setProgress 请求。</summary>
public sealed class SetProgressRequest
{
    public string Id { get; set; } = string.Empty;
    public int Progress { get; set; }
}
