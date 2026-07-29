using System.Text.Json;
using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.Models;
using SmartVault.Sidecar.Services;

namespace SmartVault.Sidecar.Handlers;

/// <summary>分类域 IPC Handler：转发 category.* 到 CategoryService。</summary>
public sealed class CategoryHandler
{
    private readonly CategoryService _service;

    public CategoryHandler(CategoryService service)
    {
        _service = service;
    }

    /// <summary>
    /// 处理分类相关 JSON-RPC 方法。
    /// </summary>
    /// <param name="method">方法名，如 category.list / category.detail。</param>
    /// <param name="p">请求 params。</param>
    /// <param name="ct">取消标记。</param>
    /// <returns>业务结果；category.remove 无 result。</returns>
    /// <remarks>
    /// category.list — 列出分类，返回 CategoryDto[]；
    /// category.create — 创建，params=CreateCategoryRequest，返回 CategoryDto；
    /// category.update — 更新，params=UpdateCategoryRequest，返回 CategoryDto；
    /// category.remove — 删除分类仅解绑事项，params=IdRequest，无 result；
    /// category.detail — 聚合分类下事项与标签，params=IdRequest，返回 CategoryDetailDto。
    /// </remarks>
    public Task<object?> HandleAsync(string method, JsonElement? p, CancellationToken ct)
    {
        object? result;
        switch (method)
        {
            case "category.list":
                result = _service.List();
                break;
            case "category.create":
                result = _service.Create(HandlerParams.Parse<CreateCategoryRequest>(p));
                break;
            case "category.update":
                result = _service.Update(HandlerParams.Parse<UpdateCategoryRequest>(p));
                break;
            case "category.remove":
                _service.Delete(HandlerParams.Parse<IdRequest>(p).Id);
                result = null;
                break;
            case "category.detail":
                result = _service.GetDetail(HandlerParams.Parse<IdRequest>(p).Id);
                break;
            case "category.reorder":
                _service.Reorder(HandlerParams.Parse<ReorderRequest>(p).OrderedIds);
                result = null;
                break;
            default:
                throw new DomainException("method_not_found", $"未知方法: {method}");
        }

        return Task.FromResult<object?>(result);
    }
}
