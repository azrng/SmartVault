namespace SmartVault.Sidecar.Models.Ai;

/// <summary>取消操作结果。</summary>
public sealed class CancelResultDto
{
    /// <summary>是否成功发出取消信号（目标请求不存在也返回 true，幂等）。</summary>
    public bool Ok { get; set; } = true;
}
