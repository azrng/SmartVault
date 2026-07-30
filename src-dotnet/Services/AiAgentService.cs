using System.ClientModel;
using System.Collections.Concurrent;
using System.Text;
using Microsoft.Agents.AI;
using Microsoft.Extensions.AI;
using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.Integrations;
using SmartVault.Sidecar.Models.Agent;

namespace SmartVault.Sidecar.Services;

/// <summary>
/// 智匣 Agent 对话编排：基于 Microsoft Agent Framework 的工具化 AIAgent，
/// 按 sessionId 缓存多轮会话（内存），流式分发文本增量与工具调用事件，并映射模型错误。
/// </summary>
public sealed class AiAgentService
{
    private readonly OpenAiClient _client;
    private readonly AgentTools _tools;
    private readonly ConcurrentDictionary<string, Entry> _sessions = new();

    private sealed record Entry(AIAgent Agent, AgentSession Session);

    public AiAgentService(OpenAiClient client, AgentTools tools)
    {
        _client = client;
        _tools = tools;
    }

    /// <summary>
    /// 运行一轮对话：复用或创建会话，流式返回文本增量与工具调用事件。
    /// </summary>
    /// <param name="req">对话请求（含凭据与 sessionId）。</param>
    /// <param name="onEvent">每个事件（chunk / tool 调用 / tool 结果）的回调。</param>
    /// <param name="ct">取消标记。</param>
    /// <returns>本轮最终文本与所用 sessionId。</returns>
    public async Task<AgentResultDto> RunAsync(AgentRequest req, Func<AgentEvent, Task> onEvent, CancellationToken ct)
    {
        var entry = await GetOrCreateAsync(req).ConfigureAwait(false);
        var full = new StringBuilder();
        try
        {
            await foreach (var u in entry.Agent.RunStreamingAsync(req.Message, entry.Session, cancellationToken: ct).ConfigureAwait(false))
            {
                foreach (var c in u.Contents)
                {
                    switch (c)
                    {
                        case TextContent t when !string.IsNullOrEmpty(t.Text):
                            full.Append(t.Text);
                            await onEvent(new AgentEvent { Type = "chunk", Delta = t.Text }).ConfigureAwait(false);
                            break;
                        case FunctionCallContent fc:
                            await onEvent(new AgentEvent { Type = "tool", Phase = "call", Name = fc.Name, CallId = fc.CallId, Args = fc.Arguments }).ConfigureAwait(false);
                            break;
                        case FunctionResultContent fr:
                            await onEvent(new AgentEvent { Type = "tool", Phase = "result", CallId = fr.CallId, Result = fr.Result }).ConfigureAwait(false);
                            break;
                    }
                }
            }
        }
        catch (OperationCanceledException)
        {
            // 取消：返回已累积部分
            return new AgentResultDto { Text = full.ToString().Trim(), SessionId = req.SessionId };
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
            throw new DomainException("ai_network", $"连接失败，请检查网络或 BaseUrl：{ex.Message}");
        }
        catch (Exception ex)
        {
            throw new DomainException("ai_remote", $"调用模型失败：{ex.Message}");
        }

        return new AgentResultDto { Text = full.ToString().Trim(), SessionId = req.SessionId };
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
        req.SessionId = sid; // 回填实际使用的 sessionId，供结果返回
        if (_sessions.TryGetValue(sid, out var existing))
        {
            return existing;
        }

        var agent = _client.CreateAgent(req.BaseUrl, req.ApiKey, req.Model, req.Temperature, SystemPrompt, "SmartVaultAgent", BuildTools());
        var session = await agent.CreateSessionAsync().ConfigureAwait(false);
        var entry = new Entry(agent, session);
        _sessions[sid] = entry;
        return entry;
    }

    private IList<AITool> BuildTools() => new List<AITool>
    {
        AIFunctionFactory.Create(_tools.CreateItem),
        AIFunctionFactory.Create(_tools.SearchItems),
        AIFunctionFactory.Create(_tools.CompleteItem),
        AIFunctionFactory.Create(_tools.UpdateItem),
        AIFunctionFactory.Create(_tools.ConvertItem),
        AIFunctionFactory.Create(_tools.ArchiveItem),
        AIFunctionFactory.Create(_tools.ListTags),
        AIFunctionFactory.Create(_tools.ListCategories)
    };

    private const string SystemPrompt =
        "你是「智匣」应用里的事项助手。用户用自然语言管理记录与待办。" +
        "请用提供的工具（create_item / search_items / complete_item / update_item / convert_item / archive_item / list_tags / list_categories）帮用户创建、查询、完成、整理事项。" +
        "规则：修改或完成事项前，若用户未给出明确 id，先用 search_items 查到 id 再操作；" +
        "标签与分类一律用名称（不使用 id），工具会自动匹配或创建；" +
        "象限用 q1 重要紧急 / q2 重要不紧急 / q3 紧急不重要 / q4 不重要不紧急；" +
        "用简洁中文回复，不要编造不存在的事项或数据。";
}

/// <summary>Agent 流式事件（文本增量或工具调用/结果），用于 handler → 通知转发。</summary>
public sealed class AgentEvent
{
    /// <summary>chunk | tool</summary>
    public string Type { get; set; } = string.Empty;

    /// <summary>type=chunk 时的文本增量</summary>
    public string? Delta { get; set; }

    /// <summary>type=tool 时的阶段：call | result</summary>
    public string? Phase { get; set; }

    /// <summary>type=tool&phase=call 时的工具名</summary>
    public string? Name { get; set; }

    /// <summary>type=tool 时的调用 id</summary>
    public string? CallId { get; set; }

    /// <summary>type=tool&phase=call 时的参数</summary>
    public object? Args { get; set; }

    /// <summary>type=tool&phase=result 时的结果</summary>
    public object? Result { get; set; }
}
