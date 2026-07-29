namespace SmartVault.Sidecar.Models;

/// <summary>item.setPinned 请求。</summary>
public sealed class SetPinnedRequest
{
    public string Id { get; set; } = string.Empty;
    public bool Pinned { get; set; }
}
