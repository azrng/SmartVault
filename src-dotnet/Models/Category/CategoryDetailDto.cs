namespace SmartVault.Sidecar.Models;

/// <summary>category.detail 返回：分类 + 其下聚合事项 + 用到的标签。</summary>
public sealed class CategoryDetailDto
{
    public CategoryDto Category { get; set; } = new();
    public List<ItemDto> Items { get; set; } = new();
    public List<TagDto> Tags { get; set; } = new();
}
