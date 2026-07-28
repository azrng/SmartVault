namespace SmartVault.Sidecar.Models;

/// <summary>批量操作请求：归档 / 改象限 / 打标。</summary>
public sealed class BatchItemRequest
{
    public List<string> Ids { get; set; } = new();
    /// <summary>archive | unarchive | setQuadrant | addTags</summary>
    public string Action { get; set; } = string.Empty;
    public string? Quadrant { get; set; }
    public List<string>? TagIds { get; set; }
}
