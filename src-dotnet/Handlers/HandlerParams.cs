using System.Text.Json;
using MyTask.Sidecar.Errors;
using MyTask.Sidecar.JsonRpc;

namespace MyTask.Sidecar.Handlers;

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
