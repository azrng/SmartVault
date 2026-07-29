using System.ClientModel;
using Microsoft.Agents.AI;
using Microsoft.Extensions.AI;
using OpenAI;
using OpenAI.Chat;
using SmartVault.Sidecar.Models.Ai;

namespace SmartVault.Sidecar.Integrations;

/// <summary>
/// 基于 Microsoft Agent Framework（Microsoft.Agents.AI.OpenAI）创建连接 OpenAI 兼容服务的 AIAgent。
/// 凭据按请求注入，绝不持久化、不进日志；仅承载模型连接能力，诊断日志走 stderr。
/// </summary>
public sealed class OpenAiClient
{
    /// <summary>
    /// 构建一个用于内容美化的 AIAgent：指定 OpenAI 兼容基地址、模型、系统指令与温度。
    /// </summary>
    /// <param name="req">美化请求（含主进程注入的凭据）。</param>
    /// <param name="systemPrompt">约束提示词。</param>
    /// <returns>可流式调用的 AIAgent。</returns>
    public AIAgent CreateAgent(BeautifyRequest req, string systemPrompt)
    {
        // 自定义基地址（OpenAI / Ollama 等兼容服务）；为空时回退官方默认
        var options = new OpenAIClientOptions();
        if (!string.IsNullOrWhiteSpace(req.BaseUrl))
        {
            options.Endpoint = new Uri(req.BaseUrl.TrimEnd('/'));
        }

        var client = new OpenAIClient(new ApiKeyCredential(req.ApiKey), options);
        var chatOptions = new ChatOptions
        {
            Instructions = systemPrompt,
            Temperature = (float)req.Temperature
        };

        return client
            .GetChatClient(req.Model)
            .AsAIAgent(new ChatClientAgentOptions { Name = "SmartVaultBeautifier", ChatOptions = chatOptions });
    }
}
