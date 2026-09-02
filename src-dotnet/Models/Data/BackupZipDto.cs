namespace SmartVault.Sidecar.Models;

/// <summary>导出 ZIP 包（base64 便于跨 JSON-RPC 传输）。</summary>
public sealed class BackupZipDto
{
    public string FileName { get; set; } = "smartvault-backup.zip";
    public string MimeType { get; set; } = "application/zip";
    public string Base64 { get; set; } = string.Empty;
    public int TagCount { get; set; }
    public int CategoryCount { get; set; }
    public int ItemCount { get; set; }
    public int ActivityCount { get; set; }
}
