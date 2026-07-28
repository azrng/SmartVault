using System.Text.Json;
using SmartVault.Sidecar.Errors;
using SmartVault.Sidecar.Models;
using SmartVault.Sidecar.Services;

namespace SmartVault.Sidecar.Handlers;

public sealed class DataHandler
{
    private readonly DataService _service;

    public DataHandler(DataService service)
    {
        _service = service;
    }

    public Task<object?> HandleAsync(string method, JsonElement? p, CancellationToken ct)
    {
        object? result = method switch
        {
            "data.export" => _service.Export(),
            "data.exportZip" => _service.ExportZip(),
            "data.import" => Import(p),
            "data.importZip" => ImportZip(p),
            "stats.summary" => _service.GetStats(),
            _ => throw new DomainException("method_not_found", $"未知方法: {method}")
        };
        return Task.FromResult<object?>(result);
    }

    private ImportResultDto Import(JsonElement? p)
    {
        var req = HandlerParams.Parse<ImportBackupRequest>(p);
        if (!string.Equals(req.Mode, "replace", StringComparison.OrdinalIgnoreCase))
        {
            throw new DomainException("invalid_params", "目前仅支持 mode=replace 全量覆盖导入");
        }
        return _service.ImportReplace(req.Backup);
    }

    private ImportResultDto ImportZip(JsonElement? p)
    {
        var req = HandlerParams.Parse<ImportZipRequest>(p);
        if (!string.Equals(req.Mode, "replace", StringComparison.OrdinalIgnoreCase))
        {
            throw new DomainException("invalid_params", "目前仅支持 mode=replace 全量覆盖导入");
        }
        return _service.ImportFromZip(req.Base64);
    }
}
