namespace SmartVault.Sidecar.Services;

/// <summary>一次审批请求的描述：工具名 + 人可读摘要。</summary>
public sealed class AgentApprovalRequest
{
    /// <summary>本次审批唯一标识（工具内生成，用于匹配 approve 响应）。</summary>
    public string ApprovalId { get; set; } = string.Empty;

    /// <summary>工具名，如 CreateItem。</summary>
    public string Tool { get; set; } = string.Empty;

    /// <summary>人可读的操作摘要，如「创建待办「喝水」，象限 q2」。</summary>
    public string Summary { get; set; } = string.Empty;
}

/// <summary>
/// 按 async 调用链作用域的审批上下文：写工具运行时通过 <see cref="Current"/> 请求用户审批，
/// 由 AiAgentService.RunAsync 在每轮开始时设置；工具内 await 其结果（用户允许 / 拒绝），
/// 从而在流式中实现 human-in-the-loop 而无需中断-续跑循环。
/// </summary>
public sealed class AgentApprovalScope
{
    private readonly Func<AgentApprovalRequest, CancellationToken, Task<bool>> _requestor;

    public AgentApprovalScope(Func<AgentApprovalRequest, CancellationToken, Task<bool>> requestor)
    {
        _requestor = requestor;
    }

    /// <summary>发起一次审批请求，返回用户是否允许。</summary>
    public Task<bool> RequestAsync(AgentApprovalRequest req, CancellationToken ct) => _requestor(req, ct);

    private static readonly AsyncLocal<AgentApprovalScope?> _current = new();

    /// <summary>当前 async 调用链上的审批作用域；工具内读取。</summary>
    public static AgentApprovalScope? Current
    {
        get => _current.Value;
        set => _current.Value = value;
    }
}
