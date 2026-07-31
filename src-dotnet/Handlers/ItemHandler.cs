using SmartVault.Sidecar.JsonRpc;
using SmartVault.Sidecar.Models;
using SmartVault.Sidecar.Services;

namespace SmartVault.Sidecar.Handlers;

/// <summary>事项域 IPC Handler：转发 item.* 到 ItemService。</summary>
public sealed class ItemHandler : IRpcRouteProvider
{
    private readonly ItemService _service;
    private readonly IReadOnlyCollection<RpcRoute> _routes;

    public ItemHandler(ItemService service)
    {
        _service = service;
        _routes = new RpcRoute[]
        {
            RpcRoute.For<ItemListQuery, ItemListResultDto>("item.list", (req, _) => _service.List(req)),
            RpcRoute.For<CreateItemRequest, ItemDto>("item.create", (req, _) => _service.Create(req)),
            RpcRoute.For<UpdateItemRequest, ItemDto>("item.update", (req, _) => Update(req)),
            RpcRoute.For<ConvertItemRequest, ItemDto>("item.convert", (req, _) => Convert(req)),
            RpcRoute.For<MoveQuadrantRequest, ItemDto>("item.moveQuadrant", (req, _) => MoveQuadrant(req)),
            RpcRoute.For<SetDoneRequest, ItemDto>("item.toggleDone", (req, _) => ToggleDone(req)),
            RpcRoute.For<SetProgressRequest, ItemDto>("item.setProgress", (req, _) => _service.SetProgress(req)),
            RpcRoute.For<SetArchivedRequest, ItemDto>("item.archive", (req, _) => Archive(req)),
            RpcRoute.For<SetPinnedRequest, ItemDto>("item.setPinned", (req, _) => _service.SetPinned(req)),
            RpcRoute.For<ReorderItemsRequest, object>("item.reorder", (req, _) => _service.Reorder(req)),
            RpcRoute.For<BatchItemRequest, object>("item.batch", (req, _) => _service.Batch(req)),
            RpcRoute.For<IdRequest>("item.delete", async (req, _) => await _service.Delete(req.Id).ConfigureAwait(false)),
            RpcRoute.NoParams<List<ItemDto>>("item.listDueReminders", _ => _service.ListDueReminders()),
            RpcRoute.For<IdRequest>("item.markReminded", async (req, _) => await _service.MarkReminded(req.Id).ConfigureAwait(false)),
            RpcRoute.For<SnoozeReminderRequest, ItemDto>("item.snoozeReminder", (req, _) => _service.SnoozeReminder(req)),
            RpcRoute.For<WeekPlanRequest, List<ItemDto>>("item.listWeekPlan", (req, _) => _service.ListWeekPlan(req)),
            RpcRoute.For<SetWeekPlanRequest, ItemDto>("item.setWeekPlan", (req, _) => _service.SetWeekPlan(req))
        };
    }

    public IReadOnlyCollection<RpcRoute> Routes => _routes;

    private async Task<ItemDto> Update(UpdateItemRequest r)
    {
        return await _service.Update(r.Id, r).ConfigureAwait(false);
    }

    private async Task<ItemDto> Convert(ConvertItemRequest r)
    {
        return await _service.Convert(r.Id, r).ConfigureAwait(false);
    }

    private async Task<ItemDto> MoveQuadrant(MoveQuadrantRequest r)
    {
        return await _service.MoveQuadrant(r.Id, r).ConfigureAwait(false);
    }

    private async Task<ItemDto> ToggleDone(SetDoneRequest r)
    {
        return await _service.SetDone(r.Id, r).ConfigureAwait(false);
    }

    private async Task<ItemDto> Archive(SetArchivedRequest r)
    {
        return await _service.SetArchived(r.Id, r).ConfigureAwait(false);
    }
}
