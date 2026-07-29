using Azrng.Dapper.Repository;
using Dapper;
using SmartVault.Sidecar.Models;

namespace SmartVault.Sidecar.Repositories;

/// <summary>分类表数据访问（基于 Common.Dapper）。</summary>
public sealed class CategoryRepository
{
    private readonly IDapperRepository _db;

    private const string SelectCols = """
        id AS Id, name AS Name, color AS Color, icon AS Icon, description AS Description, sort_order AS SortOrder
        """;

    public CategoryRepository(IDapperRepository db)
    {
        _db = db;
    }

    /// <summary>列出全部分类（按 sort_order）。</summary>
    public List<CategoryDto> List()
    {
        return _db.Query<CategoryDto>($"SELECT {SelectCols} FROM categories ORDER BY sort_order") ?? new List<CategoryDto>();
    }

    /// <summary>按 id 查找分类。</summary>
    public CategoryDto? FindById(string id)
    {
        return _db.QueryFirstOrDefault<CategoryDto>(
            $"SELECT {SelectCols} FROM categories WHERE id = @Id LIMIT 1",
            new { Id = id });
    }

    /// <summary>分类总数（用于新建时的 sort_order）。</summary>
    public int Count()
    {
        return _db.ExecuteScalar<int>("SELECT COUNT(*) FROM categories");
    }

    /// <summary>插入分类。</summary>
    public void Insert(CategoryDto category)
    {
        _db.Execute(
            """
            INSERT INTO categories (id, name, color, icon, description, sort_order)
            VALUES (@Id, @Name, @Color, @Icon, @Description, @SortOrder)
            """,
            category);
    }

    /// <summary>更新分类字段（仅更新传入的非 null 项）。</summary>
    public void Update(string id, string? name, string? color, string? icon, string? description)
    {
        var sets = new List<string>();
        var p = new DynamicParameters();
        if (name != null) { sets.Add("name = @Name"); p.Add("Name", name); }
        if (color != null) { sets.Add("color = @Color"); p.Add("Color", color); }
        if (icon != null) { sets.Add("icon = @Icon"); p.Add("Icon", icon); }
        if (description != null) { sets.Add("description = @Description"); p.Add("Description", description); }
        if (sets.Count == 0) return;
        p.Add("Id", id);
        _db.Execute($"UPDATE categories SET {string.Join(", ", sets)} WHERE id = @Id", p);
    }

    /// <summary>按给定 id 顺序重写 sort_order。</summary>
    public void Reorder(IReadOnlyList<string> orderedIds)
    {
        _db.ExecuteInTransaction(tx =>
        {
            for (int i = 0; i < orderedIds.Count; i++)
            {
                _db.Execute(
                    "UPDATE categories SET sort_order = @Sort WHERE id = @Id",
                    new { Sort = i, Id = orderedIds[i] },
                    tx);
            }
        });
    }

    /// <summary>删除分类仅解除归属，不删事项。</summary>
    public void Delete(string id)
    {
        _db.ExecuteInTransaction(tx =>
        {
            _db.Execute("DELETE FROM item_categories WHERE category_id = @Id", new { Id = id }, tx);
            _db.Execute("DELETE FROM categories WHERE id = @Id", new { Id = id }, tx);
        });
    }
}
