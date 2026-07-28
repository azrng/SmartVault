namespace SmartVault.Sidecar.Models;

/// <summary>导入结果摘要。</summary>
public sealed class ImportResultDto
{
    public string Mode { get; set; } = "replace";
    public int TagCount { get; set; }
    public int CategoryCount { get; set; }
    public int ItemCount { get; set; }
}
