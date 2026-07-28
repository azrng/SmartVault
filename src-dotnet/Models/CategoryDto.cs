namespace SmartVault.Sidecar.Models;

/// <summary>分类 DTO，与前端 Category 对齐。</summary>
public sealed class CategoryDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Color { get; set; } = "#2563eb";
    public string Icon { get; set; } = "📂";
    public string Description { get; set; } = string.Empty;
    public int SortOrder { get; set; }
}
