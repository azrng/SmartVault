using SmartVault.Sidecar.JsonRpc;
using SmartVault.Sidecar.Models;
using SmartVault.Sidecar.Services;

namespace SmartVault.Sidecar.Handlers;

/// <summary>活动时间轴 IPC Handler：转发 timeline.* 到 TimelineService。</summary>
public sealed class TimelineHandler : IRpcRouteProvider
{
    private readonly IReadOnlyCollection<RpcRoute> _routes;

    public TimelineHandler(TimelineService service)
    {
        _routes = new RpcRoute[]
        {
            RpcRoute.For<ActivityListQuery, ActivityListResultDto>("timeline.list", (req, _) => service.List(req))
        };
    }

    public IReadOnlyCollection<RpcRoute> Routes => _routes;
}
