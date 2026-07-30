using System.Data;
using SmartVault.Sidecar.Models;

namespace SmartVault.Sidecar.Repositories;

/// <summary>标签表数据访问契约（供 Service 依赖与测试替换）。</summary>
public interface ITagRepository
{
    List<TagDto> List();
    TagDto? FindByName(string name);
    int Count();
    void Insert(TagDto tag);
    void ReplaceAll(IEnumerable<TagDto> tags, IDbTransaction tx);
    void Update(string id, string? name, string? color);
    void Reorder(IReadOnlyList<string> orderedIds);
    void Delete(string id);
}
