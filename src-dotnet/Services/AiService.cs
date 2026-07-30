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
        var agent = _client.CreateAgent(req.BaseUrl, req.ApiKey, req.Model, req.Temperature, SystemPrompt, "SmartVaultBeautifier");
        var full = new StringBuilder();
        var hadReasoning = false;
        try
        {
            await foreach (var update in agent.RunStreamingAsync(req.Content, cancellationToken: ct).ConfigureAwait(false))
            {
                // 诊断：模型是否只返回了推理内容（推理模型常见）
                if (string.IsNullOrEmpty(update.Text) && update.Contents.Any(c => c is TextReasoningContent))
                {
                    hadReasoning = true;
                }
                var piece = update.Text;
                if (string.IsNullOrEmpty(piece))
                {
                    continue;
                }
                var remaining = MaxLength - full.Length;
                if (remaining <= 0)
                {
                    break;
                }
                if (piece.Length > remaining)
                {
                    piece = piece[..remaining];
                }
                full.Append(piece);
                await onDelta(piece).ConfigureAwait(false);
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
            // 区分：仅推理无正文（多为推理模型） vs 完全无内容
            var msg = hadReasoning
                ? "模型只返回了推理内容，未给出正文；请换用非推理模型或在设置页检查模型"
                : "模型未返回有效内容";
            throw new DomainException("ai_empty", msg);
        }
        return text;
    }

    /// <summary>系统提示词：约束只做内容润色，不推断元数据。</summary>
    private const string SystemPrompt =
        "你是一个文字润色助手。把用户输入的碎片念头改写成清晰、简洁、完整的事项描述。" +
        "要求：保留原意，不得编造用户未提及的信息；不要添加或推断日期、时间、截止日、象限、标签、分类、提醒等任何元数据；" +
        "不要加标题、列表符号、Markdown 或多余前缀，只输出润色后的纯文本；" +
        "输出语言与输入一致，保留用户原用的术语和专有名词；尽量精炼。";
}
