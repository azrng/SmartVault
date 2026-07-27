using System.Text.Json;
using MyTask.Sidecar.Errors;
using MyTask.Sidecar.Models;
using MyTask.Sidecar.Services;

namespace MyTask.Sidecar.Handlers;

public sealed class TagHandler
{
    private readonly TagService _service;

    public TagHandler(TagService service)
    {
        _service = service;
    }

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
            default:
                throw new DomainException("method_not_found", $"未知方法: {method}");
        }

        return Task.FromResult<object?>(result);
    }
}
