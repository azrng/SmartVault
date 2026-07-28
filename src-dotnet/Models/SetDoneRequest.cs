namespace SmartVault.Sidecar.Models;

public sealed class SetDoneRequest
{
    public string Id { get; set; } = string.Empty;
    public bool Done { get; set; }
}
