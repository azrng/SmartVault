using Microsoft.Data.Sqlite;
using SmartVault.Sidecar.Db;
using SmartVault.Sidecar.Models;

namespace SmartVault.Sidecar.Repositories;

/// <summary>分类表数据访问。</summary>
public sealed class CategoryRepository
{
    /// <summary>列出全部分类（按 sort_order）。</summary>
    public List<CategoryDto> List()
    {
        var list = new List<CategoryDto>();
        using var cmd = Database.Connection.CreateCommand();
        cmd.CommandText = "SELECT id, name, color, icon, description, sort_order FROM categories ORDER BY sort_order";
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            list.Add(ReadCategory(reader));
        }
        return list;
    }

    /// <summary>按 id 查找分类。</summary>
    public CategoryDto? FindById(string id)
    {
        using var cmd = Database.Connection.CreateCommand();
        cmd.CommandText = "SELECT id, name, color, icon, description, sort_order FROM categories WHERE id = $id LIMIT 1";
        cmd.Parameters.AddWithValue("$id", id);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadCategory(reader) : null;
    }

    /// <summary>分类总数（用于新建时的 sort_order）。</summary>
    public int Count()
    {
        using var cmd = Database.Connection.CreateCommand();
        cmd.CommandText = "SELECT COUNT(*) FROM categories";
        return Convert.ToInt32(cmd.ExecuteScalar());
    }

    /// <summary>插入分类。</summary>
    public void Insert(CategoryDto category)
    {
        using var cmd = Database.Connection.CreateCommand();
        cmd.CommandText = """
            INSERT INTO categories (id, name, color, icon, description, sort_order)
            VALUES ($id, $name, $color, $icon, $desc, $sort)
            """;
        cmd.Parameters.AddWithValue("$id", category.Id);
        cmd.Parameters.AddWithValue("$name", category.Name);
        cmd.Parameters.AddWithValue("$color", category.Color);
        cmd.Parameters.AddWithValue("$icon", category.Icon);
        cmd.Parameters.AddWithValue("$desc", category.Description);
        cmd.Parameters.AddWithValue("$sort", category.SortOrder);
        cmd.ExecuteNonQuery();
    }

    /// <summary>更新分类字段（仅更新传入的非 null 项）。</summary>
    public void Update(string id, string? name, string? color, string? icon, string? description)
    {
        var sets = new List<string>();
        using var cmd = Database.Connection.CreateCommand();
        if (name != null) { sets.Add("name = $name"); cmd.Parameters.AddWithValue("$name", name); }
        if (color != null) { sets.Add("color = $color"); cmd.Parameters.AddWithValue("$color", color); }
        if (icon != null) { sets.Add("icon = $icon"); cmd.Parameters.AddWithValue("$icon", icon); }
        if (description != null) { sets.Add("description = $desc"); cmd.Parameters.AddWithValue("$desc", description); }
        if (sets.Count == 0) return;
        cmd.CommandText = $"UPDATE categories SET {string.Join(", ", sets)} WHERE id = $id";
        cmd.Parameters.AddWithValue("$id", id);
        cmd.ExecuteNonQuery();
    }

    /// <summary>删除分类仅解除归属，不删事项。</summary>
    public void Delete(string id)
    {
        using var tx = Database.Connection.BeginTransaction();
        using (var delLinks = Database.Connection.CreateCommand())
        {
            delLinks.Transaction = tx;
            delLinks.CommandText = "DELETE FROM item_categories WHERE category_id = $id";
            delLinks.Parameters.AddWithValue("$id", id);
            delLinks.ExecuteNonQuery();
        }
        using (var delCat = Database.Connection.CreateCommand())
        {
            delCat.Transaction = tx;
            delCat.CommandText = "DELETE FROM categories WHERE id = $id";
            delCat.Parameters.AddWithValue("$id", id);
            delCat.ExecuteNonQuery();
        }
        tx.Commit();
    }

    /// <summary>按给定 id 顺序重写 sort_order。</summary>
    public void Reorder(IReadOnlyList<string> orderedIds)
    {
        using var tx = Database.Connection.BeginTransaction();
        for (int i = 0; i < orderedIds.Count; i++)
        {
            using var cmd = Database.Connection.CreateCommand();
            cmd.Transaction = tx;
            cmd.CommandText = "UPDATE categories SET sort_order = $sort WHERE id = $id";
            cmd.Parameters.AddWithValue("$sort", i);
            cmd.Parameters.AddWithValue("$id", orderedIds[i]);
            cmd.ExecuteNonQuery();
        }
        tx.Commit();
    }

    private static CategoryDto ReadCategory(SqliteDataReader reader) =>
        new()
        {
            Id = reader.GetString(0),
            Name = reader.GetString(1),
            Color = reader.GetString(2),
            Icon = reader.GetString(3),
            Description = reader.GetString(4),
            SortOrder = reader.GetInt32(5)
        };
}
