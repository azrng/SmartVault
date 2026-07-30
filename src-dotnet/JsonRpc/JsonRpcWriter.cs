using System.Text;
using System.Text.Json;

namespace SmartVault.Sidecar.JsonRpc;

/// <summary>
/// 线程安全的 stdout JSON-RPC 写入器：串行化「响应」与「通知」写入，
/// 避免流式通知与响应交错污染协议通道（规则：stdout 仅承载协议消息）。
/// 直接以 UTF-8 写 stdout 原始流，绕开 Console.Out（Windows 重定向 stdout 时
/// Console.OutputEncoding 可能不生效，导致中文被按系统代码页 GBK 输出而乱码）。
/// </summary>
public sealed class JsonRpcWriter
{
    private readonly SemaphoreSlim _gate = new(1, 1);

    // 显式 UTF-8（不带 BOM）写 stdout 原始流，保证编码与 Electron 端一致。
    private static readonly StreamWriter Stdout = new(
        Console.OpenStandardOutput(),
        new UTF8Encoding(encoderShouldEmitUTF8Identifier: false))
    {
        AutoFlush = false
    };

    /// <summary>写一条 JSON-RPC 响应（带 id，成功 result 或失败 error）。</summary>
    public async Task WriteResponseAsync(JsonRpcResponse response)
    {
        var json = JsonSerializer.Serialize(response, JsonRpcOptions.Default);
        await WriteLineAsync(json).ConfigureAwait(false);
    }

    /// <summary>
    /// 写一条 JSON-RPC 通知（无 id，服务端→客户端单向推送，用于流式 chunk 逐字回推）。
    /// </summary>
    /// <param name="method">通知方法名。</param>
    /// <param name="parameters">通知参数。</param>
    public async Task WriteNotificationAsync(string method, object? parameters)
    {
        var json = JsonSerializer.Serialize(new { method, @params = parameters }, JsonRpcOptions.Default);
        await WriteLineAsync(json).ConfigureAwait(false);
    }

    private async Task WriteLineAsync(string json)
    {
        await _gate.WaitAsync().ConfigureAwait(false);
        try
        {
            await Stdout.WriteLineAsync(json).ConfigureAwait(false);
            await Stdout.FlushAsync().ConfigureAwait(false);
        }
        finally
        {
            _gate.Release();
        }
    }
}

