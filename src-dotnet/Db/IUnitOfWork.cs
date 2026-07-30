using System.Data;

namespace SmartVault.Sidecar.Db;

/// <summary>事务边界抽象：Service 通过它开启事务，不直接依赖具体连接。</summary>
public interface IUnitOfWork
{
    /// <summary>在共享连接上开启一个事务，由调用方提交 / 回滚。</summary>
    IDbTransaction BeginTransaction();
}

/// <summary>基于进程内复用 SQLite 连接（Database.Connection）的 IUnitOfWork 实现。</summary>
public sealed class SqliteUnitOfWork : IUnitOfWork
{
    /// <summary>在 Database.Connection 上开启事务。</summary>
    public IDbTransaction BeginTransaction() => Database.Connection.BeginTransaction();
}
