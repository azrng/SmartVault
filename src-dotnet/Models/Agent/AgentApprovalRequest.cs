namespace SmartVault.Sidecar.Models.Agent;

/// <summary>一次写工具审批请求的描述：工具名 + 人可读摘要。</summary>
public sealed class AgentApprovalRequest
{
    /// <summary>本次审批唯一标识（用于匹配 approve 响应）。</summary>
    public string ApprovalId { get; set; } = string.Empty;

    /// <summary>工具名，如 CreateItem。</summary>
    public string Tool { get; set; } = string.Empty;

    /// <summary>人可读的操作摘要，如「创建事项：content=喝水, quadrant=q2」。</summary>
    public string Summary { get; set; } = string.Empty;
}
