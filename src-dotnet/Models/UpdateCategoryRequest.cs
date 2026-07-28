namespace SmartVault.Sidecar.Models;

public sealed class UpdateCategoryRequest
{
    public string Id { get; set; } = string.Empty;
    public string? Name { get; set; }
    public string? Color { get; set; }
    public string? Icon { get; set; }
    public string? Description { get; set; }
}
