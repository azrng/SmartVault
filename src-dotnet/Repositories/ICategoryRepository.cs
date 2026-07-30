using System.Data;
using SmartVault.Sidecar.Models;

namespace SmartVault.Sidecar.Repositories;

/// <summary>分类表数据访问契约（供 Service 依赖与测试替换）。</summary>
public interface ICategoryRepository
{
    Task<List<CategoryDto>> List();
    Task<CategoryDto?> FindById(string id);
    Task<int> Count();
    Task Insert(CategoryDto category);
    Task ReplaceAll(IEnumerable<CategoryDto> categories, IDbTransaction tx);
    Task Update(string id, string? name, string? color, string? icon, string? description);
    Task Reorder(IReadOnlyList<string> orderedIds);
    Task Delete(string id);
}
