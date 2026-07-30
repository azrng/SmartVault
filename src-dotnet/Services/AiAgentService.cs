using System.ClientModel;
using System.Collections.Concurrent;
using System.Text;
using System.Text.Json;
using Microsoft.Agents.AI;
using Microsoft.Extensions.AI;
using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.Integrations;
using SmartVault.Sidecar.Models.Agent;

namespace SmartVault.Sidecar.Services;

/// <summary>
/// 智匣 Agent 对话编排：基于 Microsoft Agent Framework 的工具化 AIAgent，
/// 按 sessionId 缓存多轮会话（内存），流式分发文本增量与工具调用事件，并映射模型错误。
/// 写工具经 MAF 原生 <see cref="ApprovalRequiredAIFunction"/> 审批：流式中收集 ToolApprovalRequestContent，
/// 请求用户裁决后用 CreateResponse 续跑同一会话。
/// </summary>
public sealed class AiAgentService
{
    private const int MaxApprovalRounds = 12;

    private readonly OpenAiClient _client;
    private readonly AgentTools _tools;
    private readonly ConcurrentDictionary<string, Entry> _sessions = new();

    /// <summary>requestId+approvalId → 等待用户裁决的审批。</summary>
    private readonly ConcurrentDictionary<(string RequestId, string ApprovalId), TaskCompletionSource<bool>> _approvals = new();

    private sealed record Entry(AIAgent Agent, AgentSession Session)
    {
        /// <summary>会话内消息序号（每轮 +1），用于构造 componentId。</summary>
        public int Seq;
    }

    public AiAgentService(OpenAiClient client, AgentTools tools)
    {
        _client = client;
        _tools = tools;
    }

    /// <summary>
    /// 运行一轮对话：复用或创建会话，按组件规范流式分发事件；写工具经 MAF 审批，用户裁决后续跑。
    /// 失败/取消发 error 事件并抛出 DomainException（由 handler 转最终响应；error 通知已先行送达）。
    /// </summary>
    public async Task<AgentResultDto> RunAsync(
        AgentRequest req,
        Func<AgentEvent, Task> onEvent,
        Func<AgentApprovalRequest, Task> onApproval,
        CancellationToken ct)
    {
        var entry = await GetOrCreateAsync(req).ConfigureAwait(false);
        var textBuilder = new StringBuilder();
        var reasoningBuilder = new StringBuilder();

        // 本轮助手消息的组件序号：会话内每轮自增（user seq 1→assistant seq 2 的近似）
        var seq = Interlocked.Increment(ref entry.Seq);
        var textId = $"{req.SessionId}:{seq}:text";
        var reasoningId = $"{req.SessionId}:{seq}:reasoning";

        Task Emit(AgentEvent e) => onEvent(e);

        // 请求用户审批：发 tool_call 后发 approval 通知，等待裁决（或取消）
        async Task<bool> RequestApprovalAsync(string tool, string summary, string? callId)
        {
            var approvalId = Guid.NewGuid().ToString("N");
            var key = (req.RequestId, approvalId);
            var tcs = new TaskCompletionSource<bool>();
            _approvals[key] = tcs;
            using var reg = ct.Register(() =>
            {
                _approvals.TryRemove(key, out _);
                tcs.TrySetCanceled();
            });
            try
            {
                await onApproval(new AgentApprovalRequest { ApprovalId = approvalId, Tool = tool, Summary = summary }).ConfigureAwait(false);
                return await tcs.Task.ConfigureAwait(false);
            }
            finally
            {
                _approvals.TryRemove(key, out _);
            }
        }

        await Emit(new AgentEvent { Event = "session_created", SessionId = req.SessionId }).ConfigureAwait(false);
        await Emit(new AgentEvent { Event = "thinking_started", SessionId = req.SessionId }).ConfigureAwait(false);

        // 对齐 manhattan：Temperature 进 runOptions，消息以列表传入
        var runOptions = new ChatClientAgentRunOptions(new ChatOptions { Temperature = (float)req.Temperature });
        var firstMessages = new List<ChatMessage> { new(ChatRole.User, req.Message) };

        try
        {
            List<ChatMessage>? pending = null; // 首轮用 firstMessages；审批后续跑用裁决消息
            for (var round = 0; round < MaxApprovalRounds; round++)
            {
                var input = pending ?? firstMessages;
                var stream = entry.Agent.RunStreamingAsync(input, entry.Session, runOptions, cancellationToken: ct);

                var approvals = new List<ToolApprovalRequestContent>();
                await foreach (var u in stream.ConfigureAwait(false))
                {
                    foreach (var c in u.Contents)
                    {
                        switch (c)
                        {
                            case TextReasoningContent rc when !string.IsNullOrEmpty(rc.Text):
                                reasoningBuilder.Append(rc.Text);
                                await Emit(new AgentEvent { Event = "reasoning_delta", SessionId = req.SessionId, ComponentId = reasoningId, ComponentType = "reasoning", Content = rc.Text }).ConfigureAwait(false);
                                break;
                            case TextContent t when !string.IsNullOrEmpty(t.Text):
                                var piece = textBuilder.Length == 0 ? t.Text.TrimStart() : t.Text;
                                textBuilder.Append(piece);
                                await Emit(new AgentEvent { Event = "message_delta", SessionId = req.SessionId, ComponentId = textId, ComponentType = "text", Content = piece }).ConfigureAwait(false);
                                break;
                            case FunctionCallContent fc:
                                await Emit(new AgentEvent { Event = "tool_call", SessionId = req.SessionId, CallId = fc.CallId, Name = fc.Name, Args = fc.Arguments }).ConfigureAwait(false);
                                break;
                            case FunctionResultContent fr:
                                await Emit(new AgentEvent { Event = "tool_result", SessionId = req.SessionId, CallId = fr.CallId, Result = fr.Result }).ConfigureAwait(false);
                                break;
                            case ToolApprovalRequestContent ar:
                                approvals.Add(ar);
                                break;
                        }
                    }
                }

                if (approvals.Count == 0)
                {
                    break;
                }

                // 逐条请求审批，构造裁决消息后续跑
                pending = new List<ChatMessage>();
                foreach (var ar in approvals)
                {
                    var fc = ar.ToolCall as FunctionCallContent;
                    var tool = fc?.Name ?? "工具";
                    var approved = await RequestApprovalAsync(tool, BuildApprovalSummary(tool, fc?.Arguments), fc?.CallId).ConfigureAwait(false);
                    pending.Add(new ChatMessage(ChatRole.User, [ar.CreateResponse(approved)]));
                }
            }
        }
        catch (OperationCanceledException)
        {
            await Emit(new AgentEvent { Event = "error", Code = "cancelled", Message = "用户取消或连接中断" }).ConfigureAwait(false);
            throw new DomainException("cancelled", "用户取消或连接中断");
        }
        catch (ClientResultException ex) when (ex.Status == 401 || ex.Status == 403)
        {
            await Emit(new AgentEvent { Event = "error", Code = "model_error", Message = "API Key 无效或无权限" }).ConfigureAwait(false);
            throw new DomainException("ai_auth", "API Key 无效或无权限");
        }
        catch (ClientResultException ex)
        {
            await Emit(new AgentEvent { Event = "error", Code = "model_error", Message = $"模型返回 {ex.Status}" }).ConfigureAwait(false);
            throw new DomainException("ai_remote", $"模型返回 {ex.Status}");
        }
        catch (HttpRequestException ex)
        {
            await Emit(new AgentEvent { Event = "error", Code = "model_error", Message = $"连接失败，请检查网络或 BaseUrl：{ex.Message}" }).ConfigureAwait(false);
            throw new DomainException("ai_network", $"连接失败，请检查网络或 BaseUrl：{ex.Message}");
        }
        catch (Exception ex)
        {
            await Emit(new AgentEvent { Event = "error", Code = "model_error", Message = "模型调用失败" }).ConfigureAwait(false);
            throw new DomainException("ai_remote", $"调用模型失败：{ex.Message}");
        }

        var fullText = textBuilder.ToString().Trim();
        var components = new List<AgentComponent>
        {
            new() { ComponentId = textId, ComponentType = "text", Content = fullText }
        };
        await Emit(new AgentEvent { Event = "completed", SessionId = req.SessionId, Content = fullText, Components = components }).ConfigureAwait(false);

        return new AgentResultDto { Text = fullText, SessionId = req.SessionId };
    }

    /// <summary>用户对某次审批做出裁决，唤醒挂起的审批等待。</summary>
    public void ResolveApproval(string requestId, string approvalId, bool approved)
    {
        if (_approvals.TryRemove((requestId, approvalId), out var tcs))
        {
            tcs.TrySetResult(approved);
        }
    }

    /// <summary>清空指定会话的内存上下文（新建对话用）。</summary>
    public void Reset(string sessionId)
    {
        if (!string.IsNullOrWhiteSpace(sessionId))
        {
            _sessions.TryRemove(sessionId, out _);
        }
    }

    private async Task<Entry> GetOrCreateAsync(AgentRequest req)
    {
        var sid = string.IsNullOrWhiteSpace(req.SessionId) ? req.RequestId : req.SessionId;
        req.SessionId = sid;
        if (_sessions.TryGetValue(sid, out var existing))
        {
            return existing;
        }

        var agent = _client.CreateAgent(req.BaseUrl, req.ApiKey, req.Model, SystemPrompt, "SmartVaultAgent", BuildTools());
        var session = await agent.CreateSessionAsync().ConfigureAwait(false);
        var entry = new Entry(agent, session);
        _sessions[sid] = entry;
        return entry;
    }

    /// <summary>写工具用 ApprovalRequiredAIFunction 包裹，读工具直接暴露。</summary>
    private IList<AITool> BuildTools() => new List<AITool>
    {
        new ApprovalRequiredAIFunction(AIFunctionFactory.Create(_tools.CreateItem)),
        AIFunctionFactory.Create(_tools.SearchItems),
        new ApprovalRequiredAIFunction(AIFunctionFactory.Create(_tools.CompleteItem)),
        new ApprovalRequiredAIFunction(AIFunctionFactory.Create(_tools.UpdateItem)),
        new ApprovalRequiredAIFunction(AIFunctionFactory.Create(_tools.ConvertItem)),
        new ApprovalRequiredAIFunction(AIFunctionFactory.Create(_tools.ArchiveItem)),
        AIFunctionFactory.Create(_tools.ListTags),
        AIFunctionFactory.Create(_tools.ListCategories)
    };

    /// <summary>从工具调用参数生成人可读的审批摘要（兼容 JsonElement / 强类型值）。</summary>
    private static string BuildApprovalSummary(string tool, IDictionary<string, object?>? args)
    {
        var label = tool switch
        {
            "CreateItem" => "创建事项",
            "CompleteItem" => "完成事项",
            "UpdateItem" => "更新事项",
            "ConvertItem" => "转换类型",
            "ArchiveItem" => "归档事项",
            _ => tool
        };
        if (args is null || args.Count == 0)
        {
            return label;
        }

        var parts = new List<string>();
        foreach (var (key, value) in args)
        {
            if (value is null)
            {
                continue;
            }
            var text = Stringify(value);
            if (string.IsNullOrEmpty(text) || (key == "kind" && text.Equals("note", StringComparison.OrdinalIgnoreCase)))
            {
                continue;
            }
            parts.Add($"{key}={text}");
        }
        return parts.Count > 0 ? $"{label}：{string.Join("，", parts)}" : label;
    }

    private static string Stringify(object? value)
    {
        if (value is JsonElement je)
        {
            return je.ValueKind switch
            {
                JsonValueKind.String => je.GetString() ?? string.Empty,
                JsonValueKind.Array => string.Join("、", je.EnumerateArray().Select(x => x.ValueKind == JsonValueKind.String ? x.GetString() ?? string.Empty : x.GetRawText())),
                JsonValueKind.True => "true",
                JsonValueKind.False => "false",
                JsonValueKind.Null => string.Empty,
                _ => je.GetRawText()
            };
        }
        if (value is string s)
        {
            return s;
        }
        if (value is bool b)
        {
            return b ? "true" : "false";
        }
        if (value is System.Collections.IEnumerable e)
        {
            return string.Join("、", e.Cast<object>().Select(Stringify));
        }
        return value?.ToString() ?? string.Empty;
    }

    private const string SystemPrompt =
        "你是「智匣」应用里的事项助手。用户用自然语言管理记录与待办。" +
        "请用提供的工具（create_item / search_items / complete_item / update_item / convert_item / archive_item / list_tags / list_categories）帮用户创建、查询、完成、整理事项。" +
        "规则：修改或完成事项前，若用户未给出明确 id，先用 search_items 查到 id 再操作；" +
        "标签与分类一律用名称（不使用 id），工具会自动匹配或创建；" +
        "象限用 q1 重要紧急 / q2 重要不紧急 / q3 紧急不重要 / q4 不重要不紧急；" +
        "用简洁中文回复，不要编造不存在的事项或数据。";
}
