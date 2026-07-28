namespace SmartVault.Sidecar.Models;

public sealed class ConvertItemRequest
{
    public string Id { get; set; } = string.Empty;
    public ItemKind TargetKind { get; set; }
    public Quadrant? Quadrant { get; set; }
}
