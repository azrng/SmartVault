namespace SmartVault.Sidecar.Models;

/// <summary>时间轴展示项：活动快照加事项当前状态。</summary>
public sealed class ActivityEntryDto
{
    public string Id { get; set; } = string.Empty;
    public string ItemId { get; set; } = string.Empty;
    public ActivityEventType EventType { get; set; }
    public string OccurredAt { get; set; } = string.Empty;
    public string ContentSnapshot { get; set; } = string.Empty;
    public int? FromProgress { get; set; }
    public int? ToProgress { get; set; }
    public ItemDto Item { get; set; } = new();
}
