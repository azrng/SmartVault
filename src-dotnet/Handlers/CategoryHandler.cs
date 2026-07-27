using System.Text.Json;
using MyTask.Sidecar.Errors;
using MyTask.Sidecar.Models;
using MyTask.Sidecar.Services;

namespace MyTask.Sidecar.Handlers;

public sealed class CategoryHandler
{
    private readonly CategoryService _service;

    public CategoryHandler(CategoryService service)
    {
        _service = service;
    }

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
            default:
                throw new DomainException("method_not_found", $"未知方法: {method}");
        }

        return Task.FromResult<object?>(result);
    }
}
