using Microsoft.Data.Sqlite;
using SmartVault.Sidecar.Db;
using SmartVault.Sidecar.Models;

namespace SmartVault.Sidecar.Repositories;

/// <summary>标签表数据访问。</summary>
public sealed class TagRepository
{
    /// <summary>列出全部标签（按 sort_order，同序再按 name 兜底）。</summary>
    public List<TagDto> List()
    {
        var list = new List<TagDto>();
        using var cmd = Database.Connection.CreateCommand();
        cmd.CommandText = "SELECT id, name, color, sort_order FROM tags ORDER BY sort_order, name";
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            list.Add(ReadTag(reader));
        }
        return list;
    }

    /// <summary>按名称精确查找标签（用于同名校验）。</summary>
    public TagDto? FindByName(string name)
    {
        using var cmd = Database.Connection.CreateCommand();
        cmd.CommandText = "SELECT id, name, color, sort_order FROM tags WHERE name = $name LIMIT 1";
        cmd.Parameters.AddWithValue("$name", name);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadTag(reader) : null;
    }

    /// <summary>标签总数（用于新建时的 sort_order）。</summary>
    public int Count()
    {
        using var cmd = Database.Connection.CreateCommand();
        cmd.CommandText = "SELECT COUNT(*) FROM tags";
        return Convert.ToInt32(cmd.ExecuteScalar());
    }

    /// <summary>插入标签。</summary>
    public void Insert(TagDto tag)
    {
        using var cmd = Database.Connection.CreateCommand();
        cmd.CommandText = "INSERT INTO tags (id, name, color, sort_order) VALUES ($id, $name, $color, $sort)";
        cmd.Parameters.AddWithValue("$id", tag.Id);
        cmd.Parameters.AddWithValue("$name", tag.Name);
        cmd.Parameters.AddWithValue("$color", tag.Color);
        cmd.Parameters.AddWithValue("$sort", tag.SortOrder);
        cmd.ExecuteNonQuery();
    }

    /// <summary>更新标签名称和/或颜色。</summary>
    public void Update(string id, string? name, string? color)
    {
        var sets = new List<string>();
        using var cmd = Database.Connection.CreateCommand();
        if (name != null)
        {
            sets.Add("name = $name");
            cmd.Parameters.AddWithValue("$name", name);
        }
        if (color != null)
        {
            sets.Add("color = $color");
            cmd.Parameters.AddWithValue("$color", color);
        }
        if (sets.Count == 0)
        {
            return;
        }
        cmd.CommandText = $"UPDATE tags SET {string.Join(", ", sets)} WHERE id = $id";
        cmd.Parameters.AddWithValue("$id", id);
        cmd.ExecuteNonQuery();
    }

    /// <summary>按给定 id 顺序重写 sort_order。</summary>
    public void Reorder(IReadOnlyList<string> orderedIds)
    {
        using var tx = Database.Connection.BeginTransaction();
        for (int i = 0; i < orderedIds.Count; i++)
        {
            using var cmd = Database.Connection.CreateCommand();
            cmd.Transaction = tx;
            cmd.CommandText = "UPDATE tags SET sort_order = $sort WHERE id = $id";
            cmd.Parameters.AddWithValue("$sort", i);
            cmd.Parameters.AddWithValue("$id", orderedIds[i]);
            cmd.ExecuteNonQuery();
        }
        tx.Commit();
    }

    /// <summary>删除标签并清理 item_tags 关联（事务）。</summary>
    public void Delete(string id)
    {
        using var tx = Database.Connection.BeginTransaction();
        using (var delLinks = Database.Connection.CreateCommand())
        {
            delLinks.Transaction = tx;
            delLinks.CommandText = "DELETE FROM item_tags WHERE tag_id = $id";
            delLinks.Parameters.AddWithValue("$id", id);
            delLinks.ExecuteNonQuery();
        }
        using (var delTag = Database.Connection.CreateCommand())
        {
            delTag.Transaction = tx;
            delTag.CommandText = "DELETE FROM tags WHERE id = $id";
            delTag.Parameters.AddWithValue("$id", id);
            delTag.ExecuteNonQuery();
        }
        tx.Commit();
    }

    private static TagDto ReadTag(SqliteDataReader reader) =>
        new()
        {
            Id = reader.GetString(0),
            Name = reader.GetString(1),
            Color = reader.GetString(2),
            SortOrder = reader.GetInt32(3)
        };
}
