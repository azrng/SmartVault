namespace SmartVault.Sidecar.Models;

/// <summary>data.importZip 请求：ZIP 的 base64 与导入模式。</summary>
public sealed class ImportZipRequest
{
    public string Mode { get; set; } = "replace";
    public string Base64 { get; set; } = string.Empty;
}
