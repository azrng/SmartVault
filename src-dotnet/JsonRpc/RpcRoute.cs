using System.Text.Json;
using SmartVault.Sidecar.Errors;

namespace SmartVault.Sidecar.JsonRpc;

/// <summary>单个 JSON-RPC method 的路由定义。</summary>
public sealed class RpcRoute
{
    private readonly Func<JsonElement?, CancellationToken, Task<object?>> _invoke;

    private RpcRoute(
        string method,
        Type? paramsType,
        Type? resultType,
        Func<JsonElement?, CancellationToken, Task<object?>> invoke,
        bool streaming)
    {
        Method = method;
        ParamsType = paramsType;
        ResultType = resultType;
        Streaming = streaming;
        _invoke = invoke;
    }

    public string Method { get; }
    public Type? ParamsType { get; }
    public Type? ResultType { get; }
    public bool Streaming { get; }

    /// <summary>执行已注册的 JSON-RPC method。</summary>
    public Task<object?> InvokeAsync(JsonElement? parameters, CancellationToken ct) => _invoke(parameters, ct);

    /// <summary>注册有参数、有返回值的 JSON-RPC method。</summary>
    public static RpcRoute For<TParams, TResult>(
        string method,
        Func<TParams, CancellationToken, Task<TResult>> invoke,
        bool streaming = false)
    {
        return new RpcRoute(
            method,
            typeof(TParams),
            typeof(TResult),
            async (p, ct) => await invoke(Parse<TParams>(p), ct).ConfigureAwait(false),
            streaming);
    }

    /// <summary>注册有参数、无返回值的 JSON-RPC method。</summary>
    public static RpcRoute For<TParams>(
        string method,
        Func<TParams, CancellationToken, Task> invoke,
        bool streaming = false)
    {
        return new RpcRoute(
            method,
            typeof(TParams),
            null,
            async (p, ct) =>
            {
                await invoke(Parse<TParams>(p), ct).ConfigureAwait(false);
                return null;
            },
            streaming);
    }

    /// <summary>注册无参数、有返回值的 JSON-RPC method。</summary>
    public static RpcRoute NoParams<TResult>(
        string method,
        Func<CancellationToken, Task<TResult>> invoke,
        bool streaming = false)
    {
        return new RpcRoute(
            method,
            null,
            typeof(TResult),
            async (_, ct) => await invoke(ct).ConfigureAwait(false),
            streaming);
    }

    /// <summary>注册无参数、无返回值的 JSON-RPC method。</summary>
    public static RpcRoute NoParams(
        string method,
        Func<CancellationToken, Task> invoke,
        bool streaming = false)
    {
        return new RpcRoute(
            method,
            null,
            null,
            async (_, ct) =>
            {
                await invoke(ct).ConfigureAwait(false);
                return null;
            },
            streaming);
    }

    private static T Parse<T>(JsonElement? p)
    {
        var raw = p is null || p.Value.ValueKind == JsonValueKind.Null
            ? "{}"
            : p.Value.GetRawText();
        return JsonSerializer.Deserialize<T>(raw, JsonRpcOptions.Default)
            ?? throw new DomainException("invalid", "参数解析失败");
    }
}
