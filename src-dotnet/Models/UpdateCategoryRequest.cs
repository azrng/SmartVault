namespace SmartVault.Sidecar.Models;

/// <summary>category.update 请求体。</summary>
public sealed class UpdateCategoryRequest
{
    public string Id { get; set; } = string.Empty;
    public string? Name { get; set; }
    public string? Color { get; set; }
    public string? Icon { get; set; }
    public string? Description { get; set; }
}
