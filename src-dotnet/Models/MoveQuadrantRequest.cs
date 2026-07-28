namespace SmartVault.Sidecar.Models;

public sealed class MoveQuadrantRequest
{
    public string Id { get; set; } = string.Empty;
    public Quadrant Quadrant { get; set; }
}
