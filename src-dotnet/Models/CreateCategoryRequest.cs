namespace SmartVault.Sidecar.Models;

/// <summary>category.create 请求体。</summary>
public sealed class CreateCategoryRequest
{
    public string Name { get; set; } = string.Empty;
    public string Color { get; set; } = "#2563eb";
    public string? Icon { get; set; }
    public string? Description { get; set; }
}
