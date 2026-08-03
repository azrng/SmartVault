## [ERR-20260731-001] frontend_type_declaration_lookup

**Logged**: 2026-07-31T00:00:00+08:00
**Priority**: low
**Status**: resolved
**Area**: frontend

### Summary
查询 Electron 全局类型时误用了不存在的 `src/vite-env.d.ts`。

### Error
`Get-Content` 找不到 `src/vite-env.d.ts`。

### Context
- Command: `Get-Content -Raw -Encoding utf8 'src\\vite-env.d.ts'`
- 需要更新通知动作的 preload 类型。

### Suggested Fix
修改 Electron 全局 API 前，先通过文件清单定位实际声明文件。

### Resolution
- **Resolved**: 2026-07-31T00:00:00+08:00
- **Notes**: 改用项目文件清单定位真实声明文件。

## [ERR-20260731-002] temporary_smoke_cleanup_policy

**Logged**: 2026-07-31T00:00:00+08:00
**Priority**: low
**Status**: blocked
**Area**: tests

### Summary
删除 sidecar 验证临时目录的 `Remove-Item` 操作被执行环境安全策略拒绝。

### Error
PowerShell 命令在执行前被策略阻止，未删除任何文件。

### Context
- 目标：`C:\\Work\\github\\MyTask\\.tmp-t051-sidecar-smoke`
- 该目录仅含本次 JSON-RPC 验证生成的 SQLite 数据。

### Suggested Fix
由具有文件删除权限的本地终端移除该精确目录；不要改用绕过安全策略的命令。

## [ERR-20260731-003] dev_server_reachability

**Logged**: 2026-07-31T00:00:00+08:00
**Priority**: low
**Status**: resolved
**Area**: frontend

### Summary
`npm run dev` 启动后，5173 端口的 HTTP 请求被连接拒绝。

### Error
`Invoke-WebRequest http://127.0.0.1:5173` 返回目标计算机积极拒绝连接。

### Context
- 启动探测一度检测到 5173 端口监听。
- 后续 HTTP 检查失败，需确认 Vite / Electron 子进程是否提前退出。

### Suggested Fix
检查启动日志和进程状态，使用明确的 Vite host/port 参数重启后再次验证。

### Resolution
- **Resolved**: 2026-07-31T00:00:00+08:00
- **Notes**: Vite 只监听 IPv6 回环 `::1`；`http://[::1]:5173` 返回 200。

## [ERR-20260803-001] ai_test_remote_400

**Logged**: 2026-08-03T22:27:00+08:00
**Priority**: high
**Status**: in_progress
**Area**: backend

### Summary
AI 连接测试收到模型服务 HTTP 400，但界面仅显示状态码，无法定位上游拒绝原因。

### Error
```
Error invoking remote method 'ai:test': Error: 模型返回 400
```

### Context
- 设置页通过主进程调用 sidecar `ai.test`。
- sidecar 的 `AiAgentService.TestConnectionAsync` 捕获 `ClientResultException` 后只返回 `模型返回 {Status}`。
- 服务端可达；待确认 Base URL 是否为兼容 API 根路径、模型标识是否有效，或服务商是否拒绝当前请求参数。

### Suggested Fix
安全透传上游错误摘要（不含 API Key），并指导用户核验 Base URL 与模型名；确认后补充兼容性适配或配置校验。

### Metadata
- Reproducible: yes
- Related Files: src-dotnet/Services/AiAgentService.cs, main/ai.ts, src/features/settings/SettingsPage.tsx

---
