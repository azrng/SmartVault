using System.Text;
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

// 初始化 SQLite（建表 + 种子），复用连接
Database.Initialize();

var dapper = new DapperRepository(Database.Connection);
var itemRepo = new ItemRepository(dapper);
var tagRepo = new TagRepository(dapper);
var categoryRepo = new CategoryRepository(dapper);
var itemService = new ItemService(itemRepo);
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

using var cts = new CancellationTokenSource();
Console.CancelKeyPress += (_, e) =>
{
    e.Cancel = true;
    cts.Cancel();
};

// stdin/stdout JSON-RPC 主循环；日志走 stderr
await protocol.RunAsync(cts.Token);
