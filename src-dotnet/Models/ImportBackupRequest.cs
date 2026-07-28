namespace SmartVault.Sidecar.Models;

/// <summary>data.import 请求：目前仅支持 mode=replace。</summary>
public sealed class ImportBackupRequest
{
    /// <summary>导入模式，目前仅 replace（全量覆盖）。</summary>
    public string Mode { get; set; } = "replace";
    public BackupDto Backup { get; set; } = new();
}
