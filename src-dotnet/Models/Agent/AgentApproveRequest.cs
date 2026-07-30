namespace SmartVault.Sidecar.Models.Agent;

/// <summary>用户对某次审批请求的裁决。</summary>
public sealed class AgentApproveRequest
{
    /// <summary>所属流式请求标识。</summary>
    public string RequestId { get; set; } = string.Empty;

    /// <summary>要裁决的审批标识。</summary>
    public string ApprovalId { get; set; } = string.Empty;

    /// <summary>是否允许执行该写操作。</summary>
    public bool Approved { get; set; }
}
