using System.Text.Json;
using MyTask.Sidecar.Errors;
using MyTask.Sidecar.Models;
using MyTask.Sidecar.Services;

namespace MyTask.Sidecar.Handlers;

public sealed class ItemHandler
{
    private readonly ItemService _service;

    public ItemHandler(ItemService service)
    {
        _service = service;
    }

    public Task<object?> HandleAsync(string method, JsonElement? p, CancellationToken ct)
    {
        object? result;
        switch (method)
        {
            case "item.list":
                result = _service.List(HandlerParams.Parse<ItemListQuery>(p));
                break;
            case "item.create":
            {
                var r = HandlerParams.Parse<CreateItemRequest>(p);
                result = _service.Create(r);
                break;
            }
            case "item.update":
            {
                var r = HandlerParams.Parse<UpdateItemRequest>(p);
                result = _service.Update(r.Id, r);
                break;
            }
            case "item.convert":
            {
                var r = HandlerParams.Parse<ConvertItemRequest>(p);
                result = _service.Convert(r.Id, r);
                break;
            }
            case "item.moveQuadrant":
            {
                var r = HandlerParams.Parse<MoveQuadrantRequest>(p);
                result = _service.MoveQuadrant(r.Id, r);
                break;
            }
            case "item.toggleDone":
            {
                var r = HandlerParams.Parse<SetDoneRequest>(p);
                result = _service.SetDone(r.Id, r);
                break;
            }
            case "item.archive":
            {
                var r = HandlerParams.Parse<SetArchivedRequest>(p);
                result = _service.SetArchived(r.Id, r);
                break;
            }
            case "item.listDueReminders":
                result = _service.ListDueReminders();
                break;
            case "item.markReminded":
            {
                var r = HandlerParams.Parse<IdRequest>(p);
                _service.MarkReminded(r.Id);
                result = null;
                break;
            }
            default:
                throw new DomainException("method_not_found", $"未知方法: {method}");
        }

        return Task.FromResult<object?>(result);
    }
}
