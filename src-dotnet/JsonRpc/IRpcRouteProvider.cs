namespace SmartVault.Sidecar.JsonRpc;

/// <summary>为 Dispatcher 提供 JSON-RPC method 路由。</summary>
public interface IRpcRouteProvider
{
    IReadOnlyCollection<RpcRoute> Routes { get; }
}
