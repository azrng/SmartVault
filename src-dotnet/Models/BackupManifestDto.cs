namespace SmartVault.Sidecar.Models;

/// <summary>ZIP 包内 manifest.json</summary>
public sealed class BackupManifestDto
{
    public string Format { get; set; } = "smartvault-backup";
    public int Version { get; set; } = 1;
    public string ExportedAt { get; set; } = string.Empty;
    public string App { get; set; } = "SmartVault";
    public string[] Files { get; set; } = Array.Empty<string>();
    public BackupCountsDto Counts { get; set; } = new();
}
