namespace SmartVault.Sidecar.Models.Agent;

/// <summary>
/// 智匣 Agent 对话请求（凭据由主进程从加密配置读取并注入，sidecar 不持久化、不落日志）。
/// </summary>
public sealed class AgentRequest
{
    /// <summary>本次流式请求的唯一标识，用于关联事件通知与取消。</summary>
    public string RequestId { get; set; } = string.Empty;

    /// <summary>会话标识；同一 sessionId 复用多轮上下文（内存）。空则按 RequestId 建临时会话。</summary>
    public string SessionId { get; set; } = string.Empty;

    /// <summary>用户本轮输入。</summary>
    public string Message { get; set; } = string.Empty;

    /// <summary>OpenAI 兼容服务基地址。</summary>
    public string BaseUrl { get; set; } = string.Empty;

    /// <summary>API Key（主进程解密后注入）。</summary>
    public string ApiKey { get; set; } = string.Empty;

    /// <summary>模型名。</summary>
    public string Model { get; set; } = string.Empty;

    /// <summary>采样温度。</summary>
    public double Temperature { get; set; } = 0.3;

    /// <summary>自定义系统提示词；空则使用智匣内置默认（事项助手）。</summary>
    public string SystemPrompt { get; set; } = string.Empty;
}
