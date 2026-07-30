using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.Models;
using SmartVault.Sidecar.Repositories;

namespace SmartVault.Sidecar.Services;

/// <summary>标签业务服务：同名校验与增删改。</summary>
public sealed class TagService
{
    private readonly ITagRepository _tags;

    public TagService(ITagRepository tags)
    {
        _tags = tags;
    }

    /// <summary>列出全部标签（按名称排序）。</summary>
    public List<TagDto> List() => _tags.List();

    /// <summary>创建标签；名称必填且唯一。</summary>
    public TagDto Create(CreateTagRequest request)
    {
        var name = request.Name.Trim();
        if (name.Length == 0)
        {
            throw new DomainException("invalid", "名称不能为空");
        }
        if (_tags.FindByName(name) != null)
        {
            throw new DomainException("conflict", "标签名已存在");
        }

        var tag = new TagDto
        {
            Id = $"tag_{Guid.NewGuid():N}",
            Name = name,
            Color = string.IsNullOrEmpty(request.Color) ? "#64748b" : request.Color,
            SortOrder = _tags.Count()
        };
        _tags.Insert(tag);
        return tag;
    }

    /// <summary>更新标签名称或颜色；改名时仍校验唯一。</summary>
    public TagDto Update(UpdateTagRequest request)
    {
        var existing = _tags.List().FirstOrDefault(t => t.Id == request.Id)
            ?? throw new DomainException("not_found", "标签不存在");

        var newName = request.Name?.Trim();
        if (!string.IsNullOrEmpty(newName) && newName != existing.Name && _tags.FindByName(newName) != null)
        {
            throw new DomainException("conflict", "标签名已存在");
        }

        _tags.Update(request.Id, request.Name, request.Color);
        return _tags.List().First(t => t.Id == request.Id);
    }

    /// <summary>删除标签，并解除所有事项上的该标签关联。</summary>
    public void Delete(string id)
    {
        _tags.Delete(id);
    }

    /// <summary>按给定 id 顺序重排标签。</summary>
    public void Reorder(List<string> orderedIds)
    {
        _tags.Reorder(orderedIds);
    }
}
