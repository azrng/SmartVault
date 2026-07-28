using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.Models;
using SmartVault.Sidecar.Repositories;

namespace SmartVault.Sidecar.Services;

public sealed class ItemService
{
    private readonly ItemRepository _items;

    public ItemService(ItemRepository items)
    {
        _items = items;
    }

    public List<ItemDto> List(ItemListQuery query) => _items.List(query);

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

    public ItemDto Update(string id, UpdateItemRequest request)
    {
        Require(id);
        _items.Update(id, request.Content, request.DueAt, request.RemindAt, request.TagIds, request.CategoryIds);
        return Require(id);
    }

    public ItemDto Convert(string id, ConvertItemRequest request)
    {
        Require(id);
        _items.Convert(id, request.TargetKind, request.Quadrant);
        return Require(id);
    }

    public ItemDto MoveQuadrant(string id, MoveQuadrantRequest request)
    {
        Require(id);
        _items.MoveQuadrant(id, request.Quadrant);
        return Require(id);
    }

    public ItemDto SetDone(string id, SetDoneRequest request)
    {
        Require(id);
        _items.SetDone(id, request.Done);
        return Require(id);
    }

    public ItemDto SetArchived(string id, SetArchivedRequest request)
    {
        Require(id);
        _items.SetArchived(id, request.Archived);
        return Require(id);
    }

    public List<ItemDto> ListDueReminders() => _items.ListDueReminders();

    public void MarkReminded(string id) => _items.MarkReminded(id);

    private ItemDto Require(string id)
    {
        return _items.FindById(id) ?? throw new DomainException("not_found", "事项不存在");
    }
}
