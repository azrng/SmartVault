using System.Text.Json;
using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.Models;
using SmartVault.Sidecar.Services;

namespace SmartVault.Sidecar.Handlers;

/// <summary>标签域 IPC Handler：转发 tag.* 到 TagService。</summary>
public sealed class TagHandler
{
    private readonly TagService _service;

    public TagHandler(TagService service)
    {
        _service = service;
    }

    /// <summary>
    /// 处理标签相关 JSON-RPC 方法。
    /// </summary>
    /// <param name="method">方法名，如 tag.list / tag.create。</param>
    /// <param name="p">请求 params。</param>
    /// <param name="ct">取消标记。</param>
    /// <returns>业务结果；tag.remove 无 result。</returns>
    /// <remarks>
    /// tag.list — 列出全部标签，返回 TagDto[]；
    /// tag.create — 创建，params=CreateTagRequest，返回 TagDto；同名冲突 code=conflict；
    /// tag.update — 更新名称/颜色，params=UpdateTagRequest，返回 TagDto；
    /// tag.remove — 删除标签并解除事项关联，params=IdRequest，无 result。
    /// </remarks>
    public Task<object?> HandleAsync(string method, JsonElement? p, CancellationToken ct)
    {
        object? result;
        switch (method)
        {
            case "tag.list":
                result = _service.List();
                break;
            case "tag.create":
                result = _service.Create(HandlerParams.Parse<CreateTagRequest>(p));
                break;
            case "tag.update":
                result = _service.Update(HandlerParams.Parse<UpdateTagRequest>(p));
                break;
            case "tag.remove":
                _service.Delete(HandlerParams.Parse<IdRequest>(p).Id);
                result = null;
                break;
            case "tag.reorder":
                _service.Reorder(HandlerParams.Parse<ReorderRequest>(p).OrderedIds);
                result = null;
                break;
            default:
                throw new DomainException("method_not_found", $"未知方法: {method}");
        }

        return Task.FromResult<object?>(result);
    }
}
