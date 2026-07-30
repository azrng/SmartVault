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
    public async Task<object?> HandleAsync(string method, JsonElement? p, CancellationToken ct)
    {
        switch (method)
        {
            case "category.list":
                return await _service.List().ConfigureAwait(false);
            case "category.create":
                return await _service.Create(HandlerParams.Parse<CreateCategoryRequest>(p)).ConfigureAwait(false);
            case "category.update":
                return await _service.Update(HandlerParams.Parse<UpdateCategoryRequest>(p)).ConfigureAwait(false);
            case "category.remove":
                await _service.Delete(HandlerParams.Parse<IdRequest>(p).Id).ConfigureAwait(false);
                return null;
            case "category.detail":
                return await _service.GetDetail(HandlerParams.Parse<IdRequest>(p).Id).ConfigureAwait(false);
            case "category.reorder":
                await _service.Reorder(HandlerParams.Parse<ReorderRequest>(p).OrderedIds).ConfigureAwait(false);
                return null;
            default:
                throw new DomainException("method_not_found", $"未知方法: {method}");
        }
    }
}
