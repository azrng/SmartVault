namespace SmartVault.Sidecar.Models;

public enum ItemKind
{
    Note,
    Todo
}

public enum Quadrant
{
    Q1,
    Q2,
    Q3,
    Q4
}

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
    public List<string> TagIds { get; set; } = new();
    public List<string> CategoryIds { get; set; } = new();
}
