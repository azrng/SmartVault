namespace SmartVault.Sidecar.Models;

/// <summary>简单成功结果（删除备份等）。</summary>
public sealed class SyncOkDto
{
    /// <summary>是否成功。</summary>
    public bool Ok { get; set; }
}
