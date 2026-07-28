using System.Text.Json;
using SmartVault.Sidecar.Errors;

namespace SmartVault.Sidecar.JsonRpc;

/// <summary>
/// stdin/stdout 的 JSON-RPC 主循环。
/// 规则：stdout 仅承载协议消息；所有诊断日志输出到 stderr。
/// </summary>
public sealed class JsonRpcProtocol
{
    private readonly Dispatcher _dispatcher;

    public JsonRpcProtocol(Dispatcher dispatcher)
    {
        _dispatcher = dispatcher;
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

            await HandleLineAsync(line);
        }

        Console.Error.WriteLine("[sidecar] json-rpc loop ended");
    }

    private async Task HandleLineAsync(string line)
    {
        object? id = null;
        JsonRpcResponse response;
        try
        {
            var request = JsonSerializer.Deserialize<JsonRpcRequest>(line, JsonRpcOptions.Default);
            if (request == null)
            {
                await WriteAsync(JsonRpcResponse.Fail(null, "parse_error", "空请求"));
                return;
            }

            id = request.Id;
            var result = await _dispatcher.HandleAsync(request.Method, request.Params, CancellationToken.None);
            response = JsonRpcResponse.Ok(id, result);
        }
        catch (DomainException ex)
        {
            Console.Error.WriteLine($"[domain] {ex.Code}: {ex.Message}");
            response = JsonRpcResponse.Fail(id, ex.Code, ex.Message);
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine($"[error] {ex}");
            response = JsonRpcResponse.Fail(id, "internal", "内部错误");
        }

        await WriteAsync(response);
    }

    private static async Task WriteAsync(JsonRpcResponse response)
    {
        var json = JsonSerializer.Serialize(response, JsonRpcOptions.Default);
        await Console.Out.WriteLineAsync(json);
        await Console.Out.FlushAsync();
    }
}
