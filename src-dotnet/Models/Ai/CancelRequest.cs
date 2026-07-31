namespace SmartVault.Sidecar.Models.Ai;

/// <summary>取消进行中的 AI 美化请求。</summary>
public sealed class CancelRequest
{
    /// <summary>要取消的流式请求标识。</summary>
    public string RequestId { get; set; } = string.Empty;

    /// <summary>取消原因：user 为用户主动停止，idle 为流式空闲超时。</summary>
    public string? Reason { get; set; }
}
