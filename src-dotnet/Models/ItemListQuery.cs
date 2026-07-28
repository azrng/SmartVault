namespace SmartVault.Sidecar.Models;

public enum DoneFilter
{
    All,
    Open,
    Done
}

/// <summary>item.list 查询参数。kind/quadrant/done 用字符串以兼容 "all"。</summary>
public sealed class ItemListQuery
{
    public string Kind { get; set; } = "all"; // all | note | todo
    public string Quadrant { get; set; } = "all"; // all | q1..q4
    public string CategoryId { get; set; } = "all";
    public string TagId { get; set; } = "all";
    public string Keyword { get; set; } = string.Empty;
    public string Done { get; set; } = "all"; // all | open | done
    public bool Archived { get; set; } = false;
}
