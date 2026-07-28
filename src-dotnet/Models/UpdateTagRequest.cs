namespace SmartVault.Sidecar.Models;

public sealed class UpdateTagRequest
{
    public string Id { get; set; } = string.Empty;
    public string? Name { get; set; }
    public string? Color { get; set; }
}
