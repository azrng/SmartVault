namespace SmartVault.Sidecar.Models;

public sealed class UpdateItemRequest
{
    public string Id { get; set; } = string.Empty;
    public string? Content { get; set; }
    public string? DueAt { get; set; }
    public string? RemindAt { get; set; }
    public List<string>? TagIds { get; set; }
    public List<string>? CategoryIds { get; set; }
}
