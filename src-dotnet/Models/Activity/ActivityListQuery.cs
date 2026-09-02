namespace SmartVault.Sidecar.Models;

/// <summary>timeline.list 查询参数。</summary>
public sealed class ActivityListQuery
{
    /// <summary>active / archived / all。</summary>
    public string ArchiveScope { get; set; } = "all";
    /// <summary>all / created / progressChanged / completed / reopened。</summary>
    public string EventType { get; set; } = "all";
    /// <summary>活动时间起始（含），ISO 或 YYYY-MM-DD。</summary>
    public string? From { get; set; }
    /// <summary>活动时间结束（含），ISO 或 YYYY-MM-DD。</summary>
    public string? To { get; set; }
    /// <summary>分页大小；0 表示不限制（内部备份场景）。</summary>
    public int Limit { get; set; } = 50;
    /// <summary>分页偏移。</summary>
    public int Offset { get; set; }
}
