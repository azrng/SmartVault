using System.Data;
using SmartVault.Sidecar.Models;

namespace SmartVault.Sidecar.Repositories;

/// <summary>事项表数据访问契约（供 Service 依赖与测试替换）。</summary>
public interface IItemRepository
{
    Task<ItemListResultDto> List(ItemListQuery query);
    Task<List<ItemDto>> ListAll(ItemListQuery query);
    Task<ItemDto?> FindById(string id);
    Task Insert(ItemDto item);
    Task ReplaceAll(IEnumerable<ItemDto> items, IDbTransaction tx);
    Task Update(string id, string? content, string? dueAt, string? remindAt, List<string>? tagIds, List<string>? categoryIds, string? recurrence = null, string? createdAt = null);
    Task SetPinned(string id, bool pinned);
    Task Reorder(string quadrant, List<string> orderedIds);
    Task AddTags(string id, List<string> tagIds);
    Task Convert(string id, ItemKind targetKind, Quadrant? quadrant);
    Task MoveQuadrant(string id, Quadrant quadrant);
    Task SetDone(string id, bool done);
    Task SetProgress(string id, int progress);
    Task SetArchived(string id, bool archived);
    Task Delete(string id);
    Task<List<ItemDto>> ListDueReminders();
    Task MarkReminded(string id);
    Task SnoozeReminder(string id, string until);
    Task<List<ItemDto>> ListWeekPlan(string weekStart);
    Task SetWeekPlan(string id, string? weekStart);
    Task<List<string>> CategoryIdsOf(string id);
}
