namespace SmartVault.Sidecar.Models;

/// <summary>item.toggleDone 请求。</summary>
public sealed class SetDoneRequest
{
    public string Id { get; set; } = string.Empty;
    public bool Done { get; set; }
}
