using System.Text;
using Azrng.Core;
using Azrng.Core.Enums;
using Azrng.Core.Extension;
using Azrng.Core.Helpers;
using Azrng.Dapper.Repository;
using SmartVault.Sidecar.Db;
using SmartVault.Sidecar.Handlers;
using SmartVault.Sidecar.Integrations;
using SmartVault.Sidecar.JsonRpc;
using SmartVault.Sidecar.Repositories;
using SmartVault.Sidecar.Services;

// stdout/stdin 强制 UTF-8，保证与 Electron 端 JSON-RPC 编码一致（Windows 默认是系统代码页）
Console.OutputEncoding = Encoding.UTF8;
Console.InputEncoding = Encoding.UTF8;

// 本地文件日志：Information 及以上落盘，保留天数沿用 Azrng.Core 默认（7 天）
CoreGlobalConfig.MinimumLevel = LogLevel.Information;
LocalLogHelper.LogInformation("sidecar 启动");

// 初始化 SQLite（建表 + 种子），复用连接
Database.Initialize();

var dapper = new DapperRepository(Database.Connection);
var itemRepo = new ItemRepository(dapper);
var tagRepo = new TagRepository(dapper);
var categoryRepo = new CategoryRepository(dapper);
var itemService = new ItemService(itemRepo);
var timelineService = new TimelineService(itemRepo);
var tagService = new TagService(tagRepo);
var categoryService = new CategoryService(categoryRepo, itemRepo, tagRepo);
var unitOfWork = new SqliteUnitOfWork();
var backupService = new BackupService(itemRepo, tagRepo, categoryRepo, unitOfWork);
var statsService = new StatsService(itemRepo, tagRepo, categoryRepo);
var webDavClient = new WebDavClient();
var syncService = new SyncService(backupService, webDavClient);
var writer = new JsonRpcWriter();
var openAiClient = new OpenAiClient();
var agentTools = new AgentTools(itemService, tagService, categoryService);
var aiAgentService = new AiAgentService(openAiClient, agentTools);

var routeProviders = new IRpcRouteProvider[]
{
    new ItemHandler(itemService),
    new TimelineHandler(timelineService),
    new TagHandler(tagService),
    new CategoryHandler(categoryService),
    new DataHandler(backupService, statsService),
    new SyncHandler(syncService),
    new AiHandler(aiAgentService, writer)
};

var dispatcher = new Dispatcher(routeProviders);

if (args.Contains("--dump-ipc-contract"))
{
    Console.WriteLine(RpcContractExporter.ExportJson(dispatcher.Routes));
    return;
}

var protocol = new JsonRpcProtocol(dispatcher, writer);

// 兜底：捕获未被 IPC 边界处理的异常，落盘后便于用户侧排查
AppDomain.CurrentDomain.UnhandledException += (_, e) =>
{
    if (e.ExceptionObject is Exception ex)
    {
        LocalLogHelper.LogCritical($"[unhandled] {ex.GetExceptionAndStack()}");
    }
};
TaskScheduler.UnobservedTaskException += (_, e) =>
{
    LocalLogHelper.LogError($"[unobserved] {e.Exception.GetExceptionAndStack()}");
    e.SetObserved();
};

using var cts = new CancellationTokenSource();
Console.CancelKeyPress += (_, e) =>
{
    e.Cancel = true;
    cts.Cancel();
};

// stdin/stdout JSON-RPC 主循环；业务日志走 stderr，错误另写本地日志文件
// Azrng.Core 后台定时刷盘并在进程退出时自动 flush，无需手动调用 FlushAsync
try
{
    await protocol.RunAsync(cts.Token);
}
catch (OperationCanceledException)
{
    // 收到取消信号（Ctrl+C / 主进程关闭），正常退出
}
catch (Exception ex)
{
    LocalLogHelper.LogCritical($"[fatal] {ex.GetExceptionAndStack()}");
}
