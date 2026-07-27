/** 按 id 建立索引，便于 O(1) 解析事项上的 tagIds/categoryIds */
export function indexById<T extends { id: string }>(list: T[]): Map<string, T> {
  const map = new Map<string, T>()
  for (const item of list) map.set(item.id, item)
  return map
}
