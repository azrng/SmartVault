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
    /// <param name="method">方法名。</param>
    /// <param name="p">请求 params。</param>
    /// <param name="ct">取消标记。</param>
    /// <returns>导出包、导入结果或统计摘要。</returns>
    /// <remarks>
    /// data.export — 导出逻辑备份对象 BackupDto（含归档）；
    /// data.exportZip — 导出 ZIP 包（base64），返回 BackupZipDto；
    /// data.import — 全量覆盖导入，params={ mode, backup }，目前仅 mode=replace；
    /// data.importZip — 从 ZIP base64 全量覆盖导入，params={ mode, base64 }；
    /// stats.summary — 统计仪表盘数据，返回 StatsSummaryDto。
    /// </remarks>
    public Task<object?> HandleAsync(string method, JsonElement? p, CancellationToken ct)
    {
        object? result = method switch
        {
            "data.export" => _backup.Export(HandlerParams.Parse<ExportSettingsRequest>(p).Settings),
            "data.exportZip" => _backup.ExportZip(HandlerParams.Parse<ExportSettingsRequest>(p).Settings),
            "data.import" => Import(p),
            "data.importZip" => ImportZip(p),
            "stats.summary" => _stats.GetStats(),
            _ => throw new DomainException("method_not_found", $"未知方法: {method}")
        };
        return Task.FromResult<object?>(result);
    }

    /// <summary>解析 import 请求并执行全量覆盖。</summary>
    private ImportResultDto Import(JsonElement? p)
    {
        var req = HandlerParams.Parse<ImportBackupRequest>(p);
        if (!string.Equals(req.Mode, "replace", StringComparison.OrdinalIgnoreCase))
        {
            throw new DomainException("invalid_params", "目前仅支持 mode=replace 全量覆盖导入");
        }
        return _backup.ImportReplace(req.Backup);
    }

    /// <summary>解析 importZip 请求并执行全量覆盖。</summary>
    private ImportResultDto ImportZip(JsonElement? p)
    {
        var req = HandlerParams.Parse<ImportZipRequest>(p);
        if (!string.Equals(req.Mode, "replace", StringComparison.OrdinalIgnoreCase))
        {
            throw new DomainException("invalid_params", "目前仅支持 mode=replace 全量覆盖导入");
        }
        return _backup.ImportFromZip(req.Base64);
    }
}
