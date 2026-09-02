namespace SmartVault.Sidecar.Models;

/// <summary>timeline.list 分页结果。</summary>
public sealed class ActivityListResultDto
{
    public List<ActivityEntryDto> Activities { get; set; } = new();
    public int Total { get; set; }
    public int Limit { get; set; }
    public int Offset { get; set; }
    public bool HasMore { get; set; }
}
