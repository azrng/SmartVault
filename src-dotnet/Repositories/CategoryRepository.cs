using System.Data;
using Azrng.Dapper.Repository;
using Dapper;
using SmartVault.Sidecar.Models;

namespace SmartVault.Sidecar.Repositories;

/// <summary>分类表数据访问（基于 Common.Dapper，全异步）。</summary>
public sealed class CategoryRepository : ICategoryRepository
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
    public async Task<List<CategoryDto>> List()
    {
        return await _db.QueryAsync<CategoryDto>($"SELECT {SelectCols} FROM categories ORDER BY sort_order").ConfigureAwait(false) ?? new List<CategoryDto>();
    }

    /// <summary>按 id 查找分类。</summary>
    public async Task<CategoryDto?> FindById(string id)
    {
        return await _db.QueryFirstOrDefaultAsync<CategoryDto>(
            $"SELECT {SelectCols} FROM categories WHERE id = @Id LIMIT 1",
            new { Id = id }).ConfigureAwait(false);
    }

    /// <summary>分类总数（用于新建时的 sort_order）。</summary>
    public async Task<int> Count()
    {
        return await _db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM categories").ConfigureAwait(false);
    }

    /// <summary>插入分类。</summary>
    public async Task Insert(CategoryDto category)
    {
        await _db.ExecuteAsync(
            """
            INSERT INTO categories (id, name, color, icon, description, sort_order)
            VALUES (@Id, @Name, @Color, @Icon, @Description, @SortOrder)
            """,
            category).ConfigureAwait(false);
    }

    /// <summary>全量替换分类（导入用）：清空 categories 后按备份逐条写入（事务由调用方持有）。</summary>
    public async Task ReplaceAll(IEnumerable<CategoryDto> categories, IDbTransaction tx)
    {
        await _db.ExecuteAsync("DELETE FROM categories", null, tx).ConfigureAwait(false);
        foreach (var cat in categories)
        {
            if (string.IsNullOrWhiteSpace(cat.Id) || string.IsNullOrWhiteSpace(cat.Name))
            {
                continue;
            }
            await _db.ExecuteAsync(
                """
                INSERT INTO categories (id, name, color, icon, description, sort_order)
                VALUES (@Id, @Name, @Color, @Icon, @Description, @SortOrder)
                """,
                new
                {
                    Id = cat.Id,
                    Name = cat.Name.Trim(),
                    Color = string.IsNullOrWhiteSpace(cat.Color) ? "#2563eb" : cat.Color,
                    Icon = string.IsNullOrWhiteSpace(cat.Icon) ? "📂" : cat.Icon,
                    Description = cat.Description ?? string.Empty,
                    SortOrder = cat.SortOrder
                },
                tx).ConfigureAwait(false);
        }
    }

    /// <summary>更新分类字段（仅更新传入的非 null 项）。</summary>
    public async Task Update(string id, string? name, string? color, string? icon, string? description)
    {
        var sets = new List<string>();
        var p = new DynamicParameters();
        if (name != null) { sets.Add("name = @Name"); p.Add("Name", name); }
        if (color != null) { sets.Add("color = @Color"); p.Add("Color", color); }
        if (icon != null) { sets.Add("icon = @Icon"); p.Add("Icon", icon); }
        if (description != null) { sets.Add("description = @Description"); p.Add("Description", description); }
        if (sets.Count == 0) return;
        p.Add("Id", id);
        await _db.ExecuteAsync($"UPDATE categories SET {string.Join(", ", sets)} WHERE id = @Id", p).ConfigureAwait(false);
    }

    /// <summary>按给定 id 顺序重写 sort_order。</summary>
    public async Task Reorder(IReadOnlyList<string> orderedIds)
    {
        await _db.ExecuteInTransactionAsync(async tx =>
        {
            for (int i = 0; i < orderedIds.Count; i++)
            {
                await _db.ExecuteAsync(
                    "UPDATE categories SET sort_order = @Sort WHERE id = @Id",
                    new { Sort = i, Id = orderedIds[i] },
                    tx).ConfigureAwait(false);
            }
        }).ConfigureAwait(false);
    }

    /// <summary>删除分类仅解除归属，不删事项。</summary>
    public async Task Delete(string id)
    {
        await _db.ExecuteInTransactionAsync(async tx =>
        {
            await _db.ExecuteAsync("DELETE FROM item_categories WHERE category_id = @Id", new { Id = id }, tx).ConfigureAwait(false);
            await _db.ExecuteAsync("DELETE FROM categories WHERE id = @Id", new { Id = id }, tx).ConfigureAwait(false);
        }).ConfigureAwait(false);
    }
}
