using System.Text.Json;
using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.JsonRpc;

namespace SmartVault.Sidecar.Handlers;

/// <summary>Handler 参数解析工具：将 JSON-RPC params 反序列化为强类型。</summary>
public static class HandlerParams
{
    /// <summary>
    /// 将 params 反序列化为 T；params 为空时按空对象解析。
    /// </summary>
    /// <typeparam name="T">请求类型。</typeparam>
    /// <param name="p">JSON-RPC params 节点。</param>
    /// <returns>解析后的请求对象。</returns>
    /// <exception cref="DomainException">反序列化失败时 code=invalid。</exception>
    public static T Parse<T>(JsonElement? p)
    {
        var raw = p is null || p.Value.ValueKind == JsonValueKind.Null
            ? "{}"
            : p.Value.GetRawText();
        return JsonSerializer.Deserialize<T>(raw, JsonRpcOptions.Default)
            ?? throw new DomainException("invalid", "参数解析失败");
    }
}
