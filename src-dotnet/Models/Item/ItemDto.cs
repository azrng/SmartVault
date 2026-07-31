namespace SmartVault.Sidecar.Models;

/// <summary>事项（note/todo 统一模型）。与前端 src/types 的 Item 一一对应。</summary>
public sealed class ItemDto
{
    public string Id { get; set; } = string.Empty;
    public string Content { get; set; } = string.Empty;
    public ItemKind Kind { get; set; }
    public Quadrant? Quadrant { get; set; }
    public string? DueAt { get; set; }
    public string? DoneAt { get; set; }
    public string CreatedAt { get; set; } = string.Empty;
    public string UpdatedAt { get; set; } = string.Empty;
    public string? ArchivedAt { get; set; }
    public string? RemindAt { get; set; }
    public string? RemindedAt { get; set; }
    /// <summary>置顶时间；非空表示置顶。</summary>
    public string? PinnedAt { get; set; }
    /// <summary>象限内排序，越小越靠前。</summary>
    public int SortOrder { get; set; }
    /// <summary>重复规则：none / daily / weekly / monthly。</summary>
    public string Recurrence { get; set; } = "none";
    /// <summary>计划所属周的周一日期（YYYY-MM-DD）；空表示未计划。</summary>
    public string? PlannedForWeek { get; set; }
    /// <summary>待办执行进度，仅支持 0、25、50、75、100。</summary>
    public int Progress { get; set; }
    /// <summary>标记完成前的进度；取消完成时恢复并清空。</summary>
    public int? ProgressBeforeCompletion { get; set; }
    public List<string> TagIds { get; set; } = new();
    public List<string> CategoryIds { get; set; } = new();
}
