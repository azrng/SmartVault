using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.Models;
using SmartVault.Sidecar.Repositories;

namespace SmartVault.Sidecar.Services;

public sealed class TagService
{
    private readonly TagRepository _tags;

    public TagService(TagRepository tags)
    {
        _tags = tags;
    }

    public List<TagDto> List() => _tags.List();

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
            Color = string.IsNullOrEmpty(request.Color) ? "#64748b" : request.Color
        };
        _tags.Insert(tag);
        return tag;
    }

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

    public void Delete(string id)
    {
        _tags.Delete(id);
    }
}
