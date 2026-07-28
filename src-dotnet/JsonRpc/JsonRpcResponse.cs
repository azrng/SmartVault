namespace SmartVault.Sidecar.JsonRpc;

/// <summary>JSON-RPC 响应：成功带 Result，失败带 Error。</summary>
public sealed class JsonRpcResponse
{
    public object? Id { get; set; }

    /// <summary>成功时的结果；失败时为 null。</summary>
    public object? Result { get; set; }

    /// <summary>失败时的错误；成功时为 null。</summary>
    public JsonRpcError? Error { get; set; }

    /// <summary>构造成功响应。</summary>
    public static JsonRpcResponse Ok(object? id, object? result) => new() { Id = id, Result = result };

    /// <summary>构造失败响应。</summary>
    public static JsonRpcResponse Fail(object? id, string code, string message) =>
        new() { Id = id, Error = new JsonRpcError { Code = code, Message = message } };
}
