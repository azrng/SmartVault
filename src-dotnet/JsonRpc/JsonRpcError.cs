namespace SmartVault.Sidecar.JsonRpc;

public sealed class JsonRpcError
{
    public string Code { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
}
