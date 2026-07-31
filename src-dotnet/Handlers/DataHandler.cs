using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.JsonRpc;
using SmartVault.Sidecar.Models;
using SmartVault.Sidecar.Services;

namespace SmartVault.Sidecar.Handlers;

/// <summary>数据备份 / 统计 IPC Handler：data.* 与 stats.*。</summary>
public sealed class DataHandler : IRpcRouteProvider
{
    private readonly BackupService _backup;
    private readonly StatsService _stats;
    private readonly IReadOnlyCollection<RpcRoute> _routes;

    public DataHandler(BackupService backup, StatsService stats)
    {
        _backup = backup;
        _stats = stats;
        _routes = new RpcRoute[]
        {
            RpcRoute.For<ExportSettingsRequest, BackupDto>("data.export", (req, _) => _backup.Export(req.Settings)),
            RpcRoute.For<ExportSettingsRequest, BackupZipDto>("data.exportZip", (req, _) => _backup.ExportZip(req.Settings)),
            RpcRoute.For<ImportBackupRequest, ImportResultDto>("data.import", (req, _) => Import(req)),
            RpcRoute.For<ImportZipRequest, ImportResultDto>("data.importZip", (req, _) => ImportZip(req)),
            RpcRoute.NoParams<StatsSummaryDto>("stats.summary", _ => _stats.GetStats())
        };
    }

    public IReadOnlyCollection<RpcRoute> Routes => _routes;

    /// <summary>解析 import 请求并执行全量覆盖。</summary>
    private async Task<ImportResultDto> Import(ImportBackupRequest req)
    {
        if (!string.Equals(req.Mode, "replace", StringComparison.OrdinalIgnoreCase))
        {
            throw new DomainException("invalid_params", "目前仅支持 mode=replace 全量覆盖导入");
        }
        return await _backup.ImportReplace(req.Backup).ConfigureAwait(false);
    }

    /// <summary>解析 importZip 请求并执行全量覆盖。</summary>
    private async Task<ImportResultDto> ImportZip(ImportZipRequest req)
    {
        if (!string.Equals(req.Mode, "replace", StringComparison.OrdinalIgnoreCase))
        {
            throw new DomainException("invalid_params", "目前仅支持 mode=replace 全量覆盖导入");
        }
        return await _backup.ImportFromZip(req.Base64).ConfigureAwait(false);
    }
}
