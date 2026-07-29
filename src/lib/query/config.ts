import { useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from './keys'

/** 应用配置（含脱敏的 sync / ai 配置）。设置页 / 快速记录共用。 */
export function useAppConfig() {
  return useQuery({
    queryKey: queryKeys.appConfig(),
    queryFn: () => window.ipc.getAppConfig()
  })
}

/** 使应用配置缓存失效（设置页保存后刷新「是否已配置 AI」等派生状态）。 */
export function useInvalidateAppConfig() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: queryKeys.appConfig() })
}
