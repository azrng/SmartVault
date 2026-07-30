using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.Integrations;
using SmartVault.Sidecar.Models;

namespace SmartVault.Sidecar.Services;

/// <summary>
/// 坚果云数据同步编排：复用 BackupService 的导出 / 导入，结合 WebDavClient 上传 / 下载（全异步）。
/// 凭据由调用方（主进程）注入，本服务不持有也不持久化凭据。
/// </summary>
public sealed class SyncService
{
    private readonly BackupService _backup;
    private readonly WebDavClient _webdav;

    public SyncService(BackupService backup, WebDavClient webdav)
    {
        _backup = backup;
        _webdav = webdav;
    }

    /// <summary>测试 WebDAV 连接是否可达、凭据是否正确。</summary>
    public Task<SyncTestResultDto> TestConnectionAsync(SyncCredentialsRequest req, CancellationToken ct)
    {
        return _webdav.TestConnectionAsync(req.Url, req.User, req.Token, ct);
    }

    /// <summary>
    /// 导出当前数据为 ZIP 并上传到云端，随后清理超出保留数量的最旧备份。
    /// </summary>
    public async Task<BackupEntryDto> UploadBackupAsync(SyncUploadRequest req, CancellationToken ct)
    {
        if (req.KeepCount < 1)
        {
            req.KeepCount = 1;
        }

        var zip = await _backup.ExportZip(req.Settings).ConfigureAwait(false);
        var bytes = Convert.FromBase64String(zip.Base64);
        var name = BuildFileName();

        await _webdav.EnsureDirAsync(req.Url, req.User, req.Token, ct).ConfigureAwait(false);
        await _webdav.PutAsync(req.Url, req.User, req.Token, name, bytes, ct).ConfigureAwait(false);

        // 上传成功后再清理：避免删了旧的、新的又上传失败导致全空
        try
        {
            var all = await _webdav.ListBackupsAsync(req.Url, req.User, req.Token, ct).ConfigureAwait(false);
            foreach (var old in all.Skip(req.KeepCount))
            {
                try
                {
                    await _webdav.DeleteAsync(req.Url, req.User, req.Token, old.Name, ct).ConfigureAwait(false);
                }
                catch
                {
                    // 单个旧备份删除失败不影响整体上传结果
                }
            }
        }
        catch
        {
            // 清理阶段失败不影响本次上传成功的事实
        }

        return new BackupEntryDto
        {
            Name = name,
            ExportedAt = DateTime.UtcNow.ToString("o"),
            SizeBytes = bytes.Length,
            ItemCount = zip.ItemCount
        };
    }

    /// <summary>列出云端全部历史备份，按时间倒序。</summary>
    public Task<List<BackupEntryDto>> ListBackupsAsync(SyncCredentialsRequest req, CancellationToken ct)
    {
        return _webdav.ListBackupsAsync(req.Url, req.User, req.Token, ct);
    }

    /// <summary>下载指定云端备份并全量覆盖导入本地（不可自动回滚）。</summary>
    public async Task<ImportResultDto> RestoreAsync(SyncNameRequest req, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.Name))
        {
            throw new DomainException("invalid_params", "未选择要恢复的备份");
        }

        var bytes = await _webdav.DownloadAsync(req.Url, req.User, req.Token, req.Name, ct).ConfigureAwait(false);
        var base64 = Convert.ToBase64String(bytes);
        return await _backup.ImportFromZip(base64).ConfigureAwait(false);
    }

    /// <summary>删除云端指定备份。</summary>
    public async Task<SyncOkDto> DeleteBackupAsync(SyncNameRequest req, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.Name))
        {
            throw new DomainException("invalid_params", "未选择要删除的备份");
        }

        await _webdav.DeleteAsync(req.Url, req.User, req.Token, req.Name, ct).ConfigureAwait(false);
        return new SyncOkDto { Ok = true };
    }

    /// <summary>生成带本地时间戳的备份文件名（英文前缀，避免 URL 编码中文）。</summary>
    private static string BuildFileName()
    {
        var now = DateTime.Now;
        return $"smartvault-{now:yyyyMMdd-HHmmss}.zip";
    }
}
