using System.Text.Json;
using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.Models;
using SmartVault.Sidecar.Services;

namespace SmartVault.Sidecar.Handlers;

/// <summary>事项域 IPC Handler：转发 item.* 到 ItemService。</summary>
public sealed class ItemHandler
{
    private readonly ItemService _service;

    public ItemHandler(ItemService service)
    {
        _service = service;
    }

    /// <summary>
    /// 处理事项相关 JSON-RPC 方法。
    /// </summary>
    /// <remarks>
    /// item.list / create / update / convert / moveQuadrant / toggleDone / archive /
    /// setPinned / reorder / batch / delete / listDueReminders / markReminded。
    /// </remarks>
    public Task<object?> HandleAsync(string method, JsonElement? p, CancellationToken ct)
    {
        object? result = method switch
        {
            "item.list" => _service.List(HandlerParams.Parse<ItemListQuery>(p)),
            "item.create" => _service.Create(HandlerParams.Parse<CreateItemRequest>(p)),
            "item.update" => Update(p),
            "item.convert" => Convert(p),
            "item.moveQuadrant" => MoveQuadrant(p),
            "item.toggleDone" => ToggleDone(p),
            "item.archive" => Archive(p),
            "item.setPinned" => _service.SetPinned(HandlerParams.Parse<SetPinnedRequest>(p)),
            "item.reorder" => _service.Reorder(HandlerParams.Parse<ReorderItemsRequest>(p)),
            "item.batch" => _service.Batch(HandlerParams.Parse<BatchItemRequest>(p)),
            "item.delete" => Delete(p),
            "item.listDueReminders" => _service.ListDueReminders(),
            "item.markReminded" => MarkReminded(p),
            _ => throw new DomainException("method_not_found", $"未知方法: {method}")
        };
        return Task.FromResult<object?>(result);
    }

    private ItemDto Update(JsonElement? p)
    {
        var r = HandlerParams.Parse<UpdateItemRequest>(p);
        return _service.Update(r.Id, r);
    }

    private ItemDto Convert(JsonElement? p)
    {
        var r = HandlerParams.Parse<ConvertItemRequest>(p);
        return _service.Convert(r.Id, r);
    }

    private ItemDto MoveQuadrant(JsonElement? p)
    {
        var r = HandlerParams.Parse<MoveQuadrantRequest>(p);
        return _service.MoveQuadrant(r.Id, r);
    }

    private ItemDto ToggleDone(JsonElement? p)
    {
        var r = HandlerParams.Parse<SetDoneRequest>(p);
        return _service.SetDone(r.Id, r);
    }

    private ItemDto Archive(JsonElement? p)
    {
        var r = HandlerParams.Parse<SetArchivedRequest>(p);
        return _service.SetArchived(r.Id, r);
    }

    private object? MarkReminded(JsonElement? p)
    {
        _service.MarkReminded(HandlerParams.Parse<IdRequest>(p).Id);
        return null;
    }

    private object? Delete(JsonElement? p)
    {
        _service.Delete(HandlerParams.Parse<IdRequest>(p).Id);
        return null;
    }
}
