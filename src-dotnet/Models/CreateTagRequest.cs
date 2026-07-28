namespace SmartVault.Sidecar.Models;

/// <summary>tag.create 请求体。</summary>
public sealed class CreateTagRequest
{
    public string Name { get; set; } = string.Empty;
    public string Color { get; set; } = "#64748b";
}
