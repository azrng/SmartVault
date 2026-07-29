namespace SmartVault.Sidecar.Models;

/// <summary>通用重排请求：按 id 顺序重写 sort_order（分类 / 标签全局排序）。</summary>
public sealed class ReorderRequest
{
    /// <summary>期望的 id 顺序，序号即新的 sort_order。</summary>
    public List<string> OrderedIds { get; set; } = new();
}
