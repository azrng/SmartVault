using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.Models;
using SmartVault.Sidecar.Repositories;

namespace SmartVault.Sidecar.Services;

/// <summary>分类业务服务：增删改与详情聚合（全异步）。</summary>
public sealed class CategoryService
{
    private readonly ICategoryRepository _categories;
    private readonly IItemRepository _items;
    private readonly ITagRepository _tags;

    public CategoryService(ICategoryRepository categories, IItemRepository items, ITagRepository tags)
    {
        _categories = categories;
        _items = items;
        _tags = tags;
    }

    /// <summary>列出全部分类（按 sort_order）。</summary>
    public Task<List<CategoryDto>> List() => _categories.List();

    /// <summary>创建分类；名称必填，默认图标与颜色。</summary>
    public async Task<CategoryDto> Create(CreateCategoryRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
        {
            throw new DomainException("invalid", "名称不能为空");
        }

        var category = new CategoryDto
        {
            Id = $"cat_{Guid.NewGuid():N}",
            Name = request.Name.Trim(),
            Color = string.IsNullOrEmpty(request.Color) ? "#2563eb" : request.Color,
            Icon = string.IsNullOrEmpty(request.Icon) ? "📂" : request.Icon,
            Description = request.Description ?? string.Empty,
            SortOrder = await _categories.Count().ConfigureAwait(false)
        };
        await _categories.Insert(category).ConfigureAwait(false);
        return category;
    }

    /// <summary>更新分类名称、颜色、图标或描述。</summary>
    public async Task<CategoryDto> Update(UpdateCategoryRequest request)
    {
        _ = await _categories.FindById(request.Id).ConfigureAwait(false)
            ?? throw new DomainException("not_found", "分类不存在");
        await _categories.Update(request.Id, request.Name, request.Color, request.Icon, request.Description).ConfigureAwait(false);
        return (await _categories.FindById(request.Id).ConfigureAwait(false))!;
    }

    /// <summary>删除分类，仅解除事项归属，不删除事项本身。</summary>
    public Task Delete(string id) => _categories.Delete(id);

    /// <summary>按给定 id 顺序重排分类。</summary>
    public Task Reorder(List<string> orderedIds) => _categories.Reorder(orderedIds);

    /// <summary>聚合：分类 + 其下未归档事项 + 用到的标签（用于二次筛选）。</summary>
    public async Task<CategoryDetailDto> GetDetail(string id)
    {
        var category = await _categories.FindById(id).ConfigureAwait(false)
            ?? throw new DomainException("not_found", "分类不存在");

        // 分类详情限制单页规模，避免超大分类一次拉爆
        var page = await _items.List(new ItemListQuery
        {
            CategoryId = id,
            ArchiveScope = "active",
            Limit = 200,
            Offset = 0,
            SortBy = "created"
        }).ConfigureAwait(false);
        var usedTagIds = page.Items.SelectMany(i => i.TagIds).Distinct().ToHashSet();
        var tags = (await _tags.List().ConfigureAwait(false)).Where(t => usedTagIds.Contains(t.Id)).ToList();

        return new CategoryDetailDto { Category = category, Items = page.Items, Tags = tags };
    }
}
