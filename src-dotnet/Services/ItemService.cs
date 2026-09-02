using System.Globalization;
using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.Models;
using SmartVault.Sidecar.Repositories;

namespace SmartVault.Sidecar.Services;

/// <summary>事项业务服务：校验、状态流转与仓储调用（全异步）。</summary>
public sealed class ItemService
{
    private readonly IItemRepository _items;

    public ItemService(IItemRepository items)
    {
        _items = items;
    }

    /// <summary>按条件列出事项（含筛选、排序与分页）。</summary>
    public Task<ItemListResultDto> List(ItemListQuery query) => _items.List(query);

    /// <summary>按 id 取事项（不存在抛 not_found）。供 Agent 工具读取现状（如合并标签）。</summary>
    public Task<ItemDto> Get(string id) => Require(id);

    /// <summary>创建事项；内容不能为空，todo 可带象限、提醒与重复规则。</summary>
    public async Task<ItemDto> Create(CreateItemRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Content))
        {
            throw new DomainException("invalid", "内容不能为空");
        }

        var now = DateTime.UtcNow.ToString("o");
        var created = NormalizeCreatedAt(request.CreatedAt) ?? now;
        var item = new ItemDto
        {
            Id = $"item_{Guid.NewGuid():N}",
            Content = request.Content.Trim(),
            Kind = request.Kind,
            Quadrant = request.Kind == ItemKind.Todo ? request.Quadrant : null,
            DueAt = request.DueAt,
            DoneAt = null,
            RemindAt = request.Kind == ItemKind.Todo ? request.RemindAt : null,
            Recurrence = request.Kind == ItemKind.Todo
                ? NormalizeRecurrence(request.Recurrence)
                : "none",
            Progress = request.Kind == ItemKind.Todo ? ValidateProgress(request.Progress) : 0,
            CreatedAt = created,
            UpdatedAt = now
        };
        item.TagIds.AddRange(request.TagIds);
        item.CategoryIds.AddRange(request.CategoryIds);

        await _items.Insert(item).ConfigureAwait(false);
        return await Require(item.Id).ConfigureAwait(false);
    }

    /// <summary>更新内容、截止、提醒、标签、分类与重复规则。</summary>
    public async Task<ItemDto> Update(string id, UpdateItemRequest request)
    {
        await Require(id).ConfigureAwait(false);
        await _items.Update(
            id,
            request.Content,
            request.DueAt,
            request.RemindAt,
            request.TagIds,
            request.CategoryIds,
            request.Recurrence is null ? null : NormalizeRecurrence(request.Recurrence),
            NormalizeCreatedAt(request.CreatedAt)).ConfigureAwait(false);
        return await Require(id).ConfigureAwait(false);
    }

    /// <summary>仅设置未完成待办的执行进度，不改变其他事项字段。</summary>
    public async Task<ItemDto> SetProgress(SetProgressRequest request)
    {
        var item = await Require(request.Id).ConfigureAwait(false);
        if (item.Kind != ItemKind.Todo || item.DoneAt is not null)
        {
            throw new DomainException("invalid_state", "只有未完成待办可以调整进度");
        }
        var progress = ValidateProgress(request.Progress);
        if (item.Progress == progress)
        {
            return item;
        }
        await _items.SetProgress(item.Id, progress, item.Progress, item.Content).ConfigureAwait(false);
        return await Require(item.Id).ConfigureAwait(false);
    }

    /// <summary>note↔todo 互转；降为 note 时清空象限/截止/完成/提醒。</summary>
    public async Task<ItemDto> Convert(string id, ConvertItemRequest request)
    {
        await Require(id).ConfigureAwait(false);
        await _items.Convert(id, request.TargetKind, request.Quadrant).ConfigureAwait(false);
        return await Require(id).ConfigureAwait(false);
    }

    /// <summary>修改象限；若原为 note 则自动转为 todo。</summary>
    public async Task<ItemDto> MoveQuadrant(string id, MoveQuadrantRequest request)
    {
        await Require(id).ConfigureAwait(false);
        await _items.MoveQuadrant(id, request.Quadrant).ConfigureAwait(false);
        return await Require(id).ConfigureAwait(false);
    }

    /// <summary>
    /// 标记完成或取消完成。
    /// 完成且配置了重复规则时：保留本条完成态，并自动生成下一条未完成待办。
    /// </summary>
    public async Task<ItemDto> SetDone(string id, SetDoneRequest request)
    {
        var existing = await Require(id).ConfigureAwait(false);
        if (request.Done == (existing.DoneAt is not null))
        {
            return existing;
        }

        var restoredProgress = existing.ProgressBeforeCompletion ?? 0;
        var nextProgress = request.Done ? 100 : restoredProgress;
        await _items.SetDone(id, request.Done, existing.Progress, nextProgress, existing.Content).ConfigureAwait(false);

        if (request.Done
            && existing.Kind == ItemKind.Todo
            && !string.Equals(existing.Recurrence, "none", StringComparison.OrdinalIgnoreCase)
            && !string.IsNullOrWhiteSpace(existing.Recurrence))
        {
            await SpawnNextOccurrence(existing).ConfigureAwait(false);
        }

        return await Require(id).ConfigureAwait(false);
    }

    /// <summary>归档或从归档恢复（写入/清空 archived_at）。</summary>
    public async Task<ItemDto> SetArchived(string id, SetArchivedRequest request)
    {
        await Require(id).ConfigureAwait(false);
        await _items.SetArchived(id, request.Archived).ConfigureAwait(false);
        return await Require(id).ConfigureAwait(false);
    }

    /// <summary>硬删除事项及其关联；不存在则抛 not_found。</summary>
    public async Task Delete(string id)
    {
        await Require(id).ConfigureAwait(false);
        await _items.Delete(id).ConfigureAwait(false);
    }

    /// <summary>置顶或取消置顶。</summary>
    public async Task<ItemDto> SetPinned(SetPinnedRequest request)
    {
        await Require(request.Id).ConfigureAwait(false);
        await _items.SetPinned(request.Id, request.Pinned).ConfigureAwait(false);
        return await Require(request.Id).ConfigureAwait(false);
    }

    /// <summary>批量归档 / 恢复 / 改象限 / 追加标签。</summary>
    public async Task<object> Batch(BatchItemRequest request)
    {
        if (request.Ids.Count == 0)
        {
            throw new DomainException("invalid", "未选择事项");
        }

        switch (request.Action)
        {
            case "archive":
                foreach (var id in request.Ids) await _items.SetArchived(id, true).ConfigureAwait(false);
                break;
            case "unarchive":
                foreach (var id in request.Ids) await _items.SetArchived(id, false).ConfigureAwait(false);
                break;
            case "setQuadrant":
                if (string.IsNullOrWhiteSpace(request.Quadrant)
                    || !Enum.TryParse<Quadrant>(request.Quadrant, true, out var q))
                {
                    throw new DomainException("invalid", "象限无效");
                }
                foreach (var id in request.Ids) await _items.MoveQuadrant(id, q).ConfigureAwait(false);
                break;
            case "addTags":
                if (request.TagIds is null || request.TagIds.Count == 0)
                {
                    throw new DomainException("invalid", "未选择标签");
                }
                foreach (var id in request.Ids) await _items.AddTags(id, request.TagIds).ConfigureAwait(false);
                break;
            default:
                throw new DomainException("invalid", $"未知批量操作: {request.Action}");
        }

        return new { ok = true, count = request.Ids.Count };
    }

    /// <summary>列出已到提醒时间且尚未标记提醒的未完成、未归档待办。</summary>
    public Task<List<ItemDto>> ListDueReminders() => _items.ListDueReminders();

    /// <summary>标记事项已发出提醒，避免重复通知。</summary>
    public Task MarkReminded(string id) => _items.MarkReminded(id);

    /// <summary>将未完成、未归档待办的提醒延后到指定未来时间。</summary>
    public async Task<ItemDto> SnoozeReminder(SnoozeReminderRequest request)
    {
        var item = await Require(request.Id).ConfigureAwait(false);
        if (item.Kind != ItemKind.Todo || item.DoneAt is not null || item.ArchivedAt is not null)
        {
            throw new DomainException("invalid_state", "只有未完成且未归档的待办可以延后提醒");
        }
        if (!DateTimeOffset.TryParse(request.Until, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out var until)
            || until <= DateTimeOffset.UtcNow)
        {
            throw new DomainException("invalid", "提醒时间必须晚于当前时间");
        }

        await _items.SnoozeReminder(item.Id, until.ToUniversalTime().ToString("o")).ConfigureAwait(false);
        return await Require(item.Id).ConfigureAwait(false);
    }

    /// <summary>读取指定本地自然周的计划事项。</summary>
    public async Task<List<ItemDto>> ListWeekPlan(WeekPlanRequest request)
    {
        var weekStart = ValidateWeekStart(request.WeekStart);
        return await _items.ListWeekPlan(weekStart).ConfigureAwait(false);
    }

    /// <summary>设置或清除未归档待办的周计划归属。</summary>
    public async Task<ItemDto> SetWeekPlan(SetWeekPlanRequest request)
    {
        var item = await Require(request.Id).ConfigureAwait(false);
        if (request.WeekStart is not null)
        {
            if (item.Kind != ItemKind.Todo || item.DoneAt is not null || item.ArchivedAt is not null)
            {
                throw new DomainException("invalid_state", "只有未完成且未归档的待办可以加入周计划");
            }
            request.WeekStart = ValidateWeekStart(request.WeekStart);
        }

        await _items.SetWeekPlan(item.Id, request.WeekStart).ConfigureAwait(false);
        return await Require(item.Id).ConfigureAwait(false);
    }

    /// <summary>按 id 取事项，不存在则抛 not_found。</summary>
    private async Task<ItemDto> Require(string id) =>
        (await _items.FindById(id).ConfigureAwait(false)) ?? throw new DomainException("not_found", "事项不存在");

    private static string ValidateWeekStart(string value)
    {
        if (!DateOnly.TryParseExact(value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date)
            || date.DayOfWeek != DayOfWeek.Monday)
        {
            throw new DomainException("invalid", "周计划日期必须是周一（YYYY-MM-DD）");
        }
        return date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    }

    private static string NormalizeRecurrence(string? value)
    {
        var v = (value ?? "none").Trim().ToLowerInvariant();
        return v is "daily" or "weekly" or "monthly" ? v : "none";
    }

    private static int ValidateProgress(int value)
    {
        if (value is 0 or 25 or 50 or 75 or 100)
        {
            return value;
        }
        throw new DomainException("invalid", "进度仅支持 0%、25%、50%、75%、100%");
    }

    /// <summary>规整自定义创建时间：空白返回 null（由调用方回退当前时间）；非法格式或晚于当前时间则拒绝。</summary>
    private static string? NormalizeCreatedAt(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return null;
        }
        if (!DateTimeOffset.TryParse(raw, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var dto))
        {
            throw new DomainException("invalid_created_at", "创建时间格式无效");
        }
        if (dto.UtcDateTime > DateTime.UtcNow.AddMinutes(1))
        {
            throw new DomainException("invalid_created_at", "创建时间不能晚于当前时间");
        }
        return dto.UtcDateTime.ToString("o");
    }

    /// <summary>完成重复待办后生成下一次未完成副本。</summary>
    private async Task SpawnNextOccurrence(ItemDto source)
    {
        var baseDue = source.DueAt is not null && DateTime.TryParse(source.DueAt, out var d)
            ? d.ToUniversalTime()
            : DateTime.UtcNow;
        var nextDue = source.Recurrence switch
        {
            "daily" => baseDue.AddDays(1),
            "weekly" => baseDue.AddDays(7),
            "monthly" => baseDue.AddMonths(1),
            _ => (DateTime?)null
        };
        if (nextDue is null) return;

        string? nextRemind = null;
        if (source.RemindAt is not null
            && source.DueAt is not null
            && DateTime.TryParse(source.RemindAt, out var remindAt)
            && DateTime.TryParse(source.DueAt, out var dueAt))
        {
            var lead = dueAt - remindAt;
            nextRemind = (nextDue.Value - lead).ToString("o");
        }

        var now = DateTime.UtcNow.ToString("o");
        var next = new ItemDto
        {
            Id = $"item_{Guid.NewGuid():N}",
            Content = source.Content,
            Kind = ItemKind.Todo,
            Quadrant = source.Quadrant,
            DueAt = nextDue.Value.ToString("o"),
            RemindAt = nextRemind,
            Recurrence = source.Recurrence,
            Progress = 0,
            SortOrder = source.SortOrder,
            CreatedAt = now,
            UpdatedAt = now
        };
        next.TagIds.AddRange(source.TagIds);
        next.CategoryIds.AddRange(source.CategoryIds);
        await _items.Insert(next).ConfigureAwait(false);
    }
}
