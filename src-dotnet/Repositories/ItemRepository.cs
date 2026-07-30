using System.Data;
using Azrng.Dapper.Repository;
using Dapper;
using SmartVault.Sidecar.Models;

namespace SmartVault.Sidecar.Repositories;

/// <summary>事项表数据访问：查询、写入与关联标签/分类（基于 Common.Dapper）。</summary>
public sealed class ItemRepository : IItemRepository
{
    private readonly IDapperRepository _db;

    private const string ItemCols = """
        id AS Id, content AS Content, kind AS Kind, quadrant AS Quadrant,
        due_at AS DueAt, done_at AS DoneAt, created_at AS CreatedAt, updated_at AS UpdatedAt,
        archived_at AS ArchivedAt, remind_at AS RemindAt, reminded_at AS RemindedAt,
        pinned_at AS PinnedAt, sort_order AS SortOrder, recurrence AS Recurrence
        """;

    public ItemRepository(IDapperRepository db)
    {
        _db = db;
    }

    /// <summary>
    /// 按条件列出事项，支持分页与多种排序。
    /// Limit&gt;0 时分页（单页最大 200）；Limit=0 表示不限制（导出等场景）。
    /// </summary>
    public ItemListResultDto List(ItemListQuery query)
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

        var total = _db.ExecuteScalar<int>($"SELECT COUNT(*) FROM items WHERE {whereSql}", p);

        var limit = query.Limit <= 0 ? 0 : Math.Min(query.Limit, 200);
        var offset = Math.Max(0, query.Offset);

        var dataSql = $"SELECT {ItemCols} FROM items WHERE {whereSql} {orderSql}";
        if (limit > 0)
        {
            dataSql += " LIMIT @Limit OFFSET @Offset";
            p.Add("Limit", limit);
            p.Add("Offset", offset);
        }

        var rows = _db.Query<ItemDto>(dataSql, p) ?? new List<ItemDto>();
        foreach (var item in rows)
        {
            AttachLinks(item);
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

    /// <summary>仅取 items 列表（兼容内部调用）。</summary>
    public List<ItemDto> ListAll(ItemListQuery query)
    {
        query.Limit = 0;
        query.Offset = 0;
        return List(query).Items;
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
    public ItemDto? FindById(string id)
    {
        var item = _db.QueryFirstOrDefault<ItemDto>(
            $"SELECT {ItemCols} FROM items WHERE id = @Id LIMIT 1",
            new { Id = id });
        if (item != null)
        {
            AttachLinks(item);
        }
        return item;
    }

    /// <summary>插入事项及其标签/分类关联（事务）。</summary>
    public void Insert(ItemDto item)
    {
        _db.ExecuteInTransaction(tx =>
        {
            InsertRow(item, tx);
            ReplaceLinks(item.Id, item.TagIds, item.CategoryIds, tx);
        });
    }

    /// <summary>全量替换事项（导入用）：清空事项及关联表后按备份逐条写入（事务由调用方持有）。</summary>
    /// <param name="items">备份中的事项集合。</param>
    /// <param name="tx">由 Service 持有的事务，保证与标签/分类同原子提交。</param>
    public void ReplaceAll(IEnumerable<ItemDto> items, IDbTransaction tx)
    {
        _db.Execute("DELETE FROM item_tags", null, tx);
        _db.Execute("DELETE FROM item_categories", null, tx);
        _db.Execute("DELETE FROM items", null, tx);
        foreach (var item in items)
        {
            if (string.IsNullOrWhiteSpace(item.Id) || string.IsNullOrWhiteSpace(item.Content))
            {
                continue;
            }
            InsertFull(item, tx);
        }
    }

    /// <summary>更新字段与可选关联；改提醒时清空 reminded_at 以便重新触发。</summary>
    public void Update(
        string id,
        string? content,
        string? dueAt,
        string? remindAt,
        List<string>? tagIds,
        List<string>? categoryIds,
        string? recurrence = null)
    {
        _db.ExecuteInTransaction(tx =>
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
            p.Add("Id", id);
            _db.Execute($"UPDATE items SET {string.Join(", ", sets)} WHERE id = @Id", p, tx);

            if (tagIds != null || categoryIds != null)
            {
                ReplaceLinks(id, tagIds, categoryIds, tx);
            }
        });
    }

    /// <summary>设置或取消置顶。</summary>
    public void SetPinned(string id, bool pinned)
    {
        _db.Execute(
            "UPDATE items SET pinned_at = @P, updated_at = @U WHERE id = @Id",
            new
            {
                P = pinned ? DateTime.UtcNow.ToString("o") : (object?)DBNull.Value,
                U = DateTime.UtcNow.ToString("o"),
                Id = id
            });
    }

    /// <summary>按给定 id 顺序重写同一象限内的 sort_order。</summary>
    public void Reorder(string quadrant, List<string> orderedIds)
    {
        _db.ExecuteInTransaction(tx =>
        {
            for (var i = 0; i < orderedIds.Count; i++)
            {
                _db.Execute(
                    "UPDATE items SET sort_order = @S, updated_at = @U WHERE id = @Id AND quadrant = @Q",
                    new { S = i, U = DateTime.UtcNow.ToString("o"), Id = orderedIds[i], Q = quadrant },
                    tx);
            }
        });
    }

    /// <summary>为事项追加标签（批量打标）。</summary>
    public void AddTags(string id, List<string> tagIds)
    {
        _db.ExecuteInTransaction(tx =>
        {
            foreach (var tagId in tagIds)
            {
                _db.Execute(
                    "INSERT OR IGNORE INTO item_tags (item_id, tag_id) VALUES (@Item, @Tag)",
                    new { Item = id, Tag = tagId },
                    tx);
            }
            _db.Execute(
                "UPDATE items SET updated_at = @U WHERE id = @Id",
                new { U = DateTime.UtcNow.ToString("o"), Id = id },
                tx);
        });
    }

    /// <summary>note↔todo 互转；todo→note 时清空象限、截止、完成与提醒。</summary>
    public void Convert(string id, ItemKind targetKind, Quadrant? quadrant)
    {
        if (targetKind == ItemKind.Todo)
        {
            _db.Execute(
                "UPDATE items SET kind = 'todo', quadrant = @Q, updated_at = @U WHERE id = @Id",
                new
                {
                    Q = (object?)(quadrant?.ToString().ToLowerInvariant()) ?? DBNull.Value,
                    U = DateTime.UtcNow.ToString("o"),
                    Id = id
                });
        }
        else
        {
            _db.Execute(
                "UPDATE items SET kind = 'note', quadrant = NULL, due_at = NULL, done_at = NULL, remind_at = NULL, reminded_at = NULL, updated_at = @U WHERE id = @Id",
                new { U = DateTime.UtcNow.ToString("o"), Id = id });
        }
    }

    /// <summary>拖拽改象限；若原为 note 则同时转为 todo（Q10）。</summary>
    public void MoveQuadrant(string id, Quadrant quadrant)
    {
        _db.Execute(
            """
            UPDATE items
            SET kind = CASE WHEN kind = 'note' THEN 'todo' ELSE kind END,
                quadrant = @Q,
                updated_at = @U
            WHERE id = @Id
            """,
            new { Q = quadrant.ToString().ToLowerInvariant(), U = DateTime.UtcNow.ToString("o"), Id = id });
    }

    /// <summary>设置或清除完成时间。</summary>
    public void SetDone(string id, bool done)
    {
        _db.Execute(
            "UPDATE items SET done_at = @D, updated_at = @U WHERE id = @Id",
            new
            {
                D = done ? DateTime.UtcNow.ToString("o") : (object?)DBNull.Value,
                U = DateTime.UtcNow.ToString("o"),
                Id = id
            });
    }

    /// <summary>设置或清除归档时间。</summary>
    public void SetArchived(string id, bool archived)
    {
        _db.Execute(
            "UPDATE items SET archived_at = @A, updated_at = @U WHERE id = @Id",
            new
            {
                A = archived ? DateTime.UtcNow.ToString("o") : (object?)DBNull.Value,
                U = DateTime.UtcNow.ToString("o"),
                Id = id
            });
    }

    /// <summary>硬删除事项及其标签/分类关联（事务）。</summary>
    public void Delete(string id)
    {
        _db.ExecuteInTransaction(tx =>
        {
            _db.Execute("DELETE FROM item_tags WHERE item_id = @Id", new { Id = id }, tx);
            _db.Execute("DELETE FROM item_categories WHERE item_id = @Id", new { Id = id }, tx);
            _db.Execute("DELETE FROM items WHERE id = @Id", new { Id = id }, tx);
        });
    }

    /// <summary>已到点且未提醒过的事项（未完成、未归档），按提醒时间升序。</summary>
    public List<ItemDto> ListDueReminders()
    {
        const string sql = """
            SELECT id AS Id, content AS Content, kind AS Kind, quadrant AS Quadrant,
                   due_at AS DueAt, done_at AS DoneAt, created_at AS CreatedAt, updated_at AS UpdatedAt,
                   archived_at AS ArchivedAt, remind_at AS RemindAt, reminded_at AS RemindedAt,
                   pinned_at AS PinnedAt, sort_order AS SortOrder, recurrence AS Recurrence
            FROM items
            WHERE remind_at IS NOT NULL
              AND reminded_at IS NULL
              AND remind_at <= @Now
              AND done_at IS NULL
              AND archived_at IS NULL
            ORDER BY remind_at ASC
            """;
        var rows = _db.Query<ItemDto>(sql, new { Now = DateTime.UtcNow.ToString("o") }) ?? new List<ItemDto>();
        foreach (var item in rows)
        {
            AttachLinks(item);
        }
        return rows;
    }

    /// <summary>写入 reminded_at，表示已推送过提醒。</summary>
    public void MarkReminded(string id)
    {
        _db.Execute(
            "UPDATE items SET reminded_at = @Now WHERE id = @Id",
            new { Now = DateTime.UtcNow.ToString("o"), Id = id });
    }

    /// <summary>返回事项所属分类 id 列表。</summary>
    public List<string> CategoryIdsOf(string id) => LinkIds(id, "item_categories", "category_id");

    private void AttachLinks(ItemDto item)
    {
        item.TagIds = LinkIds(item.Id, "item_tags", "tag_id");
        item.CategoryIds = LinkIds(item.Id, "item_categories", "category_id");
    }

    private void InsertRow(ItemDto item, IDbTransaction tx)
    {
        _db.Execute(
            """
            INSERT INTO items (id, content, kind, quadrant, due_at, done_at, remind_at, created_at, updated_at, archived_at, pinned_at, sort_order, recurrence)
            VALUES (@Id, @Content, @Kind, @Quadrant, @DueAt, @DoneAt, @RemindAt, @CreatedAt, @CreatedAt, @ArchivedAt, @PinnedAt, @SortOrder, @Recurrence)
            """,
            new
            {
                item.Id,
                item.Content,
                Kind = item.Kind.ToString().ToLowerInvariant(),
                Quadrant = (object?)(item.Quadrant?.ToString().ToLowerInvariant()) ?? DBNull.Value,
                DueAt = (object?)item.DueAt ?? DBNull.Value,
                DoneAt = (object?)item.DoneAt ?? DBNull.Value,
                RemindAt = (object?)item.RemindAt ?? DBNull.Value,
                item.CreatedAt,
                ArchivedAt = (object?)item.ArchivedAt ?? DBNull.Value,
                PinnedAt = (object?)item.PinnedAt ?? DBNull.Value,
                item.SortOrder,
                Recurrence = string.IsNullOrWhiteSpace(item.Recurrence) ? "none" : item.Recurrence
            },
            tx);
    }

    /// <summary>导入全量写入单条事项：保留 updated_at，并补写标签/分类关联（事务由调用方持有）。</summary>
    /// <remarks>与 <see cref="InsertRow"/> 的区别：导入需保留备份里的 updated_at，而非用 created_at 覆盖。</remarks>
    private void InsertFull(ItemDto item, IDbTransaction tx)
    {
        var kind = item.Kind == ItemKind.Todo ? "todo" : "note";
        var quadrant = item.Kind == ItemKind.Todo && item.Quadrant is not null
            ? item.Quadrant.Value.ToString().ToLowerInvariant()
            : null;
        var created = string.IsNullOrWhiteSpace(item.CreatedAt) ? DateTime.UtcNow.ToString("o") : item.CreatedAt;
        var updated = string.IsNullOrWhiteSpace(item.UpdatedAt) ? created : item.UpdatedAt;

        _db.Execute(
            """
            INSERT INTO items (id, content, kind, quadrant, due_at, done_at, remind_at, reminded_at, created_at, updated_at, archived_at, pinned_at, sort_order, recurrence)
            VALUES (@Id, @Content, @Kind, @Q, @Due, @Done, @Remind, @Reminded, @Created, @Updated, @Archived, @Pinned, @Sort, @Recurrence)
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
                Recurrence = string.IsNullOrWhiteSpace(item.Recurrence) ? "none" : item.Recurrence
            },
            tx);

        foreach (var tagId in item.TagIds ?? new List<string>())
        {
            _db.Execute(
                "INSERT OR IGNORE INTO item_tags (item_id, tag_id) VALUES (@Item, @Tag)",
                new { Item = item.Id, Tag = tagId },
                tx);
        }
        foreach (var catId in item.CategoryIds ?? new List<string>())
        {
            _db.Execute(
                "INSERT OR IGNORE INTO item_categories (item_id, category_id) VALUES (@Item, @Cat)",
                new { Item = item.Id, Cat = catId },
                tx);
        }
    }

    private void ReplaceLinks(string itemId, List<string>? tagIds, List<string>? categoryIds, IDbTransaction tx)
    {
        if (tagIds != null)
        {
            ReplaceLinkTable(itemId, "item_tags", "tag_id", tagIds, tx);
        }
        if (categoryIds != null)
        {
            ReplaceLinkTable(itemId, "item_categories", "category_id", categoryIds, tx);
        }
    }

    private void ReplaceLinkTable(string itemId, string table, string column, List<string> ids, IDbTransaction tx)
    {
        _db.Execute($"DELETE FROM {table} WHERE item_id = @Item", new { Item = itemId }, tx);
        foreach (var linkId in ids)
        {
            _db.Execute(
                $"INSERT OR IGNORE INTO {table} (item_id, {column}) VALUES (@Item, @V)",
                new { Item = itemId, V = linkId },
                tx);
        }
    }

    private List<string> LinkIds(string itemId, string table, string column)
    {
        return _db.Query<string>(
            $"SELECT {column} FROM {table} WHERE item_id = @Item",
            new { Item = itemId }) ?? new List<string>();
    }
}
