using System.Text.Json;
using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.JsonRpc;

namespace SmartVault.Sidecar.Handlers;

public static class HandlerParams
{
    public static T Parse<T>(JsonElement? p)
    {
        var raw = p is null || p.Value.ValueKind == JsonValueKind.Null
            ? "{}"
            : p.Value.GetRawText();
        return JsonSerializer.Deserialize<T>(raw, JsonRpcOptions.Default)
            ?? throw new DomainException("invalid", "参数解析失败");
    }
}
