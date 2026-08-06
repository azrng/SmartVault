namespace SmartVault.Sidecar.Models;

/// <summary>
/// item.list 查询参数。
/// kind/quadrant/done 用字符串以兼容 "all"。
/// Limit&gt;0 时分页；ArchiveScope 控制归档范围。
/// </summary>
public sealed class ItemListQuery
{
    public string Kind { get; set; } = "all"; // all | note | todo
    public string Quadrant { get; set; } = "all"; // all | q1..q4
    public string CategoryId { get; set; } = "all";
    public string TagId { get; set; } = "all";
    public string Keyword { get; set; } = string.Empty;
    public string Done { get; set; } = "all"; // all | open | done
    /// <summary>兼容旧字段：true=仅归档，false=仅未归档。当 ArchiveScope 有值时优先生效。</summary>
    public bool Archived { get; set; } = false;
    /// <summary>active | archived | all。空则回退 Archived 布尔。</summary>
    public string ArchiveScope { get; set; } = string.Empty;
    /// <summary>default | created | due | done</summary>
    public string SortBy { get; set; } = "default";
    /// <summary>分页大小；0 表示不限制（调用方应自行约束）。最大 200。</summary>
    public int Limit { get; set; } = 0;
    /// <summary>分页偏移。</summary>
    public int Offset { get; set; } = 0;
    /// <summary>截止日起始（含），ISO 或 YYYY-MM-DD。</summary>
    public string? DueFrom { get; set; }
    /// <summary>截止日结束（含），ISO 或 YYYY-MM-DD。</summary>
    public string? DueTo { get; set; }
    /// <summary>创建时间起始（含），ISO 或 YYYY-MM-DD。仅 YYYY-MM-DD 时按本地日起算。</summary>
    public string? CreatedFrom { get; set; }
    /// <summary>创建时间结束（含），ISO 或 YYYY-MM-DD。仅 YYYY-MM-DD 时按本地日终算。</summary>
    public string? CreatedTo { get; set; }
    /// <summary>完成时间起始（含），ISO 或 YYYY-MM-DD。仅 YYYY-MM-DD 时按本地日起算。</summary>
    public string? DoneFrom { get; set; }
    /// <summary>完成时间结束（含），ISO 或 YYYY-MM-DD。仅 YYYY-MM-DD 时按本地日终算。</summary>
    public string? DoneTo { get; set; }
}
