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

    /// <summary>测试连接超时，避免慢网络卡住设置页。</summary>
    private const int TestTimeoutMs = 15_000;

    private readonly OpenAiClient _client;
    private readonly AgentTools _tools;
    private readonly ConcurrentDictionary<string, Entry> _sessions = new();

    /// <summary>requestId+approvalId → 等待用户裁决的审批。</summary>
    private readonly ConcurrentDictionary<(string RequestId, string ApprovalId), TaskCompletionSource<bool>> _approvals = new();

    private sealed record Entry(AIAgent Agent, AgentSession Session, byte[] ConfigurationFingerprint)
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
        CancellationToken ct,
        CancellationToken timeoutToken,
        CancellationToken idleTimeoutToken)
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

                if (round == MaxApprovalRounds - 1)
                {
                    await Emit(new AgentEvent
                    {
                        Event = "error",
                        Code = "approval_limit",
                        Message = "连续工具审批次数过多，已中止。请简化后重试"
                    }).ConfigureAwait(false);
                    throw new DomainException("ai_approval_limit", "连续工具审批次数过多");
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
        catch (OperationCanceledException) when (timeoutToken.IsCancellationRequested)
        {
            // 超时（非用户主动取消）：发 error 事件提示，并抛 ai_timeout
            await Emit(new AgentEvent { Event = "error", Code = "timeout", Message = "响应超时（240s），已中止。可重试或简化问题" }).ConfigureAwait(false);
            throw new DomainException("ai_timeout", "响应超时");
        }
        catch (OperationCanceledException) when (idleTimeoutToken.IsCancellationRequested)
        {
            await Emit(new AgentEvent
            {
                Event = "error",
                Code = "idle_timeout",
                Message = "连续 60 秒未收到响应，已中止。可重试或检查模型服务"
            }).ConfigureAwait(false);
            throw new DomainException("ai_idle_timeout", "响应空闲超时");
        }
        catch (OperationCanceledException)
        {
            // 用户主动取消是正常终态：不发 error、不抛异常，直接返回已累积文本。
            // 前端会保留已渲染内容，不弹错误。
            return new AgentResultDto { Text = textBuilder.ToString().Trim(), SessionId = req.SessionId };
        }
        catch (DomainException ex) when (ex.Code == "ai_approval_limit")
        {
            throw;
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

    /// <summary>测试 AI 连接：用裸 IChatClient 发一条极短消息，验证可达性与鉴权（非流式，短超时）。</summary>
    /// <param name="req">含 BaseUrl/ApiKey/Model 的请求（凭据由主进程注入）。</param>
    /// <returns>ok=true 与模型回复（或「连接成功」）；失败抛 <see cref="DomainException"/>（ai_not_configured/ai_auth/ai_network/ai_remote）。</returns>
    public async Task<object> TestConnectionAsync(AgentRequest req)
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
        var sb = new StringBuilder();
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

    private async Task<Entry> GetOrCreateAsync(AgentRequest req)
    {
        var sid = string.IsNullOrWhiteSpace(req.SessionId) ? req.RequestId : req.SessionId;
        req.SessionId = sid;
        var prompt = string.IsNullOrWhiteSpace(req.SystemPrompt) ? DefaultSystemPrompt : req.SystemPrompt;
        var fingerprint = CreateConfigurationFingerprint(req, prompt);
        if (_sessions.TryGetValue(sid, out var existing)
            && System.Security.Cryptography.CryptographicOperations.FixedTimeEquals(
                existing.ConfigurationFingerprint,
                fingerprint))
        {
            return existing;
        }

        var agent = _client.CreateAgent(req.BaseUrl, req.ApiKey, req.Model, prompt, "SmartVaultAgent", BuildTools());
        var session = await agent.CreateSessionAsync().ConfigureAwait(false);
        var entry = new Entry(agent, session, fingerprint);
        _sessions[sid] = entry;
        return entry;
    }

    /// <summary>计算会话所绑定模型配置的指纹，避免在内存中额外保留明文凭据。</summary>
    private static byte[] CreateConfigurationFingerprint(AgentRequest req, string prompt)
    {
        var bytes = JsonSerializer.SerializeToUtf8Bytes(new
        {
            req.BaseUrl,
            req.ApiKey,
            req.Model,
            Prompt = prompt
        });
        return System.Security.Cryptography.SHA256.HashData(bytes);
    }

    /// <summary>写工具用 ApprovalRequiredAIFunction 包裹，读工具直接暴露。</summary>
    private IList<AITool> BuildTools() => new List<AITool>
    {
        AIFunctionFactory.Create(_tools.GetCurrentTime),
        new ApprovalRequiredAIFunction(AIFunctionFactory.Create(_tools.CreateItem)),
        AIFunctionFactory.Create(_tools.SearchItems),
        new ApprovalRequiredAIFunction(AIFunctionFactory.Create(_tools.CompleteItem)),
        new ApprovalRequiredAIFunction(AIFunctionFactory.Create(_tools.UpdateItem)),
        new ApprovalRequiredAIFunction(AIFunctionFactory.Create(_tools.ConvertItem)),
        new ApprovalRequiredAIFunction(AIFunctionFactory.Create(_tools.ArchiveItem)),
        AIFunctionFactory.Create(_tools.ListTags),
        AIFunctionFactory.Create(_tools.ListCategories)
    };

    /// <summary>工具参数键 → 中文标签（审批摘要展示用）。</summary>
    private static readonly Dictionary<string, string> ApprovalArgLabels = new(StringComparer.OrdinalIgnoreCase)
    {
        ["content"] = "内容",
        ["kind"] = "类型",
        ["targetKind"] = "目标类型",
        ["quadrant"] = "象限",
        ["dueAt"] = "截止时间",
        ["tagNames"] = "标签",
        ["categoryNames"] = "分类",
        ["addTagNames"] = "追加标签",
        ["addCategoryNames"] = "追加分类",
        ["id"] = "事项编号",
        ["keyword"] = "关键字",
        ["done"] = "状态",
        ["limit"] = "数量上限",
    };

    /// <summary>从工具调用参数生成中文审批摘要（参数键与枚举值均翻成中文）。</summary>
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
            if (string.IsNullOrEmpty(text))
            {
                continue;
            }
            // note 是默认类型，属隐含项，不展示
            if (key.Equals("kind", StringComparison.OrdinalIgnoreCase)
                && text.Equals("note", StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }
            var name = ApprovalArgLabels.TryGetValue(key, out var zh) ? zh : key;
            parts.Add($"{name}={DisplayApprovalValue(key, text)}");
        }
        return parts.Count > 0 ? $"{label}：{string.Join("，", parts)}" : label;
    }

    /// <summary>审批摘要里的枚举式取值翻中文（类型 / 象限 / 状态），其余原样返回。</summary>
    private static string DisplayApprovalValue(string key, string text)
    {
        var lower = text.ToLowerInvariant();
        if (key.Equals("kind", StringComparison.OrdinalIgnoreCase)
            || key.Equals("targetKind", StringComparison.OrdinalIgnoreCase))
        {
            return lower switch { "todo" => "待办", "note" => "记录", _ => text };
        }
        if (key.Equals("quadrant", StringComparison.OrdinalIgnoreCase))
        {
            return lower switch
            {
                "q1" => "Q1·重要紧急",
                "q2" => "Q2·重要不紧急",
                "q3" => "Q3·紧急不重要",
                "q4" => "Q4·都不紧急",
                _ => text
            };
        }
        if (key.Equals("done", StringComparison.OrdinalIgnoreCase))
        {
            return lower switch { "open" => "未完成", "done" => "已完成", _ => text };
        }
        return text;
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

    /// <summary>智匣事项助手内置默认系统提示词（用户未自定义时使用）。</summary>
    private const string DefaultSystemPrompt =
        "你是「智匣」(SmartVault) 的事项助手，帮用户用自然语言管理记录与待办。\n\n" +
        "可用工具：get_current_time（获取当前时间）、create_item（创建）、search_items（搜索）、complete_item（完成）、update_item（修改）、convert_item（转类型）、archive_item（归档）、list_tags / list_categories（查看标签 / 分类）。\n\n" +
        "行为准则：\n" +
        "1. 涉及任何日期或时间（如「今天」「明天」「下周五」「三天后」等），必须先调用 get_current_time 获取当前时间，再据此推算，绝不凭空猜测当前日期。\n" +
        "2. 先理解意图再决定调用哪个工具；不确定时先用 search_items 确认，不要凭空假设事项存在。\n" +
        "3. 修改 / 完成 / 归档前，若用户未指明对象，先搜索拿到 id 再操作。\n" +
        "4. 标签与分类一律用名称（不用 id），工具会自动匹配或创建。\n" +
        "5. 象限：q1 重要且紧急 / q2 重要不紧急 / q3 紧急但不重要 / q4 都不紧急。\n" +
        "6. 截止时间用「YYYY-MM-DD HH:mm」格式。\n" +
        "7. 只做用户明确要求的，不擅自批量改动或删除。\n\n" +
        "回复风格：简洁自然的中文，做完操作用一句话说明结果（如「已创建待办『喝水』，重要不紧急，标签 健康」）；不复述工具返回的原始数据，不编造事项，不知道就说不知道。";
}
