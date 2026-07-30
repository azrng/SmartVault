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
    private readonly DataHandler _data;
    private readonly SyncHandler _sync;
    private readonly AiHandler _ai;

    public Dispatcher(
        ItemHandler items,
        TagHandler tags,
        CategoryHandler categories,
        DataHandler data,
        SyncHandler sync,
        AiHandler ai)
    {
        _items = items;
        _tags = tags;
        _categories = categories;
        _data = data;
        _sync = sync;
        _ai = ai;
    }

    /// <summary>
    /// 按 method 前缀分发到对应 Handler。
    /// </summary>
    /// <param name="method">完整 JSON-RPC method。</param>
    /// <param name="p">请求 params。</param>
    /// <param name="ct">取消标记。</param>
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
        if (method.StartsWith("data.") || method.StartsWith("stats."))
        {
            return _data.HandleAsync(method, p, ct);
        }
        if (method.StartsWith("sync."))
        {
            return _sync.HandleAsync(method, p, ct);
        }
        if (method.StartsWith("ai."))
        {
            return _ai.HandleAsync(method, p, ct);
        }
        throw new DomainException("method_not_found", $"未知方法: {method}");
    }

    /// <summary>是否为流式方法（需在主循环中 detach 处理，避免阻塞读不到取消命令）。</summary>
    public bool IsStreaming(string method) => method == "ai.beautify" || method == "ai.agent";
}
