namespace SmartVault.Sidecar.Models;

/// <summary>item.convert 请求：note↔todo。</summary>
public sealed class ConvertItemRequest
{
    public string Id { get; set; } = string.Empty;
    public ItemKind TargetKind { get; set; }
    public Quadrant? Quadrant { get; set; }
}
