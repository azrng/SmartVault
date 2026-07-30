using System.Data;
using SmartVault.Sidecar.Models;

namespace SmartVault.Sidecar.Repositories;

/// <summary>事项表数据访问契约（供 Service 依赖与测试替换）。</summary>
public interface IItemRepository
{
    ItemListResultDto List(ItemListQuery query);
    List<ItemDto> ListAll(ItemListQuery query);
    ItemDto? FindById(string id);
    void Insert(ItemDto item);
    void ReplaceAll(IEnumerable<ItemDto> items, IDbTransaction tx);
    void Update(string id, string? content, string? dueAt, string? remindAt, List<string>? tagIds, List<string>? categoryIds, string? recurrence = null);
    void SetPinned(string id, bool pinned);
    void Reorder(string quadrant, List<string> orderedIds);
    void AddTags(string id, List<string> tagIds);
    void Convert(string id, ItemKind targetKind, Quadrant? quadrant);
    void MoveQuadrant(string id, Quadrant quadrant);
    void SetDone(string id, bool done);
    void SetArchived(string id, bool archived);
    void Delete(string id);
    List<ItemDto> ListDueReminders();
    void MarkReminded(string id);
    List<string> CategoryIdsOf(string id);
}
