using SmartVault.Sidecar.JsonRpc;
using SmartVault.Sidecar.Models;
using SmartVault.Sidecar.Services;

namespace SmartVault.Sidecar.Handlers;

/// <summary>分类域 IPC Handler：转发 category.* 到 CategoryService。</summary>
public sealed class CategoryHandler : IRpcRouteProvider
{
    private readonly CategoryService _service;
    private readonly IReadOnlyCollection<RpcRoute> _routes;

    public CategoryHandler(CategoryService service)
    {
        _service = service;
        _routes = new RpcRoute[]
        {
            RpcRoute.NoParams<List<CategoryDto>>("category.list", _ => _service.List()),
            RpcRoute.For<CreateCategoryRequest, CategoryDto>("category.create", (req, _) => _service.Create(req)),
            RpcRoute.For<UpdateCategoryRequest, CategoryDto>("category.update", (req, _) => _service.Update(req)),
            RpcRoute.For<IdRequest>("category.remove", async (req, _) => await _service.Delete(req.Id).ConfigureAwait(false)),
            RpcRoute.For<IdRequest, CategoryDetailDto>("category.detail", (req, _) => _service.GetDetail(req.Id)),
            RpcRoute.For<ReorderRequest>("category.reorder", async (req, _) => await _service.Reorder(req.OrderedIds).ConfigureAwait(false))
        };
    }

    public IReadOnlyCollection<RpcRoute> Routes => _routes;
}
