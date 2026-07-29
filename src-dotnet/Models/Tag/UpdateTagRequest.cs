namespace SmartVault.Sidecar.Models;

/// <summary>tag.update 请求体。</summary>
public sealed class UpdateTagRequest
{
    public string Id { get; set; } = string.Empty;
    public string? Name { get; set; }
    public string? Color { get; set; }
}
