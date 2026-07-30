using System.ClientModel;
using System.Text;
using Microsoft.Extensions.AI;
using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.Integrations;
using SmartVault.Sidecar.Models.Ai;

namespace SmartVault.Sidecar.Services;

/// <summary>
/// AI 内容美化编排：基于 Microsoft Agent Framework 的 AIAgent 流式润色，
/// 累积并硬截断 ≤2000，逐 token 回报进度，并把模型错误映射为稳定业务异常。
/// 仅做内容润色，不推断 / 不修改任何元数据。
/// </summary>
public sealed class AiService
{
    /// <summary>输出长度上限，与前端 createItemSchema.content 一致。</summary>
    private const int MaxLength = 2000;

    private readonly OpenAiClient _client;

    public AiService(OpenAiClient client)
    {
        _client = client;
    }

    /// <summary>
    /// 把碎片内容润色为清晰事项描述；每个 token 到达时回调 onDelta（由 handler 转为流式通知）。
    /// </summary>
    /// <param name="req">美化请求。</param>
    /// <param name="onDelta">每个增量 token 的回调。</param>
    /// <param name="ct">取消标记。</param>
    /// <returns>润色后的最终文本（取消时为已累积部分）。</returns>
    public async Task<string> BeautifyAsync(BeautifyRequest req, Func<string, Task> onDelta, CancellationToken ct)
    {
        // 美化不需要 agent（无工具/会话/审批），直接用裸 IChatClient 流式补全，
        // 避免 ChatClientAgent 链路对部分模型/中转的兼容问题。
        var chatClient = _client.CreateChatClient(req.BaseUrl, req.ApiKey, req.Model);
        var chatHistory = new List<ChatMessage>
        {
            new(ChatRole.System, SystemPrompt),
            new(ChatRole.User, req.Content)
        };
        var options = new ChatOptions { Temperature = (float)req.Temperature };
        var full = new StringBuilder();
        var isFirstTextDelta = true;
        var hadReasoning = false;
        var updateCount = 0;
        var lastFinish = string.Empty;
        try
        {
            await foreach (var update in chatClient.GetStreamingResponseAsync(chatHistory, options, ct).ConfigureAwait(false))
            {
                updateCount++;
                lastFinish = update.FinishReason?.ToString() ?? lastFinish;
                if (update.Contents.Any(c => c is TextReasoningContent))
                {
                    hadReasoning = true;
                }

                var delta = update.Text;
                if (string.IsNullOrEmpty(delta))
                {
                    continue;
                }
                if (isFirstTextDelta)
                {
                    // 仅忽略首段前导空白，后续保持原样
                    delta = delta.TrimStart();
                    if (string.IsNullOrEmpty(delta))
                    {
                        continue;
                    }
                    isFirstTextDelta = false;
                }

                var remaining = MaxLength - full.Length;
                if (remaining <= 0)
                {
                    break;
                }
                if (delta.Length > remaining)
                {
                    delta = delta[..remaining];
                }
                full.Append(delta);
                await onDelta(delta).ConfigureAwait(false);
                if (full.Length >= MaxLength)
                {
                    break;
                }
            }
        }
        catch (OperationCanceledException)
        {
            // 取消：返回已累积部分，不视为错误
            return full.ToString().Trim();
        }
        catch (ClientResultException ex) when (ex.Status == 401 || ex.Status == 403)
        {
            throw new DomainException("ai_auth", "API Key 无效或无权限");
        }
        catch (ClientResultException ex)
        {
            throw new DomainException("ai_remote", $"模型返回 {ex.Status}");
        }
        catch (HttpRequestException ex)
        {
            throw new DomainException("ai_network", $"连接失败，请检查网络或 BaseUrl：{ex.Message}");
        }
        catch (Exception ex)
        {
            throw new DomainException("ai_remote", $"调用模型失败：{ex.Message}");
        }

        var text = full.ToString().Trim();
        if (string.IsNullOrEmpty(text))
        {
            Console.Error.WriteLine(
                $"[ai_empty] model={req.Model} updates={updateCount} hadReasoning={hadReasoning} finish={lastFinish} contentLen={req.Content?.Length ?? 0}");
            var msg = hadReasoning
                ? "模型只返回了推理内容，未给出正文；请换用非推理模型或在设置页检查模型"
                : "模型未返回有效内容（若反复出现，可能是该服务对流式响应兼容不佳，可换模型或 BaseUrl）";
            throw new DomainException("ai_empty", msg);
        }
        return text;
    }

    /// <summary>系统提示词：约束只做内容润色，不推断元数据。</summary>
    private const string SystemPrompt =
        "你是智匣的文字润色助手。请把用户发来的碎片念头改写为清晰、简洁、完整的事项描述，直接输出润色后的文字。" +
        "保留原意，不要编造用户未提及的信息；不要添加日期、时间、象限、标签、分类等任何元数据；" +
        "不要使用 Markdown、标题或列表符号；输出语言与输入一致，保留用户原用的术语。";
}
