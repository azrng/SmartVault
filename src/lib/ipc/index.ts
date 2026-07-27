import * as store from './mockStore'
import type { Category, CategoryDetail, Item, ItemQuery, Tag } from '@/types'

/**
 * 前端统一 IPC 调用层。方法命名与 doc/design/设计文档.md 的 JSON-RPC method 对齐。
 *
 * 阶段 1：由本地 mockStore 提供数据（带模拟延迟，便于观察 loading 态）。
 * 阶段 2：将每个方法实现改为 window.ipc.invoke('<method>', payload)，
 *         由 Electron 主进程转发到 .NET sidecar，签名保持不变。
 */

export interface IpcError {
  code: string
  message: string
}

function error(code: string, message: string): IpcError {
  return { code, message }
}

const delay = (ms = 120): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

type CreatePayload = Parameters<typeof store.createItem>[0]
type UpdatePayload = Parameters<typeof store.updateItem>[1]

export const ipc = {
  item: {
    async list(query: ItemQuery): Promise<Item[]> {
      await delay()
      return store.listItems(query)
    },
    async create(payload: CreatePayload): Promise<Item> {
      await delay(80)
      return store.createItem(payload)
    },
    async update(id: string, patch: UpdatePayload): Promise<Item> {
      await delay(80)
      const result = store.updateItem(id, patch)
      if (!result) throw error('not_found', '事项不存在')
      return result
    },
    async convert(
      id: string,
      targetKind: 'note' | 'todo',
      quadrant?: string | null
    ): Promise<Item> {
      await delay(80)
      const result = store.convertItem(id, targetKind, quadrant)
      if (!result) throw error('not_found', '事项不存在')
      return result
    },
    async moveQuadrant(id: string, quadrant: Item['quadrant']): Promise<Item> {
      await delay(60)
      const result = store.moveQuadrant(id, quadrant)
      if (!result) throw error('not_found', '事项不存在')
      return result
    },
    async toggleDone(id: string, done: boolean): Promise<Item> {
      await delay(60)
      const result = store.toggleDone(id, done)
      if (!result) throw error('not_found', '事项不存在')
      return result
    },
    async archive(id: string, archived: boolean): Promise<Item> {
      await delay(60)
      const result = store.setArchived(id, archived)
      if (!result) throw error('not_found', '事项不存在')
      return result
    }
  },
  tag: {
    async list(): Promise<Tag[]> {
      await delay()
      return store.listTags()
    },
    async create(name: string, color: string): Promise<Tag> {
      await delay(80)
      if (store.listTags().some((t) => t.name === name)) {
        throw error('conflict', '标签名已存在')
      }
      return store.createTag(name, color)
    },
    async update(id: string, patch: { name?: string; color?: string }): Promise<Tag> {
      await delay(80)
      const result = store.updateTag(id, patch)
      if (!result) throw error('not_found', '标签不存在')
      return result
    },
    async remove(id: string): Promise<void> {
      await delay(80)
      store.deleteTag(id)
    }
  },
  category: {
    async list(): Promise<Category[]> {
      await delay()
      return store.listCategories()
    },
    async create(payload: {
      name: string
      color: string
      icon?: string
      description?: string
    }): Promise<Category> {
      await delay(80)
      return store.createCategory(payload)
    },
    async update(
      id: string,
      patch: { name?: string; color?: string; icon?: string; description?: string }
    ): Promise<Category> {
      await delay(80)
      const result = store.updateCategory(id, patch)
      if (!result) throw error('not_found', '分类不存在')
      return result
    },
    async remove(id: string): Promise<void> {
      await delay(80)
      store.deleteCategory(id)
    },
    async detail(id: string): Promise<CategoryDetail> {
      await delay()
      const result = store.getCategoryDetail(id)
      if (!result) throw error('not_found', '分类不存在')
      return result
    }
  }
}

export type Ipc = typeof ipc
