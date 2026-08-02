# 创建时间可选 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让新建与编辑事项时都能自定义「创建时间」，默认当前本地时间、可改，存储为 UTC ISO。

**Architecture:** 在 `Item` 创建/编辑两条链路贯穿一个可选 `createdAt` 字段：后端 DTO 加 `string? CreatedAt`，`Service.Create` 用 `request.CreatedAt ?? now`，`Repository.Update` 用「条件更新」（非空才改）；通过 `gen:ipc` 重生成 TS 契约；前端 schema、`QuickCapture`、`ItemEditDialog`、mock 各加一处，复用既有 `isoToDatetimeLocal`/`datetimeLocalToIso` 做本地↔UTC 转换。

**Tech Stack:** .NET 8/9 sidecar（SQLite + Dapper）、Electron + React + TypeScript、React Hook Form + Zod、Vitest。

**前置规范：**
- 所有 commit 遵循 AGENTS 的 Conventional Commits：标题 `<type>(<scope>): <中文简述>`，正文补「任务/阶段/原因/变更/风险/AI」结构化字段，结尾附 `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`。
- 当前在 `master`（默认分支），Task 0 先建特性分支再开发。
- 后端无测试项目，按 backend-AGENTS 用 `dotnet build` + 前端联调等价验证；前端用 `npm run typecheck` 与 `vitest`。
- `gen:ipc` 会 `dotnet run`，因此 C# 改动（Task 1-3）须全部编译通过后才能在 Task 4 重生成契约。

---

## File Structure

后端：
- `src-dotnet/Models/Item/CreateItemRequest.cs` — 加 `CreatedAt` 字段
- `src-dotnet/Models/Item/UpdateItemRequest.cs` — 加 `CreatedAt` 字段
- `src-dotnet/Services/ItemService.cs` — `Create` 用 `request.CreatedAt`；`Update` 透传
- `src-dotnet/Repositories/IItemRepository.cs` — `Update` 签名加 `createdAt`
- `src-dotnet/Repositories/ItemRepository.cs` — `Update` 实现条件更新

前端：
- `src/lib/ipc/generated-contract.ts` — 自动生成，禁手改
- `src/schemas/item.ts` — 三处 schema 加 `createdAt`
- `src/lib/ipc/mockStore.ts` — `createItem`/`updateItem` 支持 `createdAt`
- `src/components/business/QuickCapture.tsx` — 新建弹窗加创建时间
- `src/components/business/ItemEditDialog.tsx` — 编辑弹窗加创建时间
- `src/lib/ipc/mockStore.test.ts` — 新增，覆盖 mock 层 createdAt 逻辑

---

## Task 0: 建特性分支

- [ ] **Step 1: 从 master 建分支**

```bash
git checkout -b feat/created-time-picker
```

---

## Task 1: 后端 DTO 新增 CreatedAt 字段

**Files:**
- Modify: `src-dotnet/Models/Item/CreateItemRequest.cs:14`
- Modify: `src-dotnet/Models/Item/UpdateItemRequest.cs:12`

- [ ] **Step 1: CreateItemRequest 末尾加字段**

在 `CategoryIds` 属性下一行追加：

```csharp
    public string? CreatedAt { get; set; }
```

改后末尾两行应为：
```csharp
    public List<string> CategoryIds { get; set; } = new();
    public string? CreatedAt { get; set; }
```

- [ ] **Step 2: UpdateItemRequest 末尾加字段**

在 `CategoryIds` 属性下一行追加：

```csharp
    public string? CreatedAt { get; set; }
```

改后末尾两行应为：
```csharp
    public List<string>? CategoryIds { get; set; }
    public string? CreatedAt { get; set; }
```

- [ ] **Step 3: 编译验证**

Run: `dotnet build src-dotnet/SmartVault.Sidecar.csproj`
Expected: Build succeeded，0 errors。

- [ ] **Step 4: Commit**

```bash
git add src-dotnet/Models/Item/CreateItemRequest.cs src-dotnet/Models/Item/UpdateItemRequest.cs
git commit -m "feat(item): 创建/更新请求体新增 createdAt 字段"
```

---

## Task 2: Service.Create 使用传入的创建时间

**Files:**
- Modify: `src-dotnet/Services/ItemService.cs:32-48`

- [ ] **Step 1: 改 Create 方法的 now/created 赋值**

把：
```csharp
        var now = DateTime.UtcNow.ToString("o");
        var item = new ItemDto
        {
```
改为：
```csharp
        var now = DateTime.UtcNow.ToString("o");
        var created = string.IsNullOrWhiteSpace(request.CreatedAt) ? now : request.CreatedAt;
        var item = new ItemDto
        {
```

- [ ] **Step 2: 把 CreatedAt/UpdatedAt 改为 created**

把对象初始化里的：
```csharp
            CreatedAt = now,
            UpdatedAt = now
```
改为：
```csharp
            CreatedAt = created,
            UpdatedAt = created
```

- [ ] **Step 3: 编译验证**

Run: `dotnet build src-dotnet/SmartVault.Sidecar.csproj`
Expected: Build succeeded。

- [ ] **Step 4: Commit**

```bash
git add src-dotnet/Services/ItemService.cs
git commit -m "feat(item): 创建事项支持自定义创建时间"
```

---

## Task 3: Repository.Update 支持条件更新创建时间

**Files:**
- Modify: `src-dotnet/Repositories/IItemRepository.cs:14`
- Modify: `src-dotnet/Repositories/ItemRepository.cs:236-271`
- Modify: `src-dotnet/Services/ItemService.cs:60-67`

- [ ] **Step 1: 接口 Update 签名加可选参数**

把 `IItemRepository.cs:14`：
```csharp
    Task Update(string id, string? content, string? dueAt, string? remindAt, List<string>? tagIds, List<string>? categoryIds, string? recurrence = null);
```
改为：
```csharp
    Task Update(string id, string? content, string? dueAt, string? remindAt, List<string>? tagIds, List<string>? categoryIds, string? recurrence = null, string? createdAt = null);
```

- [ ] **Step 2: 实现 Update 加参数 + 条件更新**

把 `ItemRepository.cs` 的 `Update` 方法签名：
```csharp
    public async Task Update(
        string id,
        string? content,
        string? dueAt,
        string? remindAt,
        List<string>? tagIds,
        List<string>? categoryIds,
        string? recurrence = null)
```
改为（追加最后一行参数）：
```csharp
    public async Task Update(
        string id,
        string? content,
        string? dueAt,
        string? remindAt,
        List<string>? tagIds,
        List<string>? categoryIds,
        string? recurrence = null,
        string? createdAt = null)
```

在方法体内、`if (recurrence != null) { ... }` 代码块之后、`p.Add("Id", id);` 之前，插入：
```csharp
            if (createdAt != null)
            {
                sets.Add("created_at = @CreatedAt");
                p.Add("CreatedAt", createdAt);
            }
```

- [ ] **Step 3: Service.Update 透传 request.CreatedAt**

把 `ItemService.cs` 的 `Update` 方法里：
```csharp
        await _items.Update(
            id,
            request.Content,
            request.DueAt,
            request.RemindAt,
            request.TagIds,
            request.CategoryIds,
            request.Recurrence is null ? null : NormalizeRecurrence(request.Recurrence)).ConfigureAwait(false);
```
改为（追加 `request.CreatedAt` 实参）：
```csharp
        await _items.Update(
            id,
            request.Content,
            request.DueAt,
            request.RemindAt,
            request.TagIds,
            request.CategoryIds,
            request.Recurrence is null ? null : NormalizeRecurrence(request.Recurrence),
            request.CreatedAt).ConfigureAwait(false);
```

- [ ] **Step 4: 编译验证**

Run: `dotnet build src-dotnet/SmartVault.Sidecar.csproj`
Expected: Build succeeded。

- [ ] **Step 5: Commit**

```bash
git add src-dotnet/Repositories/IItemRepository.cs src-dotnet/Repositories/ItemRepository.cs src-dotnet/Services/ItemService.cs
git commit -m "feat(item): 更新事项支持修改创建时间"
```

---

## Task 4: 重新生成前后端契约

**Files:**
- Modify(自动): `src/lib/ipc/generated-contract.ts`

- [ ] **Step 1: 跑契约生成**

Run: `npm run gen:ipc`
Expected: 输出 `[gen:ipc] 已生成 .../generated-contract.ts`，无报错。

- [ ] **Step 2: 确认生成结果含 createdAt**

Run: `git diff src/lib/ipc/generated-contract.ts`
Expected: `CreateItemRequest` 与 `UpdateItemRequest` 两个 interface 各新增一行 `createdAt?: string | null`。

- [ ] **Step 3: Commit**

```bash
git add src/lib/ipc/generated-contract.ts
git commit -m "chore(ipc): 重新生成前后端契约（createdAt）"
```

---

## Task 5: 前端 schema 加 createdAt

**Files:**
- Modify: `src/schemas/item.ts:6-13, 17-25, 28-33`

- [ ] **Step 1: createItemSchema 加字段**

在 `createItemSchema` 的 `categoryIds` 之后加一行：
```ts
  createdAt: z.string().nullish(),
```

- [ ] **Step 2: captureItemSchema 加字段**

在 `captureItemSchema` 的 `tagIds` 之后加一行：
```ts
  createdAt: z.string().default(''),
```

- [ ] **Step 3: updateItemSchema 加字段**

在 `updateItemSchema` 的 `categoryIds` 之后加一行：
```ts
  createdAt: z.string().nullish().optional(),
```

- [ ] **Step 4: 类型检查**

Run: `npm run typecheck`
Expected: 无错误。

- [ ] **Step 5: Commit**

```bash
git add src/schemas/item.ts
git commit -m "feat(item): 前端 schema 新增 createdAt 字段"
```

---

## Task 6: mock 层支持自定义创建时间（TDD）

**Files:**
- Test: `src/lib/ipc/mockStore.test.ts`（新建）
- Modify: `src/lib/ipc/mockStore.ts:205-235, 237-250`

- [ ] **Step 1: 写失败测试**

新建 `src/lib/ipc/mockStore.test.ts`：
```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { createItem, updateItem, _resetDb, listItems } from './mockStore'

describe('mockStore createdAt', () => {
  beforeEach(() => _resetDb())

  it('createItem 使用传入的 createdAt', () => {
    const item = createItem({ content: '补录', kind: 'note', createdAt: '2020-01-01T00:00:00.000Z' })
    expect(item.createdAt).toBe('2020-01-01T00:00:00.000Z')
    expect(item.updatedAt).toBe('2020-01-01T00:00:00.000Z')
  })

  it('createItem 不传 createdAt 时用当前时间', () => {
    const before = new Date().toISOString()
    const item = createItem({ content: '现在', kind: 'note' })
    const after = new Date().toISOString()
    expect(item.createdAt >= before).toBe(true)
    expect(item.createdAt <= after).toBe(true)
  })

  it('updateItem 传入 createdAt 时更新', () => {
    const created = createItem({ content: 'a', kind: 'note' })
    const updated = updateItem(created.id, { createdAt: '2019-01-01T00:00:00.000Z' })
    expect(updated?.createdAt).toBe('2019-01-01T00:00:00.000Z')
  })

  it('updateItem 不传 createdAt 时保持原值', () => {
    const created = createItem({ content: 'a', kind: 'note', createdAt: '2020-01-01T00:00:00.000Z' })
    const updated = updateItem(created.id, { content: 'b' })
    expect(updated?.createdAt).toBe('2020-01-01T00:00:00.000Z')
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx vitest run src/lib/ipc/mockStore.test.ts`
Expected: 失败 —— `createItem`/`updateItem` 的 payload 类型与逻辑尚不支持 `createdAt`。

- [ ] **Step 3: createItem 支持 createdAt**

把 `mockStore.ts` 的 `CreatePayload` 接口：
```ts
interface CreatePayload {
  content: string
  kind: 'note' | 'todo'
  quadrant?: string | null
  dueAt?: string | null
  progress?: number
  tagIds?: string[]
  categoryIds?: string[]
}
```
改为（末尾加字段）：
```ts
interface CreatePayload {
  content: string
  kind: 'note' | 'todo'
  quadrant?: string | null
  dueAt?: string | null
  progress?: number
  tagIds?: string[]
  categoryIds?: string[]
  createdAt?: string
}
```

把 `createItem` 函数体的第一行：
```ts
  const ts = nowIso()
```
改为：
```ts
  const ts = payload.createdAt ?? nowIso()
```
（`createdAt: ts` 与 `updatedAt: ts` 保持不变，二者仍相等，与后端一致。）

- [ ] **Step 4: updateItem 支持 createdAt**

把 `updateItem` 的签名：
```ts
export function updateItem(
  id: string,
  patch: Partial<Pick<Item, 'content' | 'dueAt' | 'tagIds' | 'categoryIds'>>
): Item | null {
```
改为：
```ts
export function updateItem(
  id: string,
  patch: Partial<Pick<Item, 'content' | 'dueAt' | 'tagIds' | 'categoryIds' | 'createdAt'>>
): Item | null {
```

在 `if (patch.categoryIds !== undefined) item.categoryIds = patch.categoryIds` 之后、`item.updatedAt = nowIso()` 之前，插入：
```ts
  if (patch.createdAt) item.createdAt = patch.createdAt
```

- [ ] **Step 5: 跑测试确认通过**

Run: `npx vitest run src/lib/ipc/mockStore.test.ts`
Expected: 4 passed。

- [ ] **Step 6: Commit**

```bash
git add src/lib/ipc/mockStore.ts src/lib/ipc/mockStore.test.ts
git commit -m "test(item): mock 层覆盖自定义创建时间"
```

---

## Task 7: QuickCapture 新建弹窗加创建时间

**Files:**
- Modify: `src/components/business/QuickCapture.tsx`

- [ ] **Step 1: import 补 isoToDatetimeLocal**

在已有的 `datetimeLocalToIso` 导入处，把：
```ts
import { datetimeLocalToIso, ... } from '@/lib/utils/date'
```
改为同时导入 `isoToDatetimeLocal`（与 `datetimeLocalToIso` 同文件；保留原有其它具名导入）。

- [ ] **Step 2: DEFAULT_VALUES 加 createdAt**

在 `DEFAULT_VALUES` 对象的 `tagIds: []` 之后加：
```ts
  createdAt: '',
```

- [ ] **Step 3: 打开时预填当前本地时间**

在 `useEffect`（`if (open)` 分支）里，`setRecurrence('none')` 之后加：
```ts
      setValue('createdAt', isoToDatetimeLocal(new Date().toISOString()))
```

- [ ] **Step 4: 表单 UI 加创建时间输入**

在「类型切换」`Controller`（`记录/待办` 按钮）之后、`{kind === 'todo' ? (...) : null}` 待办选项块之前，插入：
```tsx
          {/* 创建时间：默认当前时间，可改以补录 */}
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">创建时间</Label>
            <Input type="datetime-local" {...register('createdAt')} className="w-full bg-card" />
          </div>
```

- [ ] **Step 5: onSubmit 传 createdAt**

在 `createItem.mutate({ ... })` 的 payload 里，`tagIds: values.tagIds ?? []` 之后加：
```ts
        createdAt: datetimeLocalToIso(values.createdAt) ?? undefined
```

- [ ] **Step 6: 类型检查**

Run: `npm run typecheck`
Expected: 无错误。

- [ ] **Step 7: 手动 smoke**

Run: `npm run dev`，打开快速记录（`Ctrl+Enter` 触发或快捷键），确认：创建时间默认填当前本地时间；改成过去时间提交后，事项在列表中按该时间排序。
Expected: 行为符合预期。

- [ ] **Step 8: Commit**

```bash
git add src/components/business/QuickCapture.tsx
git commit -m "feat(capture): 快速记录支持选择创建时间"
```

---

## Task 8: ItemEditDialog 编辑弹窗加创建时间

**Files:**
- Modify: `src/components/business/ItemEditDialog.tsx`

- [ ] **Step 1: import 补 isoToDatetimeLocal**

在已有的日期工具导入处，把 `datetimeLocalToIso` 同行的导入扩展为同时包含 `isoToDatetimeLocal`。

- [ ] **Step 2: 加 createdAt state**

在 `const [progress, setProgress] = useState(item.progress ?? 0)` 之后加：
```tsx
  const [createdAt, setCreatedAt] = useState('')
```

- [ ] **Step 3: 打开时预填原创建时间**

在 `useEffect`（`if (open)` 分支）里，`setProgress(item.progress ?? 0)` 之后加：
```tsx
      setCreatedAt(isoToDatetimeLocal(item.createdAt))
```

- [ ] **Step 4: 表单 UI 加创建时间**

在「内容」`Textarea` 区块之后、`{item.kind === 'todo' ? (...) : null}` 待办选项块之前，插入：
```tsx
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">创建时间</Label>
            <Input
              type="datetime-local"
              value={createdAt}
              onChange={(e) => setCreatedAt(e.target.value)}
              className="w-full bg-card"
            />
          </div>
```

- [ ] **Step 5: handleSave 的 patch 加 createdAt**

在 `update.mutate({ id: item.id, patch: { ... } })` 的 patch 里，`categoryIds` 之后加：
```tsx
          createdAt: datetimeLocalToIso(createdAt)
```

- [ ] **Step 6: 类型检查**

Run: `npm run typecheck`
Expected: 无错误。

- [ ] **Step 7: 手动 smoke**

Run: `npm run dev`，打开任一事项的编辑弹窗，把创建时间改成过去某时刻并保存，确认列表按新时间排序、时间轴分组归位。
Expected: 行为符合预期。

- [ ] **Step 8: Commit**

```bash
git add src/components/business/ItemEditDialog.tsx
git commit -m "feat(item): 编辑弹窗支持修改创建时间"
```

---

## Task 9: 全量回归与收口

- [ ] **Step 1: 前端全量校验**

Run: `npm run typecheck && npm run test`
Expected: typecheck 无错误；vitest 全绿（含新增 mockStore.test.ts）。

- [ ] **Step 2: 后端编译**

Run: `dotnet build src-dotnet/SmartVault.Sidecar.csproj`
Expected: Build succeeded。

- [ ] **Step 3: 应用构建冒烟（可选，验证打包链路不破）**

Run: `npm run build`
Expected: 构建成功。

- [ ] **Step 4: 同步 TASK.md**

在 `TASK.md` 记录本次任务（任务 ID、名称、状态、更新时间），按清理规则保留最近 5 条 DONE。

- [ ] **Step 5: 最终确认无遗漏改动**

Run: `git status`
Expected: 工作区干净（所有改动均已提交）。
