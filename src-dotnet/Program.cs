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
var dataService = new DataService(itemRepo, tagRepo, categoryRepo);
var webDavClient = new WebDavClient();
var syncService = new SyncService(dataService, webDavClient);
var writer = new JsonRpcWriter();
var aiService = new AiService(new OpenAiClient());

var dispatcher = new Dispatcher(
    new ItemHandler(new ItemService(itemRepo)),
    new TagHandler(new TagService(tagRepo)),
    new CategoryHandler(new CategoryService(categoryRepo, itemRepo, tagRepo)),
    new DataHandler(dataService),
    new SyncHandler(syncService),
    new AiHandler(aiService, writer));

var protocol = new JsonRpcProtocol(dispatcher, writer);

using var cts = new CancellationTokenSource();
Console.CancelKeyPress += (_, e) =>
{
    e.Cancel = true;
    cts.Cancel();
};

// stdin/stdout JSON-RPC 主循环；日志走 stderr
await protocol.RunAsync(cts.Token);
