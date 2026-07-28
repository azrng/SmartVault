namespace SmartVault.Sidecar.Models;

public sealed class CreateCategoryRequest
{
    public string Name { get; set; } = string.Empty;
    public string Color { get; set; } = "#2563eb";
    public string? Icon { get; set; }
    public string? Description { get; set; }
}

public sealed class UpdateCategoryRequest
{
    public string Id { get; set; } = string.Empty;
    public string? Name { get; set; }
    public string? Color { get; set; }
    public string? Icon { get; set; }
    public string? Description { get; set; }
}
