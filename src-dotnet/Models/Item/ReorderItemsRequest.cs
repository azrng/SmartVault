namespace SmartVault.Sidecar.Models;

/// <summary>item.reorder 请求：同一象限内按 id 顺序重排。</summary>
public sealed class ReorderItemsRequest
{
    public string Quadrant { get; set; } = string.Empty;
    public List<string> OrderedIds { get; set; } = new();
}
