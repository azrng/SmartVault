namespace SmartVault.Sidecar.Models.Agent;

/// <summary>
/// Agent 流式事件（对齐「模型体验流式组件规范」）：事件类型为命名事件而非 type 字段，
/// 由 AiHandler 转为对应 SSE 风格通知；payload 字段命名与规范一致（camelCase 由序列化选项处理）。
/// </summary>
public sealed class AgentEvent
{
    /// <summary>session_created | thinking_started | reasoning_delta | message_delta | tool_call | tool_result | completed | error</summary>
    public string Event { get; set; } = string.Empty;

    /// <summary>本次请求/会话标识。</summary>
    public string? SessionId { get; set; }

    /// <summary>组件标识（reasoning/message 增量与 completed.components 使用）。</summary>
    public string? ComponentId { get; set; }

    /// <summary>reasoning | text（componentType）。</summary>
    public string? ComponentType { get; set; }

    /// <summary>增量内容（reasoning_delta/message_delta）或全文（completed.content）。</summary>
    public string? Content { get; set; }

    /// <summary>completed 时携带的完整可回放组件数组。</summary>
    public List<AgentComponent>? Components { get; set; }

    /// <summary>tool_call/tool_result 的调用 id。</summary>
    public string? CallId { get; set; }

    /// <summary>tool_call 的工具名。</summary>
    public string? Name { get; set; }

    /// <summary>tool_call 的参数。</summary>
    public object? Args { get; set; }

    /// <summary>tool_result 的结果。</summary>
    public object? Result { get; set; }

    /// <summary>error 的 code。</summary>
    public string? Code { get; set; }

    /// <summary>error 的 message。</summary>
    public string? Message { get; set; }
}

/// <summary>可回放组件：完整 content 由各 delta 聚合或 completed 覆盖。</summary>
public sealed class AgentComponent
{
    public string ComponentId { get; set; } = string.Empty;
    public string ComponentType { get; set; } = string.Empty;
    public string Content { get; set; } = string.Empty;
}
