using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace SmartVault.Sidecar.JsonRpc;

/// <summary>JSON-RPC 请求（每行一个 JSON 对象）。</summary>
public sealed class JsonRpcRequest
{
    public object? Id { get; set; }
    public string Method { get; set; } = string.Empty;
    public JsonElement? Params { get; set; }
}

public sealed class JsonRpcError
{
    public string Code { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
}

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

/// <summary>统一序列化选项：camelCase、枚举字符串、中文不转义。</summary>
public static class JsonRpcOptions
{
    public static readonly JsonSerializerOptions Default = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        Converters = { new JsonStringEnumConverter(JsonNamingPolicy.CamelCase) }
    };
}
