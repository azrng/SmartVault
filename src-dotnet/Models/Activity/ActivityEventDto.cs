namespace SmartVault.Sidecar.Models;

/// <summary>一条事项活动记录；用于持久化、备份与恢复。</summary>
public sealed class ActivityEventDto
{
    public string Id { get; set; } = string.Empty;
    public string ItemId { get; set; } = string.Empty;
    public ActivityEventType EventType { get; set; }
    public string OccurredAt { get; set; } = string.Empty;
    public string ContentSnapshot { get; set; } = string.Empty;
    public int? FromProgress { get; set; }
    public int? ToProgress { get; set; }
}
