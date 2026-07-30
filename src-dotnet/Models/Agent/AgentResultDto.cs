namespace SmartVault.Sidecar.Models.Agent;

/// <summary>智匣 Agent 一轮对话的结果：最终文本与所属会话。</summary>
public sealed class AgentResultDto
{
    /// <summary>本轮最终文本（取消时为已累积部分）。</summary>
    public string Text { get; set; } = string.Empty;

    /// <summary>所用会话标识（前端据此复用上下文）。</summary>
    public string SessionId { get; set; } = string.Empty;
}
