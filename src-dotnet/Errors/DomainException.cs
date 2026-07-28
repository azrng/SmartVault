namespace SmartVault.Sidecar.Errors;

/// <summary>
/// 业务异常：在 IPC 边界转换为稳定的 JSON-RPC error。
/// </summary>
public sealed class DomainException : Exception
{
    public string Code { get; }

    public DomainException(string code, string message)
        : base(message)
    {
        Code = code;
    }
}
