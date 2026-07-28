namespace SmartVault.Sidecar.Models;

public sealed class ImportZipRequest
{
    public string Mode { get; set; } = "replace";
    public string Base64 { get; set; } = string.Empty;
}
