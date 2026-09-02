using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.Models;
using SmartVault.Sidecar.Repositories;

namespace SmartVault.Sidecar.Services;

/// <summary>活动时间轴业务服务：校验查询参数并委托事项仓储读取历史活动。</summary>
public sealed class TimelineService
{
    private static readonly HashSet<string> EventTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "all",
        "created",
        "progresschanged",
        "progress_changed",
        "completed",
        "reopened"
    };

    private readonly IItemRepository _items;

    public TimelineService(IItemRepository items)
    {
        _items = items;
    }

    /// <summary>按活动发生时间分页读取事项活动。</summary>
    public Task<ActivityListResultDto> List(ActivityListQuery query)
    {
        var scope = (query.ArchiveScope ?? "all").Trim().ToLowerInvariant();
        if (scope is not ("active" or "archived" or "all"))
        {
            throw new DomainException("invalid_params", "归档范围无效");
        }

        var eventType = (query.EventType ?? "all").Trim();
        if (!EventTypes.Contains(eventType))
        {
            throw new DomainException("invalid_params", "活动类型无效");
        }

        query.ArchiveScope = scope;
        query.EventType = eventType;
        return _items.ListActivity(query);
    }
}
