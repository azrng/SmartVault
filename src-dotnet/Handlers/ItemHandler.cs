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
    /// <param name="method">方法名，如 item.list / item.create。</param>
    /// <param name="p">请求 params（camelCase JSON）。</param>
    /// <param name="ct">取消标记（当前同步实现，预留）。</param>
    /// <returns>业务结果对象；无返回值方法为 null。</returns>
    /// <remarks>
    /// 支持的 method：
    /// item.list — 按条件列出事项，params=ItemListQuery，返回 ItemDto[]；
    /// item.create — 创建，params=CreateItemRequest，返回 ItemDto；
    /// item.update — 更新内容/截止/提醒/标签/分类，params=UpdateItemRequest，返回 ItemDto；
    /// item.convert — note↔todo，params=ConvertItemRequest，返回 ItemDto；
    /// item.moveQuadrant — 改象限（note 拖入自动转 todo），params=MoveQuadrantRequest，返回 ItemDto；
    /// item.toggleDone — 完成/取消完成，params=SetDoneRequest，返回 ItemDto；
    /// item.archive — 归档/恢复，params=SetArchivedRequest，返回 ItemDto；
    /// item.listDueReminders — 到期未提醒列表，无 params，返回 ItemDto[]；
    /// item.markReminded — 标记已提醒，params=IdRequest，无 result。
    /// </remarks>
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
