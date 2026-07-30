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
    public async Task<object?> HandleAsync(string method, JsonElement? p, CancellationToken ct)
    {
        return method switch
        {
            "item.list" => await _service.List(HandlerParams.Parse<ItemListQuery>(p)).ConfigureAwait(false),
            "item.create" => await _service.Create(HandlerParams.Parse<CreateItemRequest>(p)).ConfigureAwait(false),
            "item.update" => await Update(p).ConfigureAwait(false),
            "item.convert" => await Convert(p).ConfigureAwait(false),
            "item.moveQuadrant" => await MoveQuadrant(p).ConfigureAwait(false),
            "item.toggleDone" => await ToggleDone(p).ConfigureAwait(false),
            "item.archive" => await Archive(p).ConfigureAwait(false),
            "item.setPinned" => await _service.SetPinned(HandlerParams.Parse<SetPinnedRequest>(p)).ConfigureAwait(false),
            "item.reorder" => await _service.Reorder(HandlerParams.Parse<ReorderItemsRequest>(p)).ConfigureAwait(false),
            "item.batch" => await _service.Batch(HandlerParams.Parse<BatchItemRequest>(p)).ConfigureAwait(false),
            "item.delete" => await Delete(p).ConfigureAwait(false),
            "item.listDueReminders" => await _service.ListDueReminders().ConfigureAwait(false),
            "item.markReminded" => await MarkReminded(p).ConfigureAwait(false),
            _ => throw new DomainException("method_not_found", $"未知方法: {method}")
        };
    }

    private async Task<ItemDto> Update(JsonElement? p)
    {
        var r = HandlerParams.Parse<UpdateItemRequest>(p);
        return await _service.Update(r.Id, r).ConfigureAwait(false);
    }

    private async Task<ItemDto> Convert(JsonElement? p)
    {
        var r = HandlerParams.Parse<ConvertItemRequest>(p);
        return await _service.Convert(r.Id, r).ConfigureAwait(false);
    }

    private async Task<ItemDto> MoveQuadrant(JsonElement? p)
    {
        var r = HandlerParams.Parse<MoveQuadrantRequest>(p);
        return await _service.MoveQuadrant(r.Id, r).ConfigureAwait(false);
    }

    private async Task<ItemDto> ToggleDone(JsonElement? p)
    {
        var r = HandlerParams.Parse<SetDoneRequest>(p);
        return await _service.SetDone(r.Id, r).ConfigureAwait(false);
    }

    private async Task<ItemDto> Archive(JsonElement? p)
    {
        var r = HandlerParams.Parse<SetArchivedRequest>(p);
        return await _service.SetArchived(r.Id, r).ConfigureAwait(false);
    }

    private async Task<object?> MarkReminded(JsonElement? p)
    {
        await _service.MarkReminded(HandlerParams.Parse<IdRequest>(p).Id).ConfigureAwait(false);
        return null;
    }

    private async Task<object?> Delete(JsonElement? p)
    {
        await _service.Delete(HandlerParams.Parse<IdRequest>(p).Id).ConfigureAwait(false);
        return null;
    }
}
