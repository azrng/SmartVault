using System.Collections.Concurrent;
using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.JsonRpc;
using SmartVault.Sidecar.Models.Agent;
using SmartVault.Sidecar.Models.Ai;
using SmartVault.Sidecar.Services;

namespace SmartVault.Sidecar.Handlers;

/// <summary>AI 智能体 IPC Handler：ai.*（智匣对话 Agent + 配置测试）。</summary>
public sealed class AiHandler : IRpcRouteProvider
{
    /// <summary>单条流式请求 240s 上限，避免长挂占用资源；超时向前端发提示。</summary>
    private const int StreamTimeoutMs = 240_000;

    private readonly AiAgentService _agent;
    private readonly JsonRpcWriter _writer;
    private readonly IReadOnlyCollection<RpcRoute> _routes;

    /// <summary>requestId → 取消状态，供 cancel 中止进行中的流式请求。</summary>
    private readonly ConcurrentDictionary<string, StreamCancellation> _streams = new();

    private sealed class StreamCancellation : IDisposable
    {
        public CancellationTokenSource User { get; } = new();
        public CancellationTokenSource Idle { get; } = new();

        public void Cancel(string reason)
        {
            try
            {
                if (string.Equals(reason, "idle", StringComparison.OrdinalIgnoreCase))
                {
                    Idle.Cancel();
                    return;
                }

                User.Cancel();
            }
            catch (ObjectDisposedException)
            {
                // 流刚结束时取消请求可能与资源清理交错，按幂等取消处理。
            }
        }

        public void Dispose()
        {
            User.Dispose();
            Idle.Dispose();
        }
    }

    public AiHandler(AiAgentService agent, JsonRpcWriter writer)
    {
        _agent = agent;
        _writer = writer;
        _routes = new RpcRoute[]
        {
            RpcRoute.For<AgentRequest, AgentResultDto>("ai.agent", AgentAsync, streaming: true),
            RpcRoute.For<CancelRequest, CancelResultDto>("ai.agent.cancel", (req, _) => Task.FromResult(Cancel(req))),
            RpcRoute.For<AgentResetRequest, object>("ai.agent.reset", (req, _) => Task.FromResult(ResetAgent(req))),
            RpcRoute.For<AgentApproveRequest, object>("ai.agent.approve", (req, _) => Task.FromResult(Approve(req))),
            RpcRoute.For<AgentRequest, object>("ai.test", (req, _) => TestAsync(req))
        };
    }

    public IReadOnlyCollection<RpcRoute> Routes => _routes;

    /// <summary>测试 AI 连接：委托服务层验证可达性与鉴权。</summary>
    private Task<object> TestAsync(AgentRequest req) => _agent.TestConnectionAsync(req);

    /// <summary>执行一轮智匣对话：注册取消源、流式分发 chunk/tool 事件、完成后返回最终文本与会话。</summary>
    private async Task<AgentResultDto> AgentAsync(AgentRequest req, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.RequestId))
        {
            throw new DomainException("invalid_params", "缺少 requestId");
        }
        if (string.IsNullOrWhiteSpace(req.Message))
        {
            throw new DomainException("invalid_params", "缺少消息");
        }
        if (string.IsNullOrWhiteSpace(req.BaseUrl)
            || string.IsNullOrWhiteSpace(req.ApiKey)
            || string.IsNullOrWhiteSpace(req.Model))
        {
            throw new DomainException("ai_not_configured", "未配置 AI");
        }

        // 总时长、用户停止与空闲超时独立建模，服务层据此返回正确的用户可见结果。
        using var timeoutCts = new CancellationTokenSource(StreamTimeoutMs);
        var cancellation = new StreamCancellation();
        if (!_streams.TryAdd(req.RequestId, cancellation))
        {
            cancellation.Dispose();
            throw new DomainException("request_conflict", "请求正在处理中");
        }
        using var linked = CancellationTokenSource.CreateLinkedTokenSource(
            ct,
            timeoutCts.Token,
            cancellation.User.Token,
            cancellation.Idle.Token);

        Task OnEvent(AgentEvent e) =>
            _writer.WriteNotificationAsync("ai.agent.event", new
            {
                requestId = req.RequestId,
                @event = e.Event,
                sessionId = e.SessionId,
                componentId = e.ComponentId,
                componentType = e.ComponentType,
                content = e.Content,
                components = e.Components,
                callId = e.CallId,
                name = e.Name,
                args = e.Args,
                result = e.Result,
                code = e.Code,
                message = e.Message
            });

        // 写工具请求审批：通知前端弹窗，等待用户裁决（ai.agent.approve）
        Task OnApproval(AgentApprovalRequest ar) =>
            _writer.WriteNotificationAsync("ai.agent.approval", new
            {
                requestId = req.RequestId,
                approvalId = ar.ApprovalId,
                tool = ar.Tool,
                summary = ar.Summary
            });

        try
        {
            return await _agent.RunAsync(
                req,
                OnEvent,
                OnApproval,
                linked.Token,
                timeoutCts.Token,
                cancellation.Idle.Token).ConfigureAwait(false);
        }
        finally
        {
            if (_streams.TryGetValue(req.RequestId, out var current)
                && ReferenceEquals(current, cancellation))
            {
                _streams.TryRemove(req.RequestId, out _);
            }
            cancellation.Dispose();
        }
    }

    /// <summary>取消指定流式请求（不存在则幂等返回成功）。</summary>
    private CancelResultDto Cancel(CancelRequest req)
    {
        if (!string.IsNullOrWhiteSpace(req.RequestId)
            && _streams.TryGetValue(req.RequestId, out var cancellation))
        {
            cancellation.Cancel(req.Reason ?? "user");
        }
        return new CancelResultDto();
    }

    /// <summary>清空某智匣会话的内存上下文。</summary>
    private object ResetAgent(AgentResetRequest req)
    {
        _agent.Reset(req.SessionId);
        return new { ok = true };
    }

    /// <summary>用户对写工具审批做出裁决，唤醒挂起的工具。</summary>
    private object Approve(AgentApproveRequest req)
    {
        _agent.ResolveApproval(req.RequestId, req.ApprovalId, req.Approved);
        return new { ok = true };
    }
}
