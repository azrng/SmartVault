namespace SmartVault.Sidecar.Models;

/// <summary>item.listWeekPlan 请求体。</summary>
public sealed class WeekPlanRequest
{
    /// <summary>周一日期（YYYY-MM-DD，本地自然周）。</summary>
    public string WeekStart { get; set; } = string.Empty;
}
