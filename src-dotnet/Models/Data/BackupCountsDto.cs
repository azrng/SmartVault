namespace SmartVault.Sidecar.Models;

/// <summary>备份包内各实体数量统计。</summary>
public sealed class BackupCountsDto
{
    public int Tags { get; set; }
    public int Categories { get; set; }
    public int Items { get; set; }
    public int Activities { get; set; }
}
