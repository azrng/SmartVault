namespace SmartVault.Sidecar.JsonRpc;

public sealed class JsonRpcResponse
{
    public object? Id { get; set; }

    /// <summary>成功时的结果；失败时为 null（序列化时忽略）。</summary>
    public object? Result { get; set; }

    /// <summary>失败时的错误；成功时为 null（序列化时忽略）。</summary>
    public JsonRpcError? Error { get; set; }

    public static JsonRpcResponse Ok(object? id, object? result) => new() { Id = id, Result = result };

    public static JsonRpcResponse Fail(object? id, string code, string message) =>
        new() { Id = id, Error = new JsonRpcError { Code = code, Message = message } };
}
