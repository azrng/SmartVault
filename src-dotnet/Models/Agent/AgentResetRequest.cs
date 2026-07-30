namespace SmartVault.Sidecar.Models.Agent;

/// <summary>重置（清空）某个智匣 Agent 会话的内存上下文。</summary>
public sealed class AgentResetRequest
{
    /// <summary>要清空的会话标识。</summary>
    public string SessionId { get; set; } = string.Empty;
}
