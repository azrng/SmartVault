using SmartVault.Sidecar.Models;
using SmartVault.Sidecar.Repositories;

namespace SmartVault.Sidecar.Services;

/// <summary>统计汇总：总量、象限分布、近 7 天活跃、热门标签 / 分类等（全异步）。</summary>
public sealed class StatsService
{
    private readonly IItemRepository _items;
    private readonly ITagRepository _tags;
    private readonly ICategoryRepository _categories;

    public StatsService(IItemRepository items, ITagRepository tags, ICategoryRepository categories)
    {
        _items = items;
        _tags = tags;
        _categories = categories;
    }

    /// <summary>汇总统计：总量、象限、近 7 天、热门标签/分类等。</summary>
    public async Task<StatsSummaryDto> GetStats()
    {
        var now = DateTime.UtcNow;
        var todayStart = new DateTime(now.Year, now.Month, now.Day, 0, 0, 0, DateTimeKind.Utc);
        var todayEnd = todayStart.AddDays(1);
        var weekAgo = todayStart.AddDays(-7);

        var active = (await _items.List(new ItemListQuery { Archived = false, Kind = "all", Done = "all" }).ConfigureAwait(false)).Items;
        var archived = (await _items.List(new ItemListQuery { Archived = true, Kind = "all", Done = "all" }).ConfigureAwait(false)).Items;
        var all = active.Concat(archived).ToList();

        var notes = active.Count(i => i.Kind == ItemKind.Note);
        var todos = active.Where(i => i.Kind == ItemKind.Todo).ToList();
        var openTodos = todos.Where(i => i.DoneAt is null).ToList();
        var doneTodos = todos.Where(i => i.DoneAt is not null).ToList();

        bool TryParse(string? iso, out DateTime dt)
        {
            dt = default;
            return !string.IsNullOrEmpty(iso) && DateTime.TryParse(iso, null,
                System.Globalization.DateTimeStyles.RoundtripKind, out dt);
        }

        var overdue = openTodos.Count(i =>
            TryParse(i.DueAt, out var d) && d < now);
        var dueToday = openTodos.Count(i =>
            TryParse(i.DueAt, out var d) && d >= now && d < todayEnd);
        var completedLast7 = doneTodos.Count(i =>
            TryParse(i.DoneAt, out var d) && d >= weekAgo);
        var completedToday = doneTodos.Count(i =>
            TryParse(i.DoneAt, out var d) && d >= todayStart && d < todayEnd);
        var createdLast7 = active.Count(i =>
            TryParse(i.CreatedAt, out var d) && d >= weekAgo);

        var byQ = new Dictionary<string, int>
        {
            ["q1"] = 0, ["q2"] = 0, ["q3"] = 0, ["q4"] = 0
        };
        foreach (var t in openTodos)
        {
            if (t.Quadrant is null) continue;
            var key = t.Quadrant.Value.ToString().ToLowerInvariant();
            if (byQ.ContainsKey(key)) byQ[key]++;
        }

        var tagMap = (await _tags.List().ConfigureAwait(false)).ToDictionary(t => t.Id);
        var tagCounts = new Dictionary<string, int>();
        foreach (var item in active)
        {
            foreach (var tid in item.TagIds)
            {
                tagCounts[tid] = tagCounts.GetValueOrDefault(tid) + 1;
            }
        }

        var topTags = tagCounts
            .OrderByDescending(kv => kv.Value)
            .Take(8)
            .Select(kv =>
            {
                tagMap.TryGetValue(kv.Key, out var tag);
                return new TagStatDto
                {
                    Id = kv.Key,
                    Name = tag?.Name ?? kv.Key,
                    Color = tag?.Color ?? "#64748b",
                    Count = kv.Value
                };
            })
            .ToList();

        var catMap = (await _categories.List().ConfigureAwait(false)).ToDictionary(c => c.Id);
        var catCounts = new Dictionary<string, int>();
        foreach (var item in active)
        {
            foreach (var cid in item.CategoryIds)
            {
                catCounts[cid] = catCounts.GetValueOrDefault(cid) + 1;
            }
        }

        var topCats = catCounts
            .OrderByDescending(kv => kv.Value)
            .Take(8)
            .Select(kv =>
            {
                catMap.TryGetValue(kv.Key, out var cat);
                return new CategoryStatDto
                {
                    Id = kv.Key,
                    Name = cat?.Name ?? kv.Key,
                    Icon = cat?.Icon ?? "📂",
                    Color = cat?.Color ?? "#2563eb",
                    Count = kv.Value
                };
            })
            .ToList();

        return new StatsSummaryDto
        {
            TotalItems = active.Count,
            NoteCount = notes,
            TodoCount = todos.Count,
            OpenTodoCount = openTodos.Count,
            DoneTodoCount = doneTodos.Count,
            ArchivedCount = archived.Count,
            OverdueCount = overdue,
            DueTodayCount = dueToday,
            CompletedTodayCount = completedToday,
            CompletedLast7Days = completedLast7,
            CreatedLast7Days = createdLast7,
            ByQuadrant = byQ,
            TopTags = topTags,
            TopCategories = topCats
        };
    }
}
