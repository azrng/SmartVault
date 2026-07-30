using System.ClientModel;
using Microsoft.Agents.AI;
using Microsoft.Extensions.AI;
using OpenAI;
using OpenAI.Chat;

namespace SmartVault.Sidecar.Integrations;

/// <summary>
/// 基于 Microsoft Agent Framework（Microsoft.Agents.AI.OpenAI）创建连接 OpenAI 兼容服务的 AIAgent。
/// 凭据按请求注入，绝不持久化、不进日志；仅承载模型连接能力，诊断日志走 stderr。
/// </summary>
public sealed class OpenAiClient
{
    /// <summary>
    /// 构建一个 AIAgent：指定 OpenAI 兼容基地址、模型、系统指令与可选 function tools。
    /// 对齐 manhattan 写法：instructions 与 tools 进 ChatClientAgent 构造，Temperature 由调用方在 runOptions 传入。
    /// 传入 tools 时由框架默认自动调用（FunctionInvokingChatClient）。
    /// </summary>
    /// <param name="baseUrl">OpenAI 兼容基地址（空则用官方默认）。</param>
    /// <param name="apiKey">API Key。</param>
    /// <param name="model">模型名。</param>
    /// <param name="instructions">系统指令。</param>
    /// <param name="name">Agent 名称。</param>
    /// <param name="tools">可选 function tools。</param>
    /// <returns>可流式调用的 AIAgent。</returns>
    public AIAgent CreateAgent(
        string baseUrl,
        string apiKey,
        string model,
        string instructions,
        string name,
        IList<AITool>? tools = null)
    {
        // 自定义基地址（OpenAI / Ollama 等兼容服务）；为空时回退官方默认
        var options = new OpenAIClientOptions();
        if (!string.IsNullOrWhiteSpace(baseUrl))
        {
            options.Endpoint = new Uri(baseUrl.TrimEnd('/'));
        }

        var chatClient = new OpenAIClient(new ApiKeyCredential(apiKey), options)
            .GetChatClient(model)
            .AsIChatClient();
        return new ChatClientAgent(chatClient, instructions: instructions, name: name, tools: tools);
    }

    /// <summary>
    /// 构建一个裸 IChatClient（OpenAI 兼容），用于不需要 agent 能力（工具/会话/审批）的纯流式补全，
    /// 如内容美化。直接用 GetStreamingResponseAsync，避免 ChatClientAgent 链路对部分模型/中转的兼容问题。
    /// </summary>
    public IChatClient CreateChatClient(string baseUrl, string apiKey, string model)
    {
        var options = new OpenAIClientOptions();
        if (!string.IsNullOrWhiteSpace(baseUrl))
        {
            options.Endpoint = new Uri(baseUrl.TrimEnd('/'));
        }

        return new OpenAIClient(new ApiKeyCredential(apiKey), options)
            .GetChatClient(model)
            .AsIChatClient();
    }
}
