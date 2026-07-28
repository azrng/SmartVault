namespace SmartVault.Sidecar.Models;

/// <summary>item.archive 请求。</summary>
public sealed class SetArchivedRequest
{
    public string Id { get; set; } = string.Empty;
    public bool Archived { get; set; }
}
