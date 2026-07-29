using System.Text.Json;
using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.Models;
using SmartVault.Sidecar.Services;

namespace SmartVault.Sidecar.Handlers;

/// <summary>坚果云数据同步 IPC Handler：sync.*。</summary>
public sealed class SyncHandler
{
    private readonly SyncService _service;

    public SyncHandler(SyncService service)
    {
        _service = service;
    }

    /// <summary>
    /// 处理数据同步相关 JSON-RPC 方法。
    /// </summary>
    /// <param name="method">方法名。</param>
    /// <param name="p">请求 params（含主进程注入的 WebDAV 凭据）。</param>
    /// <param name="ct">取消标记。</param>
    /// <returns>测试结果、备份条目、导入结果或简单成功标识。</returns>
    /// <remarks>
    /// sync.testConnection — 测试 WebDAV 连接，params 含 url/user/token（主进程注入），返回 SyncTestResultDto；
    /// sync.uploadBackup — 导出并上传备份，params 含凭据 + keepCount，返回 BackupEntryDto；
    /// sync.listBackups — 列出云端历史备份，返回 BackupEntryDto[]；
    /// sync.restore — 下载指定备份并全量覆盖导入，params={ name }，返回 ImportResultDto；
    /// sync.deleteBackup — 删除指定云端备份，params={ name }，返回 SyncOkDto。
    /// </remarks>
    public async Task<object?> HandleAsync(string method, JsonElement? p, CancellationToken ct)
    {
        return method switch
        {
            "sync.testConnection" => (object)await _service.TestConnectionAsync(HandlerParams.Parse<SyncCredentialsRequest>(p), ct),
            "sync.uploadBackup" => (object)await _service.UploadBackupAsync(HandlerParams.Parse<SyncUploadRequest>(p), ct),
            "sync.listBackups" => (object)await _service.ListBackupsAsync(HandlerParams.Parse<SyncCredentialsRequest>(p), ct),
            "sync.restore" => (object)await _service.RestoreAsync(HandlerParams.Parse<SyncNameRequest>(p), ct),
            "sync.deleteBackup" => (object)await _service.DeleteBackupAsync(HandlerParams.Parse<SyncNameRequest>(p), ct),
            _ => throw new DomainException("method_not_found", $"未知方法: {method}")
        };
    }
}
