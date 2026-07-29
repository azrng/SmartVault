namespace SmartVault.Sidecar.Models.Ai;

/// <summary>取消进行中的 AI 美化请求。</summary>
public sealed class CancelRequest
{
    /// <summary>要取消的流式请求标识。</summary>
    public string RequestId { get; set; } = string.Empty;
}
