using System.Text.Json;

namespace SmartVault.Sidecar.JsonRpc;

/// <summary>JSON-RPC 请求（每行一个 JSON 对象）。</summary>
public sealed class JsonRpcRequest
{
    public object? Id { get; set; }
    public string Method { get; set; } = string.Empty;
    public JsonElement? Params { get; set; }
}
