using System.Data;
using Azrng.Dapper.Repository;
using Dapper;
using SmartVault.Sidecar.Models;

namespace SmartVault.Sidecar.Repositories;

/// <summary>标签表数据访问（基于 Common.Dapper）。</summary>
public sealed class TagRepository : ITagRepository
{
    private readonly IDapperRepository _db;

    private const string SelectCols = "id AS Id, name AS Name, color AS Color, sort_order AS SortOrder";

    public TagRepository(IDapperRepository db)
    {
        _db = db;
    }

    /// <summary>列出全部标签（按 sort_order，同序再按 name 兜底）。</summary>
    public List<TagDto> List()
    {
        return _db.Query<TagDto>($"SELECT {SelectCols} FROM tags ORDER BY sort_order, name") ?? new List<TagDto>();
    }

    /// <summary>按名称精确查找标签（用于同名校验）。</summary>
    public TagDto? FindByName(string name)
    {
        return _db.QueryFirstOrDefault<TagDto>(
            $"SELECT {SelectCols} FROM tags WHERE name = @Name LIMIT 1",
            new { Name = name });
    }

    /// <summary>标签总数（用于新建时的 sort_order）。</summary>
    public int Count()
    {
        return _db.ExecuteScalar<int>("SELECT COUNT(*) FROM tags");
    }

    /// <summary>插入标签。</summary>
    public void Insert(TagDto tag)
    {
        _db.Execute(
            "INSERT INTO tags (id, name, color, sort_order) VALUES (@Id, @Name, @Color, @SortOrder)",
            tag);
    }

    /// <summary>全量替换标签（导入用）：清空 tags 后按备份逐条写入（事务由调用方持有）。</summary>
    /// <param name="tags">备份中的标签集合。</param>
    /// <param name="tx">由 Service 持有的事务，保证与分类/事项同原子提交。</param>
    public void ReplaceAll(IEnumerable<TagDto> tags, IDbTransaction tx)
    {
        _db.Execute("DELETE FROM tags", null, tx);
        foreach (var tag in tags)
        {
            if (string.IsNullOrWhiteSpace(tag.Id) || string.IsNullOrWhiteSpace(tag.Name))
            {
                continue;
            }
            _db.Execute(
                "INSERT INTO tags (id, name, color, sort_order) VALUES (@Id, @Name, @Color, @SortOrder)",
                new
                {
                    Id = tag.Id,
                    Name = tag.Name.Trim(),
                    Color = string.IsNullOrWhiteSpace(tag.Color) ? "#64748b" : tag.Color,
                    SortOrder = tag.SortOrder
                },
                tx);
        }
    }

    /// <summary>更新标签名称和/或颜色。</summary>
    public void Update(string id, string? name, string? color)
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
        _db.Execute($"UPDATE tags SET {string.Join(", ", sets)} WHERE id = @Id", p);
    }

    /// <summary>按给定 id 顺序重写 sort_order。</summary>
    public void Reorder(IReadOnlyList<string> orderedIds)
    {
        _db.ExecuteInTransaction(tx =>
        {
            for (int i = 0; i < orderedIds.Count; i++)
            {
                _db.Execute(
                    "UPDATE tags SET sort_order = @Sort WHERE id = @Id",
                    new { Sort = i, Id = orderedIds[i] },
                    tx);
            }
        });
    }

    /// <summary>删除标签并清理 item_tags 关联（事务）。</summary>
    public void Delete(string id)
    {
        _db.ExecuteInTransaction(tx =>
        {
            _db.Execute("DELETE FROM item_tags WHERE tag_id = @Id", new { Id = id }, tx);
            _db.Execute("DELETE FROM tags WHERE id = @Id", new { Id = id }, tx);
        });
    }
}
