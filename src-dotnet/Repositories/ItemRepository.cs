using System.Data;
using Azrng.Dapper.Repository;
using Dapper;
using SmartVault.Sidecar.Models;

namespace SmartVault.Sidecar.Repositories;

/// <summary>事项表数据访问：查询、写入与关联标签/分类（基于 Common.Dapper，全异步）。</summary>
public sealed class ItemRepository : IItemRepository
{
    private readonly IDapperRepository _db;

    private const string ItemCols = """
        id AS Id, content AS Content, kind AS Kind, quadrant AS Quadrant,
        due_at AS DueAt, done_at AS DoneAt, created_at AS CreatedAt, updated_at AS UpdatedAt,
        archived_at AS ArchivedAt, remind_at AS RemindAt, reminded_at AS RemindedAt,
        pinned_at AS PinnedAt, sort_order AS SortOrder, recurrence AS Recurrence,
        planned_for_week AS PlannedForWeek, progress AS Progress,
        progress_before_completion AS ProgressBeforeCompletion
        """;

    public ItemRepository(IDapperRepository db)
    {
        _db = db;
    }

    /// <summary>
    /// 按条件列出事项，支持分页与多种排序。
    /// Limit&gt;0 时分页（单页最大 200）；Limit=0 表示不限制（导出等场景）。
    /// </summary>
    public async Task<ItemListResultDto> List(ItemListQuery query)
    {
        var where = new List<string> { "1=1" };
        var p = new DynamicParameters();
        ApplyFilters(query, (clause, name, value) =>
        {
            where.Add(clause);
            if (name != null)
            {
                p.Add(name, value);
            }
        });

        var whereSql = string.Join(" AND ", where);
        var orderSql = BuildOrderBy(query.SortBy);

        var total = await _db.ExecuteScalarAsync<int>($"SELECT COUNT(*) FROM items WHERE {whereSql}", p).ConfigureAwait(false);

        var limit = query.Limit <= 0 ? 0 : Math.Min(query.Limit, 200);
        var offset = Math.Max(0, query.Offset);

        var dataSql = $"SELECT {ItemCols} FROM items WHERE {whereSql} {orderSql}";
        if (limit > 0)
        {
            dataSql += " LIMIT @Limit OFFSET @Offset";
            p.Add("Limit", limit);
            p.Add("Offset", offset);
        }

        var rows = await _db.QueryAsync<ItemDto>(dataSql, p).ConfigureAwait(false) ?? new List<ItemDto>();
        foreach (var item in rows)
        {
            await AttachLinks(item).ConfigureAwait(false);
        }

        return new ItemListResultDto
        {
            Items = rows,
            Total = total,
            Limit = limit,
            Offset = offset,
            HasMore = limit > 0 && offset + rows.Count < total
        };
    }

    /// <summary>按活动发生时间列出活动，并关联事项当前状态。</summary>
    public async Task<ActivityListResultDto> ListActivity(ActivityListQuery query)
    {
        var where = new List<string> { "1=1" };
        var p = new DynamicParameters();
        var scope = (query.ArchiveScope ?? "all").Trim().ToLowerInvariant();
        if (scope == "active")
        {
            where.Add("i.archived_at IS NULL");
        }
        else if (scope == "archived")
        {
            where.Add("i.archived_at IS NOT NULL");
        }

        var eventType = NormalizeEventType(query.EventType);
        if (eventType != null)
        {
            where.Add("e.event_type = @eventType");
            p.Add("eventType", eventType);
        }

        if (!string.IsNullOrWhiteSpace(query.From))
        {
            where.Add("e.occurred_at >= @from");
            p.Add("from", NormalizeBound(query.From, endOfDay: false));
        }
        if (!string.IsNullOrWhiteSpace(query.To))
        {
            where.Add("e.occurred_at <= @to");
            p.Add("to", NormalizeBound(query.To, endOfDay: true));
        }

        var whereSql = string.Join(" AND ", where);
        var total = await _db.ExecuteScalarAsync<int>(
            $"SELECT COUNT(*) FROM item_events e INNER JOIN items i ON i.id = e.item_id WHERE {whereSql}",
            p).ConfigureAwait(false);

        var limit = query.Limit <= 0 ? 0 : Math.Min(query.Limit, 200);
        var offset = Math.Max(0, query.Offset);
        var dataSql = $"""
            SELECT e.id AS ActivityId,
                   e.item_id AS ActivityItemId,
                   e.event_type AS ActivityEventType,
                   e.occurred_at AS ActivityOccurredAt,
                   e.content_snapshot AS ActivityContentSnapshot,
                   e.from_progress AS ActivityFromProgress,
                   e.to_progress AS ActivityToProgress,
                   i.id AS ItemId, i.content AS Content, i.kind AS Kind, i.quadrant AS Quadrant,
                   i.due_at AS DueAt, i.done_at AS DoneAt, i.created_at AS CreatedAt, i.updated_at AS UpdatedAt,
                   i.archived_at AS ArchivedAt, i.remind_at AS RemindAt, i.reminded_at AS RemindedAt,
                   i.pinned_at AS PinnedAt, i.sort_order AS SortOrder, i.recurrence AS Recurrence,
                   i.planned_for_week AS PlannedForWeek, i.progress AS Progress,
                   i.progress_before_completion AS ProgressBeforeCompletion
            FROM item_events e
            INNER JOIN items i ON i.id = e.item_id
            WHERE {whereSql}
            ORDER BY e.occurred_at DESC, e.id DESC
            """;
        if (limit > 0)
        {
            dataSql += " LIMIT @Limit OFFSET @Offset";
            p.Add("Limit", limit);
            p.Add("Offset", offset);
        }

        var rows = await _db.QueryAsync<ActivityRow>(dataSql, p).ConfigureAwait(false) ?? new List<ActivityRow>();
        var activities = new List<ActivityEntryDto>(rows.Count);
        foreach (var row in rows)
        {
            var item = row.ToItem();
            await AttachLinks(item).ConfigureAwait(false);
            activities.Add(new ActivityEntryDto
            {
                Id = row.ActivityId,
                ItemId = row.ActivityItemId,
                EventType = ParseEventType(row.ActivityEventType),
                OccurredAt = row.ActivityOccurredAt,
                ContentSnapshot = row.ActivityContentSnapshot,
                FromProgress = row.ActivityFromProgress,
                ToProgress = row.ActivityToProgress,
                Item = item
            });
        }

        return new ActivityListResultDto
        {
            Activities = activities,
            Total = total,
            Limit = limit,
            Offset = offset,
            HasMore = limit > 0 && offset + activities.Count < total
        };
    }

    /// <summary>仅取 items 列表（兼容内部调用）。</summary>
    public async Task<List<ItemDto>> ListAll(ItemListQuery query)
    {
        query.Limit = 0;
        query.Offset = 0;
        return (await List(query).ConfigureAwait(false)).Items;
    }

    private static void ApplyFilters(ItemListQuery query, Action<string, string?, object?> add)
    {
        var scope = (query.ArchiveScope ?? string.Empty).Trim().ToLowerInvariant();
        if (scope is "all")
        {
            // 不限制归档
        }
        else if (scope is "archived" || (string.IsNullOrEmpty(scope) && query.Archived))
        {
            add("archived_at IS NOT NULL", null, null);
        }
        else
        {
            add("archived_at IS NULL", null, null);
        }

        if (query.Kind is "note" or "todo")
        {
            add("kind = @kind", "kind", query.Kind);
        }

        if (query.Quadrant is "q1" or "q2" or "q3" or "q4")
        {
            add("quadrant = @q", "q", query.Quadrant);
        }

        if (!string.IsNullOrEmpty(query.CategoryId) && query.CategoryId != "all")
        {
            add(
                "EXISTS (SELECT 1 FROM item_categories ic WHERE ic.item_id = items.id AND ic.category_id = @cat)",
                "cat",
                query.CategoryId);
        }

        if (!string.IsNullOrEmpty(query.TagId) && query.TagId != "all")
        {
            add(
                "EXISTS (SELECT 1 FROM item_tags it WHERE it.item_id = items.id AND it.tag_id = @tag)",
                "tag",
                query.TagId);
        }

        var keyword = query.Keyword?.Trim() ?? string.Empty;
        if (keyword.Length > 0)
        {
            add("content LIKE @kw", "kw", $"%{keyword}%");
        }

        if (query.Done == "open")
        {
            add("done_at IS NULL", null, null);
        }
        else if (query.Done == "done")
        {
            add("done_at IS NOT NULL", null, null);
        }

        var sort = (query.SortBy ?? "default").Trim().ToLowerInvariant();
        if (sort == "due")
        {
            add("due_at IS NOT NULL", null, null);
        }
        else if (sort == "done")
        {
            add("done_at IS NOT NULL", null, null);
        }

        if (!string.IsNullOrWhiteSpace(query.DueFrom))
        {
            add("due_at IS NOT NULL AND due_at >= @dueFrom", "dueFrom", NormalizeBound(query.DueFrom, endOfDay: false));
        }
        if (!string.IsNullOrWhiteSpace(query.DueTo))
        {
            add("due_at IS NOT NULL AND due_at <= @dueTo", "dueTo", NormalizeBound(query.DueTo, endOfDay: true));
        }

        if (!string.IsNullOrWhiteSpace(query.CreatedFrom))
        {
            add("created_at >= @createdFrom", "createdFrom", NormalizeBound(query.CreatedFrom, endOfDay: false));
        }
        if (!string.IsNullOrWhiteSpace(query.CreatedTo))
        {
            add("created_at <= @createdTo", "createdTo", NormalizeBound(query.CreatedTo, endOfDay: true));
        }

        if (!string.IsNullOrWhiteSpace(query.DoneFrom))
        {
            add("done_at IS NOT NULL AND done_at >= @doneFrom", "doneFrom", NormalizeBound(query.DoneFrom, endOfDay: false));
        }
        if (!string.IsNullOrWhiteSpace(query.DoneTo))
        {
            add("done_at IS NOT NULL AND done_at <= @doneTo", "doneTo", NormalizeBound(query.DoneTo, endOfDay: true));
        }
    }

    private static string BuildOrderBy(string? sortBy) =>
        (sortBy ?? "default").Trim().ToLowerInvariant() switch
        {
            "created" => "ORDER BY created_at DESC",
            "due" => "ORDER BY due_at DESC",
            "done" => "ORDER BY done_at DESC",
            _ => "ORDER BY CASE WHEN pinned_at IS NULL THEN 1 ELSE 0 END, pinned_at DESC, sort_order ASC, created_at DESC"
        };

    private static string NormalizeBound(string raw, bool endOfDay)
    {
        if (DateTime.TryParse(raw, out var dt))
        {
            if (raw.Length <= 10)
            {
                dt = endOfDay
                    ? new DateTime(dt.Year, dt.Month, dt.Day, 23, 59, 59, DateTimeKind.Local)
                    : new DateTime(dt.Year, dt.Month, dt.Day, 0, 0, 0, DateTimeKind.Local);
            }
            return dt.ToUniversalTime().ToString("o");
        }
        return raw;
    }

    /// <summary>按主键查找事项；不存在返回 null。</summary>
    public async Task<ItemDto?> FindById(string id)
    {
        var item = await _db.QueryFirstOrDefaultAsync<ItemDto>(
            $"SELECT {ItemCols} FROM items WHERE id = @Id LIMIT 1",
            new { Id = id }).ConfigureAwait(false);
        if (item != null)
        {
            await AttachLinks(item).ConfigureAwait(false);
        }
        return item;
    }

    /// <summary>插入事项及其标签/分类关联（事务）。</summary>
    public async Task Insert(ItemDto item)
    {
        await _db.ExecuteInTransactionAsync(async tx =>
        {
            await InsertRow(item, tx).ConfigureAwait(false);
            await ReplaceLinks(item.Id, item.TagIds, item.CategoryIds, tx).ConfigureAwait(false);
            await InsertActivity(new ActivityEventDto
            {
                Id = NewActivityId(),
                ItemId = item.Id,
                EventType = ActivityEventType.Created,
                OccurredAt = item.UpdatedAt,
                ContentSnapshot = item.Content,
                ToProgress = item.Kind == ItemKind.Todo ? item.Progress : null
            }, tx).ConfigureAwait(false);
        }).ConfigureAwait(false);
    }

    /// <summary>全量替换事项（导入用）：清空事项及关联表后按备份逐条写入（事务由调用方持有）。</summary>
    /// <param name="items">备份中的事项集合。</param>
    /// <param name="tx">由 Service 持有的事务，保证与标签/分类同原子提交。</param>
    public async Task ReplaceAll(IEnumerable<ItemDto> items, IDbTransaction tx)
    {
        await _db.ExecuteAsync("DELETE FROM item_events", null, tx).ConfigureAwait(false);
        await _db.ExecuteAsync("DELETE FROM item_tags", null, tx).ConfigureAwait(false);
        await _db.ExecuteAsync("DELETE FROM item_categories", null, tx).ConfigureAwait(false);
        await _db.ExecuteAsync("DELETE FROM items", null, tx).ConfigureAwait(false);
        foreach (var item in items)
        {
            if (string.IsNullOrWhiteSpace(item.Id) || string.IsNullOrWhiteSpace(item.Content))
            {
                continue;
            }
            await InsertFull(item, tx).ConfigureAwait(false);
        }
    }

    /// <summary>全量导入事项活动；不存在对应事项的活动会被忽略。</summary>
    public async Task ReplaceAllActivity(IEnumerable<ActivityEventDto> activities, IDbTransaction tx)
    {
        foreach (var activity in activities)
        {
            if (string.IsNullOrWhiteSpace(activity.Id)
                || string.IsNullOrWhiteSpace(activity.ItemId)
                || string.IsNullOrWhiteSpace(activity.OccurredAt))
            {
                continue;
            }

            await InsertActivity(activity, tx, requireItem: true).ConfigureAwait(false);
        }

        // 旧版备份没有 activities.json 时，为恢复后的事项补充可确认的创建基线，
        // 让导入完成后时间轴不会因为历史格式缺少活动文件而完全为空。
        await _db.ExecuteAsync("""
            INSERT OR IGNORE INTO item_events
                (id, item_id, event_type, occurred_at, content_snapshot, from_progress, to_progress)
            SELECT i.id || '_created', i.id, 'created', i.created_at, i.content, NULL,
                   CASE WHEN i.kind = 'todo' THEN 0 ELSE NULL END
            FROM items i
            WHERE NOT EXISTS (
                SELECT 1 FROM item_events e
                WHERE e.item_id = i.id AND e.event_type = 'created'
            )
            """, null, tx).ConfigureAwait(false);
    }

    /// <summary>更新字段与可选关联；改提醒时清空 reminded_at 以便重新触发。</summary>
    public async Task Update(
        string id,
        string? content,
        string? dueAt,
        string? remindAt,
        List<string>? tagIds,
        List<string>? categoryIds,
        string? recurrence = null,
        string? createdAt = null)
    {
        await _db.ExecuteInTransactionAsync(async tx =>
        {
            var sets = new List<string> { "due_at = @Due", "remind_at = @Remind", "reminded_at = NULL", "updated_at = @Updated" };
            var p = new DynamicParameters();
            // 显式 DbType.String：值为 DBNull 时 Dapper 无法从 DBNull 推断类型，会抛 NotSupportedException
            p.Add("Due", (object?)dueAt ?? DBNull.Value, DbType.String);
            p.Add("Remind", (object?)remindAt ?? DBNull.Value, DbType.String);
            p.Add("Updated", DateTime.UtcNow.ToString("o"));
            if (content != null)
            {
                sets.Add("content = @Content");
                p.Add("Content", content);
            }
            if (recurrence != null)
            {
                sets.Add("recurrence = @Recurrence");
                p.Add("Recurrence", recurrence);
            }
            if (createdAt != null)
            {
                sets.Add("created_at = @CreatedAt");
                p.Add("CreatedAt", createdAt);
            }
            p.Add("Id", id);
            await _db.ExecuteAsync($"UPDATE items SET {string.Join(", ", sets)} WHERE id = @Id", p, tx).ConfigureAwait(false);

            if (tagIds != null || categoryIds != null)
            {
                await ReplaceLinks(id, tagIds, categoryIds, tx).ConfigureAwait(false);
            }
        }).ConfigureAwait(false);
    }

    /// <summary>设置或取消置顶。</summary>
    public async Task SetPinned(string id, bool pinned)
    {
        await _db.ExecuteAsync(
            "UPDATE items SET pinned_at = @P, updated_at = @U WHERE id = @Id",
            new
            {
                P = pinned ? DateTime.UtcNow.ToString("o") : (object?)DBNull.Value,
                U = DateTime.UtcNow.ToString("o"),
                Id = id
            }).ConfigureAwait(false);
    }

    /// <summary>为事项追加标签（批量打标）。</summary>
    public async Task AddTags(string id, List<string> tagIds)
    {
        await _db.ExecuteInTransactionAsync(async tx =>
        {
            foreach (var tagId in tagIds)
            {
                await _db.ExecuteAsync(
                    "INSERT OR IGNORE INTO item_tags (item_id, tag_id) VALUES (@Item, @Tag)",
                    new { Item = id, Tag = tagId },
                    tx).ConfigureAwait(false);
            }
            await _db.ExecuteAsync(
                "UPDATE items SET updated_at = @U WHERE id = @Id",
                new { U = DateTime.UtcNow.ToString("o"), Id = id },
                tx).ConfigureAwait(false);
        }).ConfigureAwait(false);
    }

    /// <summary>note↔todo 互转；todo→note 时清空象限、截止、完成与提醒。</summary>
    public async Task Convert(string id, ItemKind targetKind, Quadrant? quadrant)
    {
        if (targetKind == ItemKind.Todo)
        {
            await _db.ExecuteAsync(
                "UPDATE items SET kind = 'todo', quadrant = @Q, updated_at = @U WHERE id = @Id",
                new
                {
                    Q = (object?)(quadrant?.ToString().ToLowerInvariant()) ?? DBNull.Value,
                    U = DateTime.UtcNow.ToString("o"),
                    Id = id
                }).ConfigureAwait(false);
        }
        else
        {
            await _db.ExecuteAsync(
            "UPDATE items SET kind = 'note', quadrant = NULL, due_at = NULL, done_at = NULL, remind_at = NULL, reminded_at = NULL, planned_for_week = NULL, progress = 0, progress_before_completion = NULL, updated_at = @U WHERE id = @Id",
                new { U = DateTime.UtcNow.ToString("o"), Id = id }).ConfigureAwait(false);
        }
    }

    /// <summary>拖拽改象限；若原为 note 则同时转为 todo（Q10）。</summary>
    public async Task MoveQuadrant(string id, Quadrant quadrant)
    {
        await _db.ExecuteAsync(
            """
            UPDATE items
            SET kind = CASE WHEN kind = 'note' THEN 'todo' ELSE kind END,
                quadrant = @Q,
                updated_at = @U
            WHERE id = @Id
            """,
            new { Q = quadrant.ToString().ToLowerInvariant(), U = DateTime.UtcNow.ToString("o"), Id = id }).ConfigureAwait(false);
    }

    /// <summary>设置或清除完成时间；完成前保存进度，取消完成时恢复。</summary>
    public async Task SetDone(string id, bool done, int fromProgress, int toProgress, string contentSnapshot)
    {
        await _db.ExecuteInTransactionAsync(async tx =>
        {
            var now = DateTime.UtcNow.ToString("o");
            await _db.ExecuteAsync(
                """
                UPDATE items
                SET done_at = @D,
                    progress_before_completion = CASE
                        WHEN @IsDone THEN CASE WHEN progress < 100 THEN progress ELSE NULL END
                        ELSE NULL
                    END,
                    progress = CASE WHEN @IsDone THEN 100 ELSE COALESCE(progress_before_completion, 0) END,
                    updated_at = @U
                WHERE id = @Id
                """,
                new
                {
                    D = done ? now : (object?)DBNull.Value,
                    IsDone = done,
                    U = now,
                    Id = id
                },
                tx).ConfigureAwait(false);

            await InsertActivity(new ActivityEventDto
            {
                Id = NewActivityId(),
                ItemId = id,
                EventType = done ? ActivityEventType.Completed : ActivityEventType.Reopened,
                OccurredAt = now,
                ContentSnapshot = contentSnapshot,
                FromProgress = fromProgress,
                ToProgress = toProgress
            }, tx).ConfigureAwait(false);
        }).ConfigureAwait(false);
    }

    /// <summary>仅更新待办进度，不影响截止、提醒、标签等其他字段。</summary>
    public async Task SetProgress(string id, int progress, int fromProgress, string contentSnapshot)
    {
        await _db.ExecuteInTransactionAsync(async tx =>
        {
            var now = DateTime.UtcNow.ToString("o");
            await _db.ExecuteAsync(
                "UPDATE items SET progress = @Progress, updated_at = @Updated WHERE id = @Id",
                new { Progress = progress, Updated = now, Id = id },
                tx).ConfigureAwait(false);
            await InsertActivity(new ActivityEventDto
            {
                Id = NewActivityId(),
                ItemId = id,
                EventType = ActivityEventType.ProgressChanged,
                OccurredAt = now,
                ContentSnapshot = contentSnapshot,
                FromProgress = fromProgress,
                ToProgress = progress
            }, tx).ConfigureAwait(false);
        }).ConfigureAwait(false);
    }

    /// <summary>设置或清除归档时间。</summary>
    public async Task SetArchived(string id, bool archived)
    {
        await _db.ExecuteAsync(
            "UPDATE items SET archived_at = @A, updated_at = @U WHERE id = @Id",
            new
            {
                A = archived ? DateTime.UtcNow.ToString("o") : (object?)DBNull.Value,
                U = DateTime.UtcNow.ToString("o"),
                Id = id
            }).ConfigureAwait(false);
    }

    /// <summary>硬删除事项及其标签/分类关联（事务）。</summary>
    public async Task Delete(string id)
    {
        await _db.ExecuteInTransactionAsync(async tx =>
        {
            await _db.ExecuteAsync("DELETE FROM item_events WHERE item_id = @Id", new { Id = id }, tx).ConfigureAwait(false);
            await _db.ExecuteAsync("DELETE FROM item_tags WHERE item_id = @Id", new { Id = id }, tx).ConfigureAwait(false);
            await _db.ExecuteAsync("DELETE FROM item_categories WHERE item_id = @Id", new { Id = id }, tx).ConfigureAwait(false);
            await _db.ExecuteAsync("DELETE FROM items WHERE id = @Id", new { Id = id }, tx).ConfigureAwait(false);
        }).ConfigureAwait(false);
    }

    /// <summary>已到点且未提醒过的事项（未完成、未归档），按提醒时间升序。</summary>
    public async Task<List<ItemDto>> ListDueReminders()
    {
        const string sql = """
            SELECT id AS Id, content AS Content, kind AS Kind, quadrant AS Quadrant,
                   due_at AS DueAt, done_at AS DoneAt, created_at AS CreatedAt, updated_at AS UpdatedAt,
                   archived_at AS ArchivedAt, remind_at AS RemindAt, reminded_at AS RemindedAt,
                   pinned_at AS PinnedAt, sort_order AS SortOrder, recurrence AS Recurrence,
                   planned_for_week AS PlannedForWeek, progress AS Progress,
                   progress_before_completion AS ProgressBeforeCompletion
            FROM items
            WHERE remind_at IS NOT NULL
              AND reminded_at IS NULL
              AND remind_at <= @Now
              AND done_at IS NULL
              AND archived_at IS NULL
            ORDER BY remind_at ASC
            """;
        var rows = await _db.QueryAsync<ItemDto>(sql, new { Now = DateTime.UtcNow.ToString("o") }).ConfigureAwait(false) ?? new List<ItemDto>();
        foreach (var item in rows)
        {
            await AttachLinks(item).ConfigureAwait(false);
        }
        return rows;
    }

    /// <summary>写入 reminded_at，表示已推送过提醒。</summary>
    public async Task MarkReminded(string id)
    {
        await _db.ExecuteAsync(
            "UPDATE items SET reminded_at = @Now WHERE id = @Id",
            new { Now = DateTime.UtcNow.ToString("o"), Id = id }).ConfigureAwait(false);
    }

    /// <summary>延后待办提醒，并清除已提醒标记以允许在新时间再次触发。</summary>
    public async Task SnoozeReminder(string id, string until)
    {
        await _db.ExecuteAsync(
            "UPDATE items SET remind_at = @Until, reminded_at = NULL, updated_at = @Updated WHERE id = @Id",
            new { Until = until, Updated = DateTime.UtcNow.ToString("o"), Id = id }).ConfigureAwait(false);
    }

    /// <summary>读取指定本地自然周中已计划的事项。</summary>
    public async Task<List<ItemDto>> ListWeekPlan(string weekStart)
    {
        var rows = await _db.QueryAsync<ItemDto>(
            $"""
            SELECT {ItemCols}
            FROM items
            WHERE planned_for_week = @WeekStart
            ORDER BY CASE WHEN done_at IS NULL THEN 0 ELSE 1 END,
                     CASE WHEN due_at IS NULL THEN 1 ELSE 0 END,
                     due_at ASC, sort_order ASC, created_at DESC
            """,
            new { WeekStart = weekStart }).ConfigureAwait(false) ?? new List<ItemDto>();
        foreach (var item in rows)
        {
            await AttachLinks(item).ConfigureAwait(false);
        }
        return rows;
    }

    /// <summary>设置或清除事项的周计划归属。</summary>
    public async Task SetWeekPlan(string id, string? weekStart)
    {
        await _db.ExecuteAsync(
            "UPDATE items SET planned_for_week = @WeekStart, updated_at = @Updated WHERE id = @Id",
            new
            {
                WeekStart = (object?)weekStart ?? DBNull.Value,
                Updated = DateTime.UtcNow.ToString("o"),
                Id = id
            }).ConfigureAwait(false);
    }

    /// <summary>返回事项所属分类 id 列表。</summary>
    public Task<List<string>> CategoryIdsOf(string id) => LinkIds(id, "item_categories", "category_id");

    private static string? NormalizeEventType(string? value) =>
        (value ?? "all").Trim().ToLowerInvariant() switch
        {
            "" or "all" => null,
            "created" => "created",
            "progresschanged" or "progress_changed" => "progress_changed",
            "completed" => "completed",
            "reopened" => "reopened",
            _ => throw new ArgumentException("活动类型无效", nameof(value))
        };

    private static ActivityEventType ParseEventType(string value) => value switch
    {
        "created" => ActivityEventType.Created,
        "progress_changed" => ActivityEventType.ProgressChanged,
        "completed" => ActivityEventType.Completed,
        "reopened" => ActivityEventType.Reopened,
        _ => throw new InvalidOperationException($"未知活动类型: {value}")
    };

    private static string NewActivityId() => $"activity_{Guid.NewGuid():N}";

    private async Task InsertActivity(ActivityEventDto activity, IDbTransaction tx, bool requireItem = false)
    {
        const string insert = """
            INSERT INTO item_events
                (id, item_id, event_type, occurred_at, content_snapshot, from_progress, to_progress)
            SELECT @Id, @ItemId, @EventType, @OccurredAt, @ContentSnapshot, @FromProgress, @ToProgress
            WHERE @RequireItem = 0 OR EXISTS (SELECT 1 FROM items WHERE id = @ItemId)
            """;
        await _db.ExecuteAsync(
            insert,
            new
            {
                activity.Id,
                activity.ItemId,
                EventType = ToStorageEventType(activity.EventType),
                activity.OccurredAt,
                ContentSnapshot = activity.ContentSnapshot ?? string.Empty,
                activity.FromProgress,
                activity.ToProgress,
                RequireItem = requireItem ? 1 : 0
            },
            tx).ConfigureAwait(false);
    }

    private static string ToStorageEventType(ActivityEventType type) => type switch
    {
        ActivityEventType.Created => "created",
        ActivityEventType.ProgressChanged => "progress_changed",
        ActivityEventType.Completed => "completed",
        ActivityEventType.Reopened => "reopened",
        _ => throw new ArgumentOutOfRangeException(nameof(type), type, "未知活动类型")
    };

    private sealed class ActivityRow
    {
        public string ActivityId { get; set; } = string.Empty;
        public string ActivityItemId { get; set; } = string.Empty;
        public string ActivityEventType { get; set; } = string.Empty;
        public string ActivityOccurredAt { get; set; } = string.Empty;
        public string ActivityContentSnapshot { get; set; } = string.Empty;
        public int? ActivityFromProgress { get; set; }
        public int? ActivityToProgress { get; set; }
        public string ItemId { get; set; } = string.Empty;
        public string Content { get; set; } = string.Empty;
        public ItemKind Kind { get; set; }
        public Quadrant? Quadrant { get; set; }
        public string? DueAt { get; set; }
        public string? DoneAt { get; set; }
        public string CreatedAt { get; set; } = string.Empty;
        public string UpdatedAt { get; set; } = string.Empty;
        public string? ArchivedAt { get; set; }
        public string? RemindAt { get; set; }
        public string? RemindedAt { get; set; }
        public string? PinnedAt { get; set; }
        public int SortOrder { get; set; }
        public string Recurrence { get; set; } = "none";
        public string? PlannedForWeek { get; set; }
        public int Progress { get; set; }
        public int? ProgressBeforeCompletion { get; set; }

        public ItemDto ToItem() => new()
        {
            Id = ItemId,
            Content = Content,
            Kind = Kind,
            Quadrant = Quadrant,
            DueAt = DueAt,
            DoneAt = DoneAt,
            CreatedAt = CreatedAt,
            UpdatedAt = UpdatedAt,
            ArchivedAt = ArchivedAt,
            RemindAt = RemindAt,
            RemindedAt = RemindedAt,
            PinnedAt = PinnedAt,
            SortOrder = SortOrder,
            Recurrence = Recurrence,
            PlannedForWeek = PlannedForWeek,
            Progress = Progress,
            ProgressBeforeCompletion = ProgressBeforeCompletion
        };
    }

    private async Task AttachLinks(ItemDto item)
    {
        item.TagIds = await LinkIds(item.Id, "item_tags", "tag_id").ConfigureAwait(false);
        item.CategoryIds = await LinkIds(item.Id, "item_categories", "category_id").ConfigureAwait(false);
    }

    private async Task InsertRow(ItemDto item, IDbTransaction tx)
    {
        await _db.ExecuteAsync(
            """
            INSERT INTO items (id, content, kind, quadrant, due_at, done_at, remind_at, created_at, updated_at, archived_at, pinned_at, sort_order, recurrence, planned_for_week, progress, progress_before_completion)
            VALUES (@Id, @Content, @Kind, @Quadrant, @DueAt, @Done, @RemindAt, @CreatedAt, @UpdatedAt, @ArchivedAt, @PinnedAt, @SortOrder, @Recurrence, @PlannedForWeek, @Progress, @ProgressBeforeCompletion)
            """,
            new
            {
                item.Id,
                item.Content,
                Kind = item.Kind.ToString().ToLowerInvariant(),
                Quadrant = (object?)(item.Quadrant?.ToString().ToLowerInvariant()) ?? DBNull.Value,
                DueAt = (object?)item.DueAt ?? DBNull.Value,
                Done = (object?)item.DoneAt ?? DBNull.Value,
                RemindAt = (object?)item.RemindAt ?? DBNull.Value,
                item.CreatedAt,
                UpdatedAt = item.UpdatedAt,
                ArchivedAt = (object?)item.ArchivedAt ?? DBNull.Value,
                PinnedAt = (object?)item.PinnedAt ?? DBNull.Value,
                item.SortOrder,
                Recurrence = string.IsNullOrWhiteSpace(item.Recurrence) ? "none" : item.Recurrence,
                PlannedForWeek = (object?)item.PlannedForWeek ?? DBNull.Value,
                item.Progress,
                item.ProgressBeforeCompletion
            },
            tx).ConfigureAwait(false);
    }

    /// <summary>导入全量写入单条事项：保留 updated_at，并补写标签/分类关联（事务由调用方持有）。</summary>
    /// <remarks>与 <see cref="InsertRow"/> 的区别：导入需保留备份里的 updated_at，而非用 created_at 覆盖。</remarks>
    private async Task InsertFull(ItemDto item, IDbTransaction tx)
    {
        var kind = item.Kind == ItemKind.Todo ? "todo" : "note";
        var quadrant = item.Kind == ItemKind.Todo && item.Quadrant is not null
            ? item.Quadrant.Value.ToString().ToLowerInvariant()
            : null;
        var created = string.IsNullOrWhiteSpace(item.CreatedAt) ? DateTime.UtcNow.ToString("o") : item.CreatedAt;
        var updated = string.IsNullOrWhiteSpace(item.UpdatedAt) ? created : item.UpdatedAt;

        await _db.ExecuteAsync(
            """
            INSERT INTO items (id, content, kind, quadrant, due_at, done_at, remind_at, reminded_at, created_at, updated_at, archived_at, pinned_at, sort_order, recurrence, planned_for_week, progress, progress_before_completion)
            VALUES (@Id, @Content, @Kind, @Q, @Due, @Done, @Remind, @Reminded, @Created, @Updated, @Archived, @Pinned, @Sort, @Recurrence, @PlannedForWeek, @Progress, @ProgressBeforeCompletion)
            """,
            new
            {
                Id = item.Id,
                Content = item.Content.Trim(),
                Kind = kind,
                Q = (object?)quadrant ?? DBNull.Value,
                Due = (object?)item.DueAt ?? DBNull.Value,
                Done = (object?)item.DoneAt ?? DBNull.Value,
                Remind = (object?)item.RemindAt ?? DBNull.Value,
                Reminded = (object?)item.RemindedAt ?? DBNull.Value,
                Created = created,
                Updated = updated,
                Archived = (object?)item.ArchivedAt ?? DBNull.Value,
                Pinned = (object?)item.PinnedAt ?? DBNull.Value,
                Sort = item.SortOrder,
                Recurrence = string.IsNullOrWhiteSpace(item.Recurrence) ? "none" : item.Recurrence,
                PlannedForWeek = (object?)item.PlannedForWeek ?? DBNull.Value,
                Progress = item.Kind == ItemKind.Todo ? item.Progress : 0,
                ProgressBeforeCompletion = item.Kind == ItemKind.Todo ? item.ProgressBeforeCompletion : null
            },
            tx).ConfigureAwait(false);

        foreach (var tagId in item.TagIds ?? new List<string>())
        {
            await _db.ExecuteAsync(
                "INSERT OR IGNORE INTO item_tags (item_id, tag_id) VALUES (@Item, @Tag)",
                new { Item = item.Id, Tag = tagId },
                tx).ConfigureAwait(false);
        }
        foreach (var catId in item.CategoryIds ?? new List<string>())
        {
            await _db.ExecuteAsync(
                "INSERT OR IGNORE INTO item_categories (item_id, category_id) VALUES (@Item, @Cat)",
                new { Item = item.Id, Cat = catId },
                tx).ConfigureAwait(false);
        }
    }

    private async Task ReplaceLinks(string itemId, List<string>? tagIds, List<string>? categoryIds, IDbTransaction tx)
    {
        if (tagIds != null)
        {
            await ReplaceLinkTable(itemId, "item_tags", "tag_id", tagIds, tx).ConfigureAwait(false);
        }
        if (categoryIds != null)
        {
            await ReplaceLinkTable(itemId, "item_categories", "category_id", categoryIds, tx).ConfigureAwait(false);
        }
    }

    private async Task ReplaceLinkTable(string itemId, string table, string column, List<string> ids, IDbTransaction tx)
    {
        await _db.ExecuteAsync($"DELETE FROM {table} WHERE item_id = @Item", new { Item = itemId }, tx).ConfigureAwait(false);
        foreach (var linkId in ids)
        {
            await _db.ExecuteAsync(
                $"INSERT OR IGNORE INTO {table} (item_id, {column}) VALUES (@Item, @V)",
                new { Item = itemId, V = linkId },
                tx).ConfigureAwait(false);
        }
    }

    private async Task<List<string>> LinkIds(string itemId, string table, string column)
    {
        return await _db.QueryAsync<string>(
            $"SELECT {column} FROM {table} WHERE item_id = @Item",
            new { Item = itemId }).ConfigureAwait(false) ?? new List<string>();
    }
}
