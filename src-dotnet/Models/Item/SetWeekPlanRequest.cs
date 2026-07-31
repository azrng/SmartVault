namespace SmartVault.Sidecar.Models;

/// <summary>item.setWeekPlan 请求体。</summary>
public sealed class SetWeekPlanRequest
{
    public string Id { get; set; } = string.Empty;
    /// <summary>周一日期；null 表示从计划中移除。</summary>
    public string? WeekStart { get; set; }
}
