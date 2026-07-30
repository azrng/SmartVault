using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.Models;
using SmartVault.Sidecar.Repositories;

namespace SmartVault.Sidecar.Services;

/// <summary>标签业务服务：同名校验与增删改（全异步）。</summary>
public sealed class TagService
{
    private readonly ITagRepository _tags;

    public TagService(ITagRepository tags)
    {
        _tags = tags;
    }

    /// <summary>列出全部标签（按名称排序）。</summary>
    public Task<List<TagDto>> List() => _tags.List();

    /// <summary>创建标签；名称必填且唯一。</summary>
    public async Task<TagDto> Create(CreateTagRequest request)
    {
        var name = request.Name.Trim();
        if (name.Length == 0)
        {
            throw new DomainException("invalid", "名称不能为空");
        }
        if (await _tags.FindByName(name).ConfigureAwait(false) != null)
        {
            throw new DomainException("conflict", "标签名已存在");
        }

        var tag = new TagDto
        {
            Id = $"tag_{Guid.NewGuid():N}",
            Name = name,
            Color = string.IsNullOrEmpty(request.Color) ? "#64748b" : request.Color,
            SortOrder = await _tags.Count().ConfigureAwait(false)
        };
        await _tags.Insert(tag).ConfigureAwait(false);
        return tag;
    }

    /// <summary>更新标签名称或颜色；改名时仍校验唯一。</summary>
    public async Task<TagDto> Update(UpdateTagRequest request)
    {
        var existing = (await _tags.List().ConfigureAwait(false)).FirstOrDefault(t => t.Id == request.Id)
            ?? throw new DomainException("not_found", "标签不存在");

        var newName = request.Name?.Trim();
        if (!string.IsNullOrEmpty(newName) && newName != existing.Name
            && await _tags.FindByName(newName).ConfigureAwait(false) != null)
        {
            throw new DomainException("conflict", "标签名已存在");
        }

        await _tags.Update(request.Id, request.Name, request.Color).ConfigureAwait(false);
        return (await _tags.List().ConfigureAwait(false)).First(t => t.Id == request.Id);
    }

    /// <summary>删除标签，并解除所有事项上的该标签关联。</summary>
    public Task Delete(string id) => _tags.Delete(id);

    /// <summary>按给定 id 顺序重排标签。</summary>
    public Task Reorder(List<string> orderedIds) => _tags.Reorder(orderedIds);
}
