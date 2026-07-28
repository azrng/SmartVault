namespace SmartVault.Sidecar.JsonRpc;

/// <summary>JSON-RPC 错误体：稳定 code + 可读 message。</summary>
public sealed class JsonRpcError
{
    public string Code { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
}
