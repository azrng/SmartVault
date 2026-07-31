namespace SmartVault.Sidecar.Models;

/// <summary>item.snoozeReminder 请求体。</summary>
public sealed class SnoozeReminderRequest
{
    public string Id { get; set; } = string.Empty;
    public string Until { get; set; } = string.Empty;
}
