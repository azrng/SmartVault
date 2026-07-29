namespace SmartVault.Sidecar.Models.Ai;

/// <summary>
/// AI 内容美化请求（凭据由主进程从加密配置读取并注入，sidecar 不持久化、不落日志）。
/// </summary>
public sealed class BeautifyRequest
{
    /// <summary>本次流式请求的唯一标识，用于关联 chunk 通知与取消。</summary>
    public string RequestId { get; set; } = string.Empty;

    /// <summary>待润色的原始碎片内容。</summary>
    public string Content { get; set; } = string.Empty;

    /// <summary>OpenAI 兼容服务基地址，如 https://api.openai.com/v1 。</summary>
    public string BaseUrl { get; set; } = string.Empty;

    /// <summary>API Key（主进程解密后注入，明文不出 sidecar 进程）。</summary>
    public string ApiKey { get; set; } = string.Empty;

    /// <summary>模型名，如 gpt-4o-mini。</summary>
    public string Model { get; set; } = string.Empty;

    /// <summary>采样温度；较低值保证输出稳定相近。</summary>
    public double Temperature { get; set; } = 0.3;
}
