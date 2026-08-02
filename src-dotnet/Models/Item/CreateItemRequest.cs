namespace SmartVault.Sidecar.Models;

/// <summary>item.create 请求体。</summary>
public sealed class CreateItemRequest
{
    public string Content { get; set; } = string.Empty;
    public ItemKind Kind { get; set; } = ItemKind.Note;
    public Quadrant? Quadrant { get; set; }
    public string? DueAt { get; set; }
    public string? RemindAt { get; set; }
    public string? Recurrence { get; set; }
    public int Progress { get; set; }
    public List<string> TagIds { get; set; } = new();
    public List<string> CategoryIds { get; set; } = new();
    public string? CreatedAt { get; set; }
}
