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
    /// 构建一个 AIAgent：指定 OpenAI 兼容基地址、模型、系统指令、温度与可选 function tools。
    /// 传入 tools 时由框架默认自动调用（FunctionInvokingChatClient）。
    /// </summary>
    /// <param name="baseUrl">OpenAI 兼容基地址（空则用官方默认）。</param>
    /// <param name="apiKey">API Key。</param>
    /// <param name="model">模型名。</param>
    /// <param name="temperature">采样温度。</param>
    /// <param name="systemPrompt">系统指令。</param>
    /// <param name="name">Agent 名称。</param>
    /// <param name="tools">可选 function tools。</param>
    /// <returns>可流式调用的 AIAgent。</returns>
    public AIAgent CreateAgent(
        string baseUrl,
        string apiKey,
        string model,
        double temperature,
        string systemPrompt,
        string name,
        IList<AITool>? tools = null)
    {
        // 自定义基地址（OpenAI / Ollama 等兼容服务）；为空时回退官方默认
        var options = new OpenAIClientOptions();
        if (!string.IsNullOrWhiteSpace(baseUrl))
        {
            options.Endpoint = new Uri(baseUrl.TrimEnd('/'));
        }

        var client = new OpenAIClient(new ApiKeyCredential(apiKey), options);
        var chatOptions = new ChatOptions
        {
            Instructions = systemPrompt,
            Temperature = (float)temperature
        };
        if (tools is { Count: > 0 })
        {
            chatOptions.Tools = tools;
        }

        return client
            .GetChatClient(model)
            .AsAIAgent(new ChatClientAgentOptions { Name = name, ChatOptions = chatOptions });
    }
}
