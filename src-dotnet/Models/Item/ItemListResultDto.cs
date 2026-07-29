namespace SmartVault.Sidecar.Models;

/// <summary>item.list 分页结果。</summary>
public sealed class ItemListResultDto
{
    public List<ItemDto> Items { get; set; } = new();
    public int Total { get; set; }
    public int Limit { get; set; }
    public int Offset { get; set; }
    public bool HasMore { get; set; }
}
