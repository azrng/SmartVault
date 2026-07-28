namespace SmartVault.Sidecar.Models;

public sealed class ImportBackupRequest
{
    /// <summary>目前仅支持 replace（全量覆盖）。</summary>
    public string Mode { get; set; } = "replace";
    public BackupDto Backup { get; set; } = new();
}
