using System.Data;
using SmartVault.Sidecar.Models;

namespace SmartVault.Sidecar.Repositories;

/// <summary>标签表数据访问契约（供 Service 依赖与测试替换）。</summary>
public interface ITagRepository
{
    Task<List<TagDto>> List();
    Task<TagDto?> FindByName(string name);
    Task<int> Count();
    Task Insert(TagDto tag);
    Task ReplaceAll(IEnumerable<TagDto> tags, IDbTransaction tx);
    Task Update(string id, string? name, string? color);
    Task Reorder(IReadOnlyList<string> orderedIds);
    Task Delete(string id);
}
