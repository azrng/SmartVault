using System.ClientModel;
using System.Collections.Concurrent;
using System.Text.Json;
using Microsoft.Extensions.AI;
using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.Integrations;
using SmartVault.Sidecar.JsonRpc;
using SmartVault.Sidecar.Models.Agent;
using SmartVault.Sidecar.Models.Ai;
using SmartVault.Sidecar.Services;

namespace SmartVault.Sidecar.Handlers;

/// <summary>AI 智能体 IPC Handler：ai.*（智匣对话 Agent + 配置测试）。</summary>
public sealed class AiHandler
{
    /// <summary>单条流式请求 60s 上限，避免长挂占用资源。</summary>
    private const int StreamTimeoutMs = 60_000;

    /// <summary>测试连接超时，避免慢网络卡住设置页。</summary>
    private const int TestTimeoutMs = 15_000;

    private readonly AiAgentService _agent;
    private readonly OpenAiClient _client;
    private readonly JsonRpcWriter _writer;

    /// <summary>requestId → 取消源，供 cancel 中止进行中的流式请求。</summary>
    private readonly ConcurrentDictionary<string, CancellationTokenSource> _streams = new();

    public AiHandler(AiAgentService agent, OpenAiClient client, JsonRpcWriter writer)
    {
        _agent = agent;
        _client = client;
        _writer = writer;
    }

    /// <summary>
    /// 处理 AI 相关 JSON-RPC 方法。
    /// </summary>
    /// <param name="method">方法名。</param>
    /// <param name="p">请求 params（含主进程注入的 AI 凭据）。</param>
    /// <param name="ct">取消标记。</param>
    /// <returns>对话结果、取消结果、测试结果或重置结果。</returns>
    /// <remarks>
    /// ai.agent.cancel — 按 requestId 取消进行中的流式请求；
    /// ai.agent — 对话式事项管理，过程中发 ai.agent.event 通知（chunk / tool 调用 / tool 结果）；
    /// ai.agent.reset — 清空某会话内存上下文；
    /// ai.agent.approve — 写工具审批裁决；
    /// ai.test — 测试连接是否可达、鉴权是否有效（非流式，短超时）。
    /// </remarks>
    public async Task<object?> HandleAsync(string method, JsonElement? p, CancellationToken ct)
    {
        return method switch
        {
            "ai.agent" => (object)await AgentAsync(HandlerParams.Parse<AgentRequest>(p)),
            "ai.agent.cancel" => (object)Cancel(HandlerParams.Parse<CancelRequest>(p)),
            "ai.agent.reset" => (object)ResetAgent(HandlerParams.Parse<AgentResetRequest>(p)),
            "ai.agent.approve" => (object)Approve(HandlerParams.Parse<AgentApproveRequest>(p)),
            "ai.test" => (object)await TestAsync(HandlerParams.Parse<AgentRequest>(p)),
            _ => throw new DomainException("method_not_found", $"未知方法: {method}")
        };
    }

    /// <summary>测试 AI 连接：用裸 IChatClient 发一条极短消息，验证可达性与鉴权。</summary>
    private async Task<object> TestAsync(AgentRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.BaseUrl)
            || string.IsNullOrWhiteSpace(req.ApiKey)
            || string.IsNullOrWhiteSpace(req.Model))
        {
            throw new DomainException("ai_not_configured", "未配置 AI");
        }

        using var cts = new CancellationTokenSource(TestTimeoutMs);
        var chatClient = _client.CreateChatClient(req.BaseUrl, req.ApiKey, req.Model);
        var history = new List<ChatMessage>
        {
            new(ChatRole.User, "你好，请回复「连接成功」")
        };
        var options = new ChatOptions { Temperature = 0 };
        var sb = new System.Text.StringBuilder();
        try
        {
            await foreach (var u in chatClient.GetStreamingResponseAsync(history, options, cts.Token).ConfigureAwait(false))
            {
                sb.Append(u.Text);
                if (sb.Length >= 50) break;
            }
        }
        catch (OperationCanceledException)
        {
            throw new DomainException("ai_network", "连接超时，请检查网络或 BaseUrl");
        }
        catch (ClientResultException ex) when (ex.Status == 401 || ex.Status == 403)
        {
            throw new DomainException("ai_auth", "API Key 无效或无权限");
        }
        catch (ClientResultException ex)
        {
            throw new DomainException("ai_remote", $"模型返回 {ex.Status}");
        }
        catch (HttpRequestException ex)
        {
            throw new DomainException("ai_network", $"连接失败：{ex.Message}");
        }
        catch (Exception ex)
        {
            throw new DomainException("ai_remote", $"调用失败：{ex.Message}");
        }

        var reply = sb.ToString().Trim();
        return new { ok = true, message = string.IsNullOrEmpty(reply) ? "连接成功" : reply };
    }

    /// <summary>执行一轮智匣对话：注册取消源、流式分发 chunk/tool 事件、完成后返回最终文本与会话。</summary>
    private async Task<AgentResultDto> AgentAsync(AgentRequest req)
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

        using var cts = new CancellationTokenSource(StreamTimeoutMs);
        _streams[req.RequestId] = cts;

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
            return await _agent.RunAsync(req, OnEvent, OnApproval, cts.Token).ConfigureAwait(false);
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
