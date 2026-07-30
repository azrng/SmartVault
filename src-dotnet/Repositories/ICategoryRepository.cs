using System.Data;
using SmartVault.Sidecar.Models;

namespace SmartVault.Sidecar.Repositories;

/// <summary>分类表数据访问契约（供 Service 依赖与测试替换）。</summary>
public interface ICategoryRepository
{
    List<CategoryDto> List();
    CategoryDto? FindById(string id);
    int Count();
    void Insert(CategoryDto category);
    void ReplaceAll(IEnumerable<CategoryDto> categories, IDbTransaction tx);
    void Update(string id, string? name, string? color, string? icon, string? description);
    void Reorder(IReadOnlyList<string> orderedIds);
    void Delete(string id);
}
