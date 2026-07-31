using SmartVault.Sidecar.JsonRpc;
using SmartVault.Sidecar.Models;
using SmartVault.Sidecar.Services;

namespace SmartVault.Sidecar.Handlers;

/// <summary>坚果云数据同步 IPC Handler：sync.*。</summary>
public sealed class SyncHandler : IRpcRouteProvider
{
    private readonly SyncService _service;
    private readonly IReadOnlyCollection<RpcRoute> _routes;

    public SyncHandler(SyncService service)
    {
        _service = service;
        _routes = new RpcRoute[]
        {
            RpcRoute.For<SyncCredentialsRequest, SyncTestResultDto>("sync.testConnection", _service.TestConnectionAsync),
            RpcRoute.For<SyncUploadRequest, BackupEntryDto>("sync.uploadBackup", _service.UploadBackupAsync),
            RpcRoute.For<SyncCredentialsRequest, List<BackupEntryDto>>("sync.listBackups", _service.ListBackupsAsync),
            RpcRoute.For<SyncNameRequest, ImportResultDto>("sync.restore", _service.RestoreAsync),
            RpcRoute.For<SyncNameRequest, SyncOkDto>("sync.deleteBackup", _service.DeleteBackupAsync)
        };
    }

    public IReadOnlyCollection<RpcRoute> Routes => _routes;
}
