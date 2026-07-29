namespace SmartVault.Sidecar.Models;

/// <summary>云端一条备份的元信息。</summary>
public sealed class BackupEntryDto
{
    /// <summary>备份文件名，如 smartvault-20260729-103000.zip。</summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>导出时间（ISO 8601，UTC）。</summary>
    public string ExportedAt { get; set; } = string.Empty;

    /// <summary>文件字节数。</summary>
    public long SizeBytes { get; set; }

    /// <summary>
    /// 事项数；上传成功后即时已知，而历史列表因不下载文件无法解析，故为 null（前端显示「—」）。
    /// </summary>
    public int? ItemCount { get; set; }
}
