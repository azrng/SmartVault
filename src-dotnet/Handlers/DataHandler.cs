using System.Text.Json;
using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.Models;
using SmartVault.Sidecar.Services;

namespace SmartVault.Sidecar.Handlers;

/// <summary>数据备份 / 统计 IPC Handler：data.* 与 stats.*。</summary>
public sealed class DataHandler
{
    private readonly BackupService _backup;
    private readonly StatsService _stats;

    public DataHandler(BackupService backup, StatsService stats)
    {
        _backup = backup;
        _stats = stats;
    }

    /// <summary>
    /// 处理备份与统计相关 JSON-RPC 方法。
    /// </summary>
    /// <remarks>
    /// data.export — 导出逻辑备份对象 BackupDto（含归档）；
    /// data.exportZip — 导出 ZIP 包（base64），返回 BackupZipDto；
    /// data.import — 全量覆盖导入，params={ mode, backup }，目前仅 mode=replace；
    /// data.importZip — 从 ZIP base64 全量覆盖导入，params={ mode, base64 }；
    /// stats.summary — 统计仪表盘数据，返回 StatsSummaryDto。
    /// </remarks>
    public async Task<object?> HandleAsync(string method, JsonElement? p, CancellationToken ct)
    {
        return method switch
        {
            "data.export" => await _backup.Export(HandlerParams.Parse<ExportSettingsRequest>(p).Settings).ConfigureAwait(false),
            "data.exportZip" => await _backup.ExportZip(HandlerParams.Parse<ExportSettingsRequest>(p).Settings).ConfigureAwait(false),
            "data.import" => await Import(p).ConfigureAwait(false),
            "data.importZip" => await ImportZip(p).ConfigureAwait(false),
            "stats.summary" => await _stats.GetStats().ConfigureAwait(false),
            _ => throw new DomainException("method_not_found", $"未知方法: {method}")
        };
    }

    /// <summary>解析 import 请求并执行全量覆盖。</summary>
    private async Task<ImportResultDto> Import(JsonElement? p)
    {
        var req = HandlerParams.Parse<ImportBackupRequest>(p);
        if (!string.Equals(req.Mode, "replace", StringComparison.OrdinalIgnoreCase))
        {
            throw new DomainException("invalid_params", "目前仅支持 mode=replace 全量覆盖导入");
        }
        return await _backup.ImportReplace(req.Backup).ConfigureAwait(false);
    }

    /// <summary>解析 importZip 请求并执行全量覆盖。</summary>
    private async Task<ImportResultDto> ImportZip(JsonElement? p)
    {
        var req = HandlerParams.Parse<ImportZipRequest>(p);
        if (!string.Equals(req.Mode, "replace", StringComparison.OrdinalIgnoreCase))
        {
            throw new DomainException("invalid_params", "目前仅支持 mode=replace 全量覆盖导入");
        }
        return await _backup.ImportFromZip(req.Base64).ConfigureAwait(false);
    }
}
