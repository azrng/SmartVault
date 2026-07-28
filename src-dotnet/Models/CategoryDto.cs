namespace SmartVault.Sidecar.Models;

public sealed class CategoryDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Color { get; set; } = "#2563eb";
    public string Icon { get; set; } = "📂";
    public string Description { get; set; } = string.Empty;
    public int SortOrder { get; set; }
}
