using System.Collections.Concurrent;
using System.Text.Json;
using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.JsonRpc;
using SmartVault.Sidecar.Models.Ai;
using SmartVault.Sidecar.Services;

namespace SmartVault.Sidecar.Handlers;

/// <summary>AI 智能体 IPC Handler：ai.*（内容美化 MVP）。</summary>
public sealed class AiHandler
{
    /// <summary>单条流式请求 60s 上限，避免长挂占用资源。</summary>
    private const int StreamTimeoutMs = 60_000;

    private readonly AiService _service;
    private readonly JsonRpcWriter _writer;

    /// <summary>requestId → 取消源，供 ai.beautify.cancel 中止进行中的流式请求。</summary>
    private readonly ConcurrentDictionary<string, CancellationTokenSource> _streams = new();

    public AiHandler(AiService service, JsonRpcWriter writer)
    {
        _service = service;
        _writer = writer;
    }

    /// <summary>
    /// 处理 AI 相关 JSON-RPC 方法。
    /// </summary>
    /// <param name="method">方法名。</param>
    /// <param name="p">请求 params（含主进程注入的 AI 凭据）。</param>
    /// <param name="ct">取消标记。</param>
    /// <returns>美化结果或取消结果。</returns>
    /// <remarks>
    /// ai.beautify — 流式润色，过程中发 ai.beautify.chunk 通知 {requestId, delta}，返回 {text, cancelled}；
    /// ai.beautify.cancel — 按 requestId 取消进行中的流式请求，返回 {ok}。
    /// </remarks>
    public async Task<object?> HandleAsync(string method, JsonElement? p, CancellationToken ct)
    {
        return method switch
        {
            "ai.beautify" => (object)await BeautifyAsync(HandlerParams.Parse<BeautifyRequest>(p)),
            "ai.beautify.cancel" => (object)Cancel(HandlerParams.Parse<CancelRequest>(p)),
            _ => throw new DomainException("method_not_found", $"未知方法: {method}")
        };
    }

    /// <summary>执行流式美化：注册取消源、按 token 推送通知、完成后返回最终文本与是否取消。</summary>
    private async Task<BeautifyResultDto> BeautifyAsync(BeautifyRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.RequestId))
        {
            throw new DomainException("invalid_params", "缺少 requestId");
        }
        if (string.IsNullOrWhiteSpace(req.BaseUrl)
            || string.IsNullOrWhiteSpace(req.ApiKey)
            || string.IsNullOrWhiteSpace(req.Model))
        {
            throw new DomainException("ai_not_configured", "未配置 AI");
        }

        // 主进程已做配置校验，此处为防御性兜底
        using var cts = new CancellationTokenSource(StreamTimeoutMs);
        _streams[req.RequestId] = cts;

        // 每个 token 回调：向主进程推送流式通知（requestId 关联）
        Task OnDelta(string delta) =>
            _writer.WriteNotificationAsync("ai.beautify.chunk", new { requestId = req.RequestId, delta });

        try
        {
            var text = await _service.BeautifyAsync(req, OnDelta, cts.Token).ConfigureAwait(false);
            return new BeautifyResultDto { Text = text, Cancelled = cts.IsCancellationRequested };
        }
        finally
        {
            if (_streams.TryRemove(req.RequestId, out var removed))
            {
                removed.Dispose();
            }
        }
    }

    /// <summary>取消指定流式请求（不存在则幂等返回成功）。</summary>
    private CancelResultDto Cancel(CancelRequest req)
    {
        if (!string.IsNullOrWhiteSpace(req.RequestId)
            && _streams.TryGetValue(req.RequestId, out var cts))
        {
            cts.Cancel();
        }
        return new CancelResultDto();
    }
}
