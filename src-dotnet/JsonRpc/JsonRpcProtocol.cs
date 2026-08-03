using System.Text.Json;
using Azrng.Core.Extension;
using Azrng.Core.Helpers;
using SmartVault.Sidecar.Errors;

namespace SmartVault.Sidecar.JsonRpc;

/// <summary>
/// stdin/stdout 的 JSON-RPC 主循环。
/// 规则：stdout 仅承载协议消息；所有诊断日志输出到 stderr。
/// 流式方法（ai.agent 等）后台 detach 处理，避免长任务阻塞主循环导致读不到取消命令。
/// </summary>
public sealed class JsonRpcProtocol
{
    private readonly Dispatcher _dispatcher;
    private readonly JsonRpcWriter _writer;

    public JsonRpcProtocol(Dispatcher dispatcher, JsonRpcWriter writer)
    {
        _dispatcher = dispatcher;
        _writer = writer;
    }

    /// <summary>
    /// 启动 stdin/stdout JSON-RPC 主循环，直到 stdin 关闭或取消。
    /// </summary>
    /// <param name="cancellationToken">取消标记。</param>
    public async Task RunAsync(CancellationToken cancellationToken)
    {
        Console.Error.WriteLine("[sidecar] json-rpc loop ready");

        using var reader = Console.In;
        string? line;
        while (!cancellationToken.IsCancellationRequested)
        {
            line = await reader.ReadLineAsync(cancellationToken);
            if (line == null)
            {
                // stdin 关闭，退出
                break;
            }
            if (string.IsNullOrWhiteSpace(line))
            {
                continue;
            }

            await HandleLineAsync(line, cancellationToken);
        }

        Console.Error.WriteLine("[sidecar] json-rpc loop ended");
    }

    private async Task HandleLineAsync(string line, CancellationToken cancellationToken)
    {
        // 先解析一次，按是否流式决定是否 detach；非流式仍顺序 await，行为与旧版一致
        JsonRpcRequest? request;
        try
        {
            request = JsonSerializer.Deserialize<JsonRpcRequest>(line, JsonRpcOptions.Default);
        }
        catch (Exception)
        {
            await _writer.WriteResponseAsync(JsonRpcResponse.Fail(null, "parse_error", "无法解析请求")).ConfigureAwait(false);
            return;
        }
        if (request == null)
        {
            await _writer.WriteResponseAsync(JsonRpcResponse.Fail(null, "parse_error", "空请求")).ConfigureAwait(false);
            return;
        }

        if (_dispatcher.IsStreaming(request.Method))
        {
            // 流式方法：后台处理，自身写响应 / 通知，不阻塞主循环
            _ = HandleRequestAsync(request, cancellationToken).ContinueWith(
                t => Console.Error.WriteLine($"[sidecar] 流式任务异常: {t.Exception}"),
                TaskContinuationOptions.OnlyOnFaulted);
        }
        else
        {
            await HandleRequestAsync(request, cancellationToken).ConfigureAwait(false);
        }
    }

    private async Task HandleRequestAsync(JsonRpcRequest request, CancellationToken cancellationToken)
    {
        object? id = request.Id;
        JsonRpcResponse response;
        try
        {
            var result = await _dispatcher.HandleAsync(request.Method, request.Params, cancellationToken).ConfigureAwait(false);
            response = JsonRpcResponse.Ok(id, result);
        }
        catch (DomainException ex)
        {
            Console.Error.WriteLine($"[domain] {ex.Code}: {ex.Message}");
            response = JsonRpcResponse.Fail(id, ex.Code, ex.Message);
        }
        catch (Exception ex)
        {
            LocalLogHelper.LogError(ex.GetExceptionAndStack());
            Console.Error.WriteLine($"[error] {ex}");
            response = JsonRpcResponse.Fail(id, "internal", "内部错误");
        }

        await _writer.WriteResponseAsync(response).ConfigureAwait(false);
    }
}
