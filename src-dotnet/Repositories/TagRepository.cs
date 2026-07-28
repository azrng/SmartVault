using Microsoft.Data.Sqlite;
using SmartVault.Sidecar.Db;
using SmartVault.Sidecar.Models;

namespace SmartVault.Sidecar.Repositories;

public sealed class TagRepository
{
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

    public TagDto? FindByName(string name)
    {
        using var cmd = Database.Connection.CreateCommand();
        cmd.CommandText = "SELECT id, name, color FROM tags WHERE name = $name LIMIT 1";
        cmd.Parameters.AddWithValue("$name", name);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadTag(reader) : null;
    }

    public void Insert(TagDto tag)
    {
        using var cmd = Database.Connection.CreateCommand();
        cmd.CommandText = "INSERT INTO tags (id, name, color) VALUES ($id, $name, $color)";
        cmd.Parameters.AddWithValue("$id", tag.Id);
        cmd.Parameters.AddWithValue("$name", tag.Name);
        cmd.Parameters.AddWithValue("$color", tag.Color);
        cmd.ExecuteNonQuery();
    }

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
