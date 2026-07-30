using System.Data;
using Azrng.Dapper.Repository;
using Dapper;
using SmartVault.Sidecar.Models;

namespace SmartVault.Sidecar.Repositories;

/// <summary>标签表数据访问（基于 Common.Dapper，全异步）。</summary>
public sealed class TagRepository : ITagRepository
{
    private readonly IDapperRepository _db;

    private const string SelectCols = "id AS Id, name AS Name, color AS Color, sort_order AS SortOrder";

    public TagRepository(IDapperRepository db)
    {
        _db = db;
    }

    /// <summary>列出全部标签（按 sort_order，同序再按 name 兜底）。</summary>
    public async Task<List<TagDto>> List()
    {
        return await _db.QueryAsync<TagDto>($"SELECT {SelectCols} FROM tags ORDER BY sort_order, name").ConfigureAwait(false) ?? new List<TagDto>();
    }

    /// <summary>按名称精确查找标签（用于同名校验）。</summary>
    public async Task<TagDto?> FindByName(string name)
    {
        return await _db.QueryFirstOrDefaultAsync<TagDto>(
            $"SELECT {SelectCols} FROM tags WHERE name = @Name LIMIT 1",
            new { Name = name }).ConfigureAwait(false);
    }

    /// <summary>标签总数（用于新建时的 sort_order）。</summary>
    public async Task<int> Count()
    {
        return await _db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM tags").ConfigureAwait(false);
    }

    /// <summary>插入标签。</summary>
    public async Task Insert(TagDto tag)
    {
        await _db.ExecuteAsync(
            "INSERT INTO tags (id, name, color, sort_order) VALUES (@Id, @Name, @Color, @SortOrder)",
            tag).ConfigureAwait(false);
    }

    /// <summary>全量替换标签（导入用）：清空 tags 后按备份逐条写入（事务由调用方持有）。</summary>
    public async Task ReplaceAll(IEnumerable<TagDto> tags, IDbTransaction tx)
    {
        await _db.ExecuteAsync("DELETE FROM tags", null, tx).ConfigureAwait(false);
        foreach (var tag in tags)
        {
            if (string.IsNullOrWhiteSpace(tag.Id) || string.IsNullOrWhiteSpace(tag.Name))
            {
                continue;
            }
            await _db.ExecuteAsync(
                "INSERT INTO tags (id, name, color, sort_order) VALUES (@Id, @Name, @Color, @SortOrder)",
                new
                {
                    Id = tag.Id,
                    Name = tag.Name.Trim(),
                    Color = string.IsNullOrWhiteSpace(tag.Color) ? "#64748b" : tag.Color,
                    SortOrder = tag.SortOrder
                },
                tx).ConfigureAwait(false);
        }
    }

    /// <summary>更新标签名称和/或颜色。</summary>
    public async Task Update(string id, string? name, string? color)
    {
        var sets = new List<string>();
        var p = new DynamicParameters();
        if (name != null)
        {
            sets.Add("name = @Name");
            p.Add("Name", name);
        }
        if (color != null)
        {
            sets.Add("color = @Color");
            p.Add("Color", color);
        }
        if (sets.Count == 0)
        {
            return;
        }
        p.Add("Id", id);
        await _db.ExecuteAsync($"UPDATE tags SET {string.Join(", ", sets)} WHERE id = @Id", p).ConfigureAwait(false);
    }

    /// <summary>按给定 id 顺序重写 sort_order。</summary>
    public async Task Reorder(IReadOnlyList<string> orderedIds)
    {
        await _db.ExecuteInTransactionAsync(async tx =>
        {
            for (int i = 0; i < orderedIds.Count; i++)
            {
                await _db.ExecuteAsync(
                    "UPDATE tags SET sort_order = @Sort WHERE id = @Id",
                    new { Sort = i, Id = orderedIds[i] },
                    tx).ConfigureAwait(false);
            }
        }).ConfigureAwait(false);
    }

    /// <summary>删除标签并清理 item_tags 关联（事务）。</summary>
    public async Task Delete(string id)
    {
        await _db.ExecuteInTransactionAsync(async tx =>
        {
            await _db.ExecuteAsync("DELETE FROM item_tags WHERE tag_id = @Id", new { Id = id }, tx).ConfigureAwait(false);
            await _db.ExecuteAsync("DELETE FROM tags WHERE id = @Id", new { Id = id }, tx).ConfigureAwait(false);
        }).ConfigureAwait(false);
    }
}
