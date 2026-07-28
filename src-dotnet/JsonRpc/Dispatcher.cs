using System.Text.Json;
using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.Handlers;

namespace SmartVault.Sidecar.JsonRpc;

/// <summary>按方法前缀路由到对应域 handler。</summary>
public sealed class Dispatcher
{
    private readonly ItemHandler _items;
    private readonly TagHandler _tags;
    private readonly CategoryHandler _categories;

    public Dispatcher(ItemHandler items, TagHandler tags, CategoryHandler categories)
    {
        _items = items;
        _tags = tags;
        _categories = categories;
    }

    public Task<object?> HandleAsync(string method, JsonElement? p, CancellationToken ct)
    {
        if (method.StartsWith("item."))
        {
            return _items.HandleAsync(method, p, ct);
        }
        if (method.StartsWith("tag."))
        {
            return _tags.HandleAsync(method, p, ct);
        }
        if (method.StartsWith("category."))
        {
            return _categories.HandleAsync(method, p, ct);
        }
        throw new DomainException("method_not_found", $"未知方法: {method}");
    }
}
