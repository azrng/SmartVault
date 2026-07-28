using Microsoft.Data.Sqlite;
using SmartVault.Sidecar.Db;
using SmartVault.Sidecar.Models;

namespace SmartVault.Sidecar.Repositories;

/// <summary>标签表数据访问。</summary>
public sealed class TagRepository
{
    /// <summary>列出全部标签（按名称排序）。</summary>
    public List<TagDto> List()
    {
        var list = new List<TagDto>();
        using var cmd = Database.Connection.CreateCommand();
        cmd.CommandText = "SELECT id, name, color FROM tags ORDER BY name";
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
        cmd.CommandText = "SELECT id, name, color FROM tags WHERE name = $name LIMIT 1";
        cmd.Parameters.AddWithValue("$name", name);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadTag(reader) : null;
    }

    /// <summary>插入标签。</summary>
    public void Insert(TagDto tag)
    {
        using var cmd = Database.Connection.CreateCommand();
        cmd.CommandText = "INSERT INTO tags (id, name, color) VALUES ($id, $name, $color)";
        cmd.Parameters.AddWithValue("$id", tag.Id);
        cmd.Parameters.AddWithValue("$name", tag.Name);
        cmd.Parameters.AddWithValue("$color", tag.Color);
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
            Color = reader.GetString(2)
        };
}
