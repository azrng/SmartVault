using System.ComponentModel;
using Azrng.Core.Extension;
using SmartVault.Sidecar.Models;

namespace SmartVault.Sidecar.Services;

/// <summary>
/// 智匣 Agent 的 function tools：把 Item/Tag/Category 能力以「对自然语言友好（按名称/关键词，非 id）」方式暴露给大模型（全异步）。
/// 写工具是否执行由 MAF 原生审批（ApprovalRequiredAIFunction）决定，工具自身只负责执行；返回简短结构化文本供模型解读。
/// </summary>
public sealed class AgentTools
{
    private readonly ItemService _items;
    private readonly TagService _tags;
    private readonly CategoryService _categories;

    public AgentTools(ItemService items, TagService tags, CategoryService categories)
    {
        _items = items;
        _tags = tags;
        _categories = categories;
    }

    [Description("获取当前时间")]
    public string GetCurrentTime() => DateTime.Now.ToStandardString();

    [Description("创建一条记录或待办。tagNames/categoryNames 按名称匹配，不存在则自动创建。")]
    public async Task<string> CreateItem(
        [Description("内容文本")] string content,
        [Description("类型：note（记录）或 todo（待办），默认 note")] string kind = "note",
        [Description("象限（仅 todo）：q1 重要紧急 / q2 重要不紧急 / q3 紧急不重要 / q4 不重要不紧急；可空")] string? quadrant = null,
        [Description("截止时间，如 2026-08-01 18:30；可空")] string? dueAt = null,
        [Description("标签名称列表；可空")] List<string>? tagNames = null,
        [Description("分类名称列表；可空")] List<string>? categoryNames = null)
    {
        try
        {
            var req = new CreateItemRequest
            {
                Content = content,
                Kind = ParseKind(kind),
                Quadrant = ParseQuadrant(quadrant),
                DueAt = NormalizeDate(dueAt)
            };
            req.TagIds.AddRange(await ResolveTags(tagNames).ConfigureAwait(false));
            req.CategoryIds.AddRange(await ResolveCategories(categoryNames).ConfigureAwait(false));
            var item = await _items.Create(req).ConfigureAwait(false);
            return SummarizeCreated(item);
        }
        catch (Exception ex)
        {
            return Fail(ex);
        }
    }

    [Description("按关键字/类型/状态/象限搜索现有事项，返回最多若干条（含 id、内容、状态）。修改或完成事项前先用它拿到 id。")]
    public async Task<string> SearchItems(
        [Description("关键字（匹配内容）；可空")] string? keyword = null,
        [Description("类型 note/todo；可空")] string? kind = null,
        [Description("状态 open（未完成）/ done（已完成）；可空")] string? done = null,
        [Description("象限 q1-q4；可空")] string? quadrant = null,
        [Description("返回条数上限，默认 10")] int limit = 10)
    {
        try
        {
            var q = new ItemListQuery
            {
                Keyword = keyword ?? string.Empty,
                Kind = MapKindFilter(kind),
                Quadrant = MapQuadrantFilter(quadrant),
                Done = MapDoneFilter(done),
                ArchiveScope = "active",
                SortBy = "created",
                Limit = Math.Clamp(limit, 1, 20),
                Offset = 0
            };
            var result = await _items.List(q).ConfigureAwait(false);
            if (result.Items.Count == 0)
            {
                return "没有匹配的事项。";
            }
            var tagNameById = (await _tags.List().ConfigureAwait(false)).ToDictionary(t => t.Id, t => t.Name);
            var lines = result.Items.Select(i => SummarizeSearch(i, tagNameById));
            return string.Join('\n', lines);
        }
        catch (Exception ex)
        {
            return Fail(ex);
        }
    }

    [Description("把指定事项标记为完成。需先用 search_items 拿到 id。")]
    public async Task<string> CompleteItem([Description("事项 id")] string id)
    {
        try
        {
            var item = await _items.SetDone(id, new SetDoneRequest { Id = id, Done = true }).ConfigureAwait(false);
            return $"已标记完成：「{item.Content}」。";
        }
        catch (Exception ex)
        {
            return Fail(ex);
        }
    }

    [Description("更新事项：改内容、截止日、象限，或追加标签/分类（按名称，不存在则创建）。只传需要改的字段。")]
    public async Task<string> UpdateItem(
        [Description("事项 id")] string id,
        [Description("新内容；可空")] string? content = null,
        [Description("截止时间，如 2026-08-01 18:30；可空")] string? dueAt = null,
        [Description("象限 q1-q4；可空")] string? quadrant = null,
        [Description("要追加的标签名称列表；可空")] List<string>? addTagNames = null,
        [Description("要追加的分类名称列表；可空")] List<string>? addCategoryNames = null)
    {
        try
        {
            var existing = await _items.Get(id).ConfigureAwait(false);
            var patch = new UpdateItemRequest { Id = id };
            if (!string.IsNullOrWhiteSpace(content))
            {
                patch.Content = content;
            }
            patch.DueAt = NormalizeDate(dueAt);

            // 标签/分类为「现有 + 新增」合并（Update 是整列替换）
            var tagIds = existing.TagIds.ToList();
            tagIds.AddRange(await ResolveTags(addTagNames).ConfigureAwait(false));
            patch.TagIds = tagIds;
            var catIds = existing.CategoryIds.ToList();
            catIds.AddRange(await ResolveCategories(addCategoryNames).ConfigureAwait(false));
            patch.CategoryIds = catIds;

            var updated = await _items.Update(id, patch).ConfigureAwait(false);
            if (!string.IsNullOrWhiteSpace(quadrant) && ParseQuadrant(quadrant) is { } q)
            {
                updated = await _items.MoveQuadrant(id, new MoveQuadrantRequest { Id = id, Quadrant = q }).ConfigureAwait(false);
            }
            return $"已更新：「{updated.Content}」。";
        }
        catch (Exception ex)
        {
            return Fail(ex);
        }
    }

    [Description("在记录(note)与待办(todo)之间转换；转 todo 时可指定象限。")]
    public async Task<string> ConvertItem(
        [Description("事项 id")] string id,
        [Description("目标类型 note/todo")] string targetKind,
        [Description("目标象限 q1-q4（转 todo 时可指定）；可空")] string? quadrant = null)
    {
        try
        {
            var item = await _items.Convert(id, new ConvertItemRequest { Id = id, TargetKind = ParseKind(targetKind), Quadrant = ParseQuadrant(quadrant) }).ConfigureAwait(false);
            return $"已转为{LabelKind(item.Kind)}：「{item.Content}」。";
        }
        catch (Exception ex)
        {
            return Fail(ex);
        }
    }

    [Description("归档（软删除，可在归档区恢复）指定事项。")]
    public async Task<string> ArchiveItem([Description("事项 id")] string id)
    {
        try
        {
            var item = await _items.SetArchived(id, new SetArchivedRequest { Id = id, Archived = true }).ConfigureAwait(false);
            return $"已归档：「{item.Content}」。";
        }
        catch (Exception ex)
        {
            return Fail(ex);
        }
    }

    [Description("列出所有标签名称。")]
    public async Task<string> ListTags()
    {
        try
        {
            var tags = await _tags.List().ConfigureAwait(false);
            return tags.Count == 0 ? "还没有标签。" : string.Join('、', tags.Select(t => t.Name));
        }
        catch (Exception ex)
        {
            return Fail(ex);
        }
    }

    [Description("列出所有分类/事件名称。")]
    public async Task<string> ListCategories()
    {
        try
        {
            var cats = await _categories.List().ConfigureAwait(false);
            return cats.Count == 0 ? "还没有分类。" : string.Join('、', cats.Select(c => c.Name));
        }
        catch (Exception ex)
        {
            return Fail(ex);
        }
    }

    // ---- 解析 / 名称解析辅助 ----

    private static ItemKind ParseKind(string? s) =>
        Enum.TryParse<ItemKind>(s, ignoreCase: true, out var k) ? k : ItemKind.Note;

    private static Quadrant? ParseQuadrant(string? s) =>
        !string.IsNullOrWhiteSpace(s) && Enum.TryParse<Quadrant>(s, ignoreCase: true, out var q) ? q : null;

    private static string MapKindFilter(string? s) =>
        !string.IsNullOrWhiteSpace(s) && Enum.TryParse<ItemKind>(s, ignoreCase: true, out _) ? s!.ToLowerInvariant() : "all";

    private static string MapQuadrantFilter(string? s) =>
        !string.IsNullOrWhiteSpace(s) && Enum.TryParse<Quadrant>(s, ignoreCase: true, out _) ? s!.ToLowerInvariant() : "all";

    private static string MapDoneFilter(string? s) =>
        !string.IsNullOrWhiteSpace(s)
        && (s!.Equals("open", StringComparison.OrdinalIgnoreCase) || s.Equals("done", StringComparison.OrdinalIgnoreCase))
            ? s.ToLowerInvariant()
            : "all";

    private static string? NormalizeDate(string? s)
    {
        if (string.IsNullOrWhiteSpace(s))
        {
            return null;
        }
        return DateTimeOffset.TryParse(s, out var d) ? d.ToString("o") : null;
    }

    private async Task<List<string>> ResolveTags(List<string>? names)
    {
        var ids = new List<string>();
        if (names is null || names.Count == 0)
        {
            return ids;
        }
        var existing = await _tags.List().ConfigureAwait(false);
        foreach (var name in names.Where(n => !string.IsNullOrWhiteSpace(n)).Distinct(StringComparer.OrdinalIgnoreCase))
        {
            var id = existing.FirstOrDefault(t => string.Equals(t.Name, name, StringComparison.OrdinalIgnoreCase))?.Id
                ?? (await _tags.Create(new CreateTagRequest { Name = name.Trim(), Color = "#64748b" }).ConfigureAwait(false)).Id;
            ids.Add(id);
        }
        return ids;
    }

    private async Task<List<string>> ResolveCategories(List<string>? names)
    {
        var ids = new List<string>();
        if (names is null || names.Count == 0)
        {
            return ids;
        }
        var existing = await _categories.List().ConfigureAwait(false);
        foreach (var name in names.Where(n => !string.IsNullOrWhiteSpace(n)).Distinct(StringComparer.OrdinalIgnoreCase))
        {
            var id = existing.FirstOrDefault(c => string.Equals(c.Name, name, StringComparison.OrdinalIgnoreCase))?.Id
                ?? (await _categories.Create(new CreateCategoryRequest { Name = name.Trim(), Color = "#2563eb" }).ConfigureAwait(false)).Id;
            ids.Add(id);
        }
        return ids;
    }

    private static string LabelKind(ItemKind k) => k == ItemKind.Todo ? "待办" : "记录";

    private static string SummarizeCreated(ItemDto item)
    {
        var parts = new List<string> { $"已创建{LabelKind(item.Kind)}「{item.Content}」" };
        if (item.Kind == ItemKind.Todo && item.Quadrant is not null)
        {
            parts.Add($"象限 {item.Quadrant}".ToLowerInvariant());
        }
        if (!string.IsNullOrWhiteSpace(item.DueAt))
        {
            parts.Add($"截止 {item.DueAt}");
        }
        parts.Add($"id={item.Id}");
        return string.Join("，", parts);
    }

    private static string SummarizeSearch(ItemDto item, Dictionary<string, string> tagNameById)
    {
        var status = item.DoneAt is not null ? "已完成" : (item.Kind == ItemKind.Todo ? "待办" : "记录");
        var tags = item.TagIds
            .Select(id => tagNameById.TryGetValue(id, out var n) ? n : null)
            .Where(n => n is not null)
            .Cast<string>();
        var tagText = tags.Any() ? "，标签：" + string.Join('/', tags) : "";
        var quad = item.Kind == ItemKind.Todo && item.Quadrant is not null ? $"，象限 {item.Quadrant}".ToLowerInvariant() : "";
        var due = !string.IsNullOrWhiteSpace(item.DueAt) ? $"，截止 {item.DueAt}" : "";
        return $"- [{status}]「{item.Content}」{quad}{due}{tagText}（id={item.Id}）";
    }

    private static string Fail(Exception ex) => $"失败：{ex.Message}";
}
