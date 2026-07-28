namespace SmartVault.Sidecar.Models;

/// <summary>标签使用次数统计项。</summary>
public sealed class TagStatDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Color { get; set; } = string.Empty;
    public int Count { get; set; }
}
