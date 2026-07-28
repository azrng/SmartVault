namespace SmartVault.Sidecar.Models;

public sealed class SetArchivedRequest
{
    public string Id { get; set; } = string.Empty;
    public bool Archived { get; set; }
}
