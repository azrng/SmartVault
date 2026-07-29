namespace SmartVault.Sidecar.Models;

/// <summary>item.moveQuadrant 请求。</summary>
public sealed class MoveQuadrantRequest
{
    public string Id { get; set; } = string.Empty;
    public Quadrant Quadrant { get; set; }
}
