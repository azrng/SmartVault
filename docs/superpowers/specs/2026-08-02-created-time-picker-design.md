# 创建时间可选 — 功能设计

- 日期：2026-08-02
- 状态：待评审（v2：含编辑）
- 类型：功能增强（单字段，跨前后端，覆盖新建与编辑）

## 背景与动机

新建记录/待办时，创建时间被固定为服务器当前时间（`DateTime.UtcNow`），用户无法补充过去某刻发生的记录或待办，也无法事后修正已有事项的创建时间。希望创建时间默认为当前时间、但可手动修改，**在新建和编辑两个入口都支持**。

## 目标

- 快速记录弹窗（QuickCapture，新建）：新增「创建时间」字段，默认填当前本地时间，可改。
- 编辑弹窗（ItemEditDialog，编辑已有事项）：新增「创建时间」字段，预填该事项已有创建时间，可改。
- 记录（note）与待办（todo）均支持。
- 提交后按所选时间持久化 `created_at`。

## 非目标

- 不限制创建时间不能为未来（KISS，个人工具，用户自洽）。
- 不改动 AI Agent 自动创建事项的链路（走后端，不涉及用户手选）。

## 时间显示与存储约定（重要）

- **用户看到/选择的始终是本地时间**：输入框用 `<Input type="datetime-local">`，预填用 `isoToDatetimeLocal(...)`，提交用 `datetimeLocalToIso(...)` 转回 ISO。
- **存储为 UTC ISO**：与项目所有时间字段（截止时间、完成时间等）既有约定一致；读取时再转本地显示，体验上一直是本地时间。
- 「默认当前时间」即「当前本地时间」。

## 现状（写死点）

新建链路：
- 后端 `ItemService.Create`（`ItemService.cs:32-47`）：`var now = DateTime.UtcNow`，`CreatedAt = now`、`UpdatedAt = now`。
- `CreateItemRequest`（`CreateItemRequest.cs` / `generated-contract.ts:114`）：无 `createdAt`。
- 前端 `captureItemSchema`（`schemas/item.ts:17`）、mock `createItem`（`mockStore.ts:215`）：均用当前时间写死。

编辑链路：
- `UpdateItemRequest`（`UpdateItemRequest.cs` / `generated-contract.ts:321`）：无 `createdAt`。
- `ItemRepository.Update`（`ItemRepository.cs:236`）：无 `createdAt` 参数。
- 前端 `ItemEditDialog`（`ItemEditDialog.tsx`）：无创建时间字段。

## 可复用件

- 前端时区转换：`datetimeLocalToIso`（`date.ts:83`，本地→UTC）、`isoToDatetimeLocal`（`date.ts:75`，UTC→本地，用于预填）。**均已存在，无需新增。**
- `ItemEditDialog` 预填截止时间已用 `isoToDatetimeLocal(item.dueAt)`（`ItemEditDialog.tsx:55`），创建时间可照搬。

## 方案

「创建时间」作为可选字段贯穿新建与编辑两条链路：前端始终显示、按场景预填（新建=当前本地时间；编辑=原创建时间）；提交时随 payload 传后端；后端 DTO 新增可选 `CreatedAt`，新建用 `request.CreatedAt ?? now`，编辑用「条件更新」（传 null 不改）。

## 改动清单

### 后端 — 新建链路

1. `src-dotnet/Models/Item/CreateItemRequest.cs`：新增 `public string? CreatedAt { get; set; }`。
2. `src-dotnet/Services/ItemService.cs` 的 `Create`：
   - 保留 `var now = DateTime.UtcNow.ToString("o");`
   - 新增 `var created = string.IsNullOrWhiteSpace(request.CreatedAt) ? now : request.CreatedAt;`
   - `CreatedAt = created, UpdatedAt = created`（保持「新建时两者相等」的现状语义）。

### 后端 — 编辑链路

3. `src-dotnet/Models/Item/UpdateItemRequest.cs`：新增 `public string? CreatedAt { get; set; }`。
4. `src-dotnet/Repositories/IItemRepository.cs` + `ItemRepository.cs` 的 `Update`：
   - 签名追加可选参数 `string? createdAt = null`。
   - 在事务内条件更新（与 `content`/`recurrence` 同模式）：`if (createdAt is not null) { sets.Add("created_at = @CreatedAt"); p.Add("CreatedAt", createdAt); }`。
   - `updated_at` 维持现状（始终置为 `now`）：编辑改了创建时间，`updated_at` 自然更新为当下，二者不再相等属正常。
5. `src-dotnet/Services/ItemService.cs` 的 `Update`：把 `request.CreatedAt` 透传给 `_items.Update(...)`（追加到调用参数）。

### 后端 — 契约

6. 重跑 `node scripts/gen-ipc-contract.mjs` → `generated-contract.ts`：`CreateItemRequest` 与 `UpdateItemRequest` 各自补上 `createdAt?: string | null`。

### 前端 — 新建链路

7. `src/schemas/item.ts`：
   - `captureItemSchema` 加 `createdAt: z.string().default('')`。
   - `createItemSchema` 同步加 `createdAt: z.string().nullish()`（保持一致）。
8. `src/components/business/QuickCapture.tsx`：
   - 在「类型切换」与「标签」之间新增一行 `<Input type="datetime-local" {...register('createdAt')} />`（note/todo 都显示）。
   - `DEFAULT_VALUES.createdAt = ''`（占位）。
   - `open` 的 `useEffect` 里 `setValue('createdAt', isoToDatetimeLocal(new Date().toISOString()))` 动态预填当前本地时间（不用模块常量，避免应用长时间运行后默认值过期）。
   - `onSubmit` 增加 `createdAt: datetimeLocalToIso(values.createdAt) ?? undefined`（空则不传，后端兜底 now）。
9. `src/lib/ipc/mockStore.ts` 的 `createItem`：`CreatePayload` 加 `createdAt?: string`；`createdAt: payload.createdAt ?? nowIso()`。

### 前端 — 编辑链路

10. `src/components/business/ItemEditDialog.tsx`：
    - 新增 `const [createdAt, setCreatedAt] = useState('')`。
    - `open` 的 `useEffect` 里 `setCreatedAt(isoToDatetimeLocal(item.createdAt))` 预填原创建时间。
    - UI：在「内容」下方、「待办选项」上方新增一行创建时间输入框（note/todo 都显示，与 QuickCapture 位置一致）。
    - `handleSave` 的 `patch` 增加 `createdAt: datetimeLocalToIso(createdAt)`。
11. `src/lib/ipc/mockStore.ts` 的 `updateItem`：`patch` 类型加 `createdAt?: string | null`；`if (patch.createdAt) item.createdAt = patch.createdAt`（与后端「非空才改」等价，清空/不传都不改）。
12. `src/schemas/item.ts` 的 `updateItemSchema`（可选，保持一致，即使当前未被 ItemEditDialog 使用）：加 `createdAt: z.string().nullish().optional()`。

### date.ts

无需改动。

## 数据流

新建：用户选本地时间 → `datetimeLocalToIso` → UTC ISO → `ipc.item.create({ ..., createdAt })` → `ItemService.Create` 写 `created_at`/`updated_at`。

编辑：用户改本地时间 → `datetimeLocalToIso` → UTC ISO → `ipc.item.update(id, { ..., createdAt })` → `ItemService.Update` → `ItemRepository.Update` 条件更新 `created_at`，`updated_at` 置为当下。

列表默认按 `created_at DESC` 排序，所选时间会直接影响排序位置（符合补录/修正预期）。

## 边界决策

| 项 | 决策 |
|---|---|
| 范围 | note + todo 均支持；新建 + 编辑两个入口 |
| 粒度 | 日期 + 时分（datetime-local） |
| 时间显示 | 始终本地时间 |
| 时间存储 | UTC ISO（项目既有约定） |
| 未来时间 | 不限制、不校验 |
| 新建 UpdatedAt 初始值 | = 最终 createdAt |
| 编辑时 UpdatedAt | 维持现状（= now） |
| 编辑时清空创建时间 | 后端「传 null 不改」，保持原值；前端预填原值，正常不会清空 |
| 新建默认值计算时机 | 弹窗打开时动态取当前本地时间 |

## 测试（建议，plan 阶段细化）

- 后端：
  - `ItemService.Create` —— 传 `CreatedAt` 用之；不传/空用 now。
  - `ItemRepository.Update` —— 传 `createdAt` 更新；不传/空不改。
- 前端：
  - QuickCapture smoke —— 能修改创建时间并提交，列表按新时间排序。
  - ItemEditDialog smoke —— 能修改已有事项创建时间并保存。
- 回归：现有新建/编辑流程（不改时间）行为不变。

## 风险

- 客户端时钟偏差：新建默认值取自客户端，若时钟不准，不改时间的记录创建时间会偏。桌面单机场景可接受。
- 排序/统计联动：改创建时间会影响列表排序与「最近 7 天创建」等统计——属预期行为，非缺陷。
- 编辑改创建时间后 `updated_at` 会刷新为当下（与新建「两者相等」不同）；语义上「最后修改时间」如此是正确的。

## 涉及文件

后端：
- `src-dotnet/Models/Item/CreateItemRequest.cs`
- `src-dotnet/Models/Item/UpdateItemRequest.cs`
- `src-dotnet/Services/ItemService.cs`（Create + Update）
- `src-dotnet/Repositories/IItemRepository.cs`
- `src-dotnet/Repositories/ItemRepository.cs`（Update）

前端：
- `src/lib/ipc/generated-contract.ts`（自动生成）
- `src/schemas/item.ts`
- `src/components/business/QuickCapture.tsx`
- `src/components/business/ItemEditDialog.tsx`
- `src/lib/ipc/mockStore.ts`（createItem + updateItem）
