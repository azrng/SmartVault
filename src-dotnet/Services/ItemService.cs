using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.Models;
using SmartVault.Sidecar.Repositories;

namespace SmartVault.Sidecar.Services;

/// <summary>事项业务服务：校验、状态流转与仓储调用。</summary>
public sealed class ItemService
{
    private readonly ItemRepository _items;

    public ItemService(ItemRepository items)
    {
        _items = items;
    }

    /// <summary>按条件列出事项（含筛选与排序）。</summary>
    public List<ItemDto> List(ItemListQuery query) => _items.List(query);

    /// <summary>创建事项；内容不能为空，todo 可带象限与提醒。</summary>
    public ItemDto Create(CreateItemRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Content))
        {
            throw new DomainException("invalid", "内容不能为空");
        }

        var now = DateTime.UtcNow.ToString("o");
        var item = new ItemDto
        {
            Id = $"item_{Guid.NewGuid():N}",
            Content = request.Content.Trim(),
            Kind = request.Kind,
            Quadrant = request.Kind == ItemKind.Todo ? request.Quadrant : null,
            DueAt = request.DueAt,
            DoneAt = null,
            RemindAt = request.Kind == ItemKind.Todo ? request.RemindAt : null,
            CreatedAt = now,
            UpdatedAt = now
        };
        item.TagIds.AddRange(request.TagIds);
        item.CategoryIds.AddRange(request.CategoryIds);

        _items.Insert(item);
        return Require(item.Id);
    }

    /// <summary>更新内容、截止、提醒、标签与分类归属。</summary>
    public ItemDto Update(string id, UpdateItemRequest request)
    {
        Require(id);
        _items.Update(id, request.Content, request.DueAt, request.RemindAt, request.TagIds, request.CategoryIds);
        return Require(id);
    }

    /// <summary>note↔todo 互转；降为 note 时清空象限/截止/完成/提醒。</summary>
    public ItemDto Convert(string id, ConvertItemRequest request)
    {
        Require(id);
        _items.Convert(id, request.TargetKind, request.Quadrant);
        return Require(id);
    }

    /// <summary>修改象限；若原为 note 则自动转为 todo。</summary>
    public ItemDto MoveQuadrant(string id, MoveQuadrantRequest request)
    {
        Require(id);
        _items.MoveQuadrant(id, request.Quadrant);
        return Require(id);
    }

    /// <summary>标记完成或取消完成（写入/清空 done_at）。</summary>
    public ItemDto SetDone(string id, SetDoneRequest request)
    {
        Require(id);
        _items.SetDone(id, request.Done);
        return Require(id);
    }

    /// <summary>归档或从归档恢复（写入/清空 archived_at）。</summary>
    public ItemDto SetArchived(string id, SetArchivedRequest request)
    {
        Require(id);
        _items.SetArchived(id, request.Archived);
        return Require(id);
    }

    /// <summary>列出已到提醒时间且尚未标记提醒的未完成、未归档待办。</summary>
    public List<ItemDto> ListDueReminders() => _items.ListDueReminders();

    /// <summary>标记事项已发出提醒，避免重复通知。</summary>
    public void MarkReminded(string id) => _items.MarkReminded(id);

    /// <summary>按 id 取事项，不存在则抛 not_found。</summary>
    private ItemDto Require(string id)
    {
        return _items.FindById(id) ?? throw new DomainException("not_found", "事项不存在");
    }
}
