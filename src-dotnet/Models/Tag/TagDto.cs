namespace SmartVault.Sidecar.Models;

/// <summary>标签 DTO，与前端 Tag 对齐。</summary>
public sealed class TagDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Color { get; set; } = "#64748b";

    /// <summary>排序序号（小在前）。</summary>
    public int SortOrder { get; set; }
}
