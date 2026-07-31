using System.Text.Json;
using SmartVault.Sidecar.Errors;

namespace SmartVault.Sidecar.JsonRpc;

/// <summary>按 method 精确匹配到已注册的 JSON-RPC 路由。</summary>
public sealed class Dispatcher
{
    private readonly Dictionary<string, RpcRoute> _routes;

    public Dispatcher(IEnumerable<IRpcRouteProvider> routeProviders)
    {
        _routes = new Dictionary<string, RpcRoute>(StringComparer.Ordinal);
        foreach (var route in routeProviders.SelectMany(p => p.Routes))
        {
            if (!_routes.TryAdd(route.Method, route))
            {
                throw new InvalidOperationException($"重复 JSON-RPC method: {route.Method}");
            }
        }
    }

    public IReadOnlyCollection<RpcRoute> Routes => _routes.Values;

    /// <summary>
    /// 按 method 前缀分发到对应 Handler。
    /// </summary>
    /// <param name="method">完整 JSON-RPC method。</param>
    /// <param name="p">请求 params。</param>
    /// <param name="ct">取消标记。</param>
    public Task<object?> HandleAsync(string method, JsonElement? p, CancellationToken ct)
    {
        if (_routes.TryGetValue(method, out var route))
        {
            return route.InvokeAsync(p, ct);
        }
        throw new DomainException("method_not_found", $"未知方法: {method}");
    }

    /// <summary>是否为流式方法（需在主循环中 detach 处理，避免阻塞读不到取消命令）。</summary>
    public bool IsStreaming(string method) => _routes.TryGetValue(method, out var route) && route.Streaming;
}
