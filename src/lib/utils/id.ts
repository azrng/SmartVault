/** 生成短 id。阶段 2 由 .NET sidecar 生成（如 ULID/GUID），前端仅占位 */
export function createId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8)
  const time = Date.now().toString(36).slice(-6)
  return `${prefix}_${time}${rand}`
}
