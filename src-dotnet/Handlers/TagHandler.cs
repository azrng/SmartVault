using SmartVault.Sidecar.JsonRpc;
using SmartVault.Sidecar.Models;
using SmartVault.Sidecar.Services;

namespace SmartVault.Sidecar.Handlers;

/// <summary>标签域 IPC Handler：转发 tag.* 到 TagService。</summary>
public sealed class TagHandler : IRpcRouteProvider
{
    private readonly TagService _service;
    private readonly IReadOnlyCollection<RpcRoute> _routes;

    public TagHandler(TagService service)
    {
        _service = service;
        _routes = new RpcRoute[]
        {
            RpcRoute.NoParams<List<TagDto>>("tag.list", _ => _service.List()),
            RpcRoute.For<CreateTagRequest, TagDto>("tag.create", (req, _) => _service.Create(req)),
            RpcRoute.For<UpdateTagRequest, TagDto>("tag.update", (req, _) => _service.Update(req)),
            RpcRoute.For<IdRequest>("tag.remove", async (req, _) => await _service.Delete(req.Id).ConfigureAwait(false)),
            RpcRoute.For<ReorderRequest>("tag.reorder", async (req, _) => await _service.Reorder(req.OrderedIds).ConfigureAwait(false))
        };
    }

    public IReadOnlyCollection<RpcRoute> Routes => _routes;
}
