namespace SmartVault.Sidecar.Models.Ai;

/// <summary>AI 内容美化结果：最终润色文本与是否被中途取消。</summary>
public sealed class BeautifyResultDto
{
    /// <summary>润色后的最终文本（取消时为已累积的部分）。</summary>
    public string Text { get; set; } = string.Empty;

    /// <summary>是否被取消（用户停止 / 关闭弹窗 / 手动编辑触发的中止）。</summary>
    public bool Cancelled { get; set; }
}
