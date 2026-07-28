namespace SmartVault.Sidecar.Models;

public sealed class CreateItemRequest
{
    public string Content { get; set; } = string.Empty;
    public ItemKind Kind { get; set; } = ItemKind.Note;
    public Quadrant? Quadrant { get; set; }
    public string? DueAt { get; set; }
    public string? RemindAt { get; set; }
    public List<string> TagIds { get; set; } = new();
    public List<string> CategoryIds { get; set; } = new();
}

public sealed class UpdateItemRequest
{
    public string Id { get; set; } = string.Empty;
    public string? Content { get; set; }
    public string? DueAt { get; set; }
    public string? RemindAt { get; set; }
    public List<string>? TagIds { get; set; }
    public List<string>? CategoryIds { get; set; }
}

public sealed class ConvertItemRequest
{
    public string Id { get; set; } = string.Empty;
    public ItemKind TargetKind { get; set; }
    public Quadrant? Quadrant { get; set; }
}

public sealed class MoveQuadrantRequest
{
    public string Id { get; set; } = string.Empty;
    public Quadrant Quadrant { get; set; }
}

public sealed class SetDoneRequest
{
    public string Id { get; set; } = string.Empty;
    public bool Done { get; set; }
}

public sealed class SetArchivedRequest
{
    public string Id { get; set; } = string.Empty;
    public bool Archived { get; set; }
}
