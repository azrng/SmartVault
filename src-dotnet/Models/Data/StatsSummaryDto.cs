namespace SmartVault.Sidecar.Models;

/// <summary>stats.summary 返回的仪表盘汇总数据。</summary>
public sealed class StatsSummaryDto
{
    public int TotalItems { get; set; }
    public int NoteCount { get; set; }
    public int TodoCount { get; set; }
    public int OpenTodoCount { get; set; }
    public int DoneTodoCount { get; set; }
    public int ArchivedCount { get; set; }
    public int OverdueCount { get; set; }
    public int DueTodayCount { get; set; }
    public int CompletedTodayCount { get; set; }
    public int CompletedLast7Days { get; set; }
    public int CreatedLast7Days { get; set; }
    public Dictionary<string, int> ByQuadrant { get; set; } = new();
    public List<TagStatDto> TopTags { get; set; } = new();
    public List<CategoryStatDto> TopCategories { get; set; } = new();
}
