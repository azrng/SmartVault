import { useEffect, useRef } from 'react'
import { useItems } from '@/lib/query/items'
import { useSettingsStore } from '@/stores/settingsStore'
import { isOverdue, isToday } from '@/lib/utils/date'

/**
 * 后台提醒引擎：在设置开启时，启动及每 10 分钟检查今日/逾期待办，
 * 通过主进程的 Windows 原生通知提醒。相同的今日/逾期计数不重复弹。
 */
const CHECK_INTERVAL = 10 * 60 * 1000

export function ReminderEngine() {
  const enabled = useSettingsStore((s) => s.notificationsEnabled)
  const { data: items = [] } = useItems({ kind: 'todo', done: 'open', archived: false })
  const lastKey = useRef<string>('')

  useEffect(() => {
    if (!enabled) {
      lastKey.current = ''
      return
    }
    const notify = window.ipc?.notify
    if (!notify) return

    const fire = () => {
      const todayCount = items.filter((i) => isToday(i.dueAt)).length
      const overdueCount = items.filter((i) => isOverdue(i.dueAt)).length
      const total = todayCount + overdueCount
      if (total <= 0) return
      const key = `${todayCount}-${overdueCount}`
      if (key === lastKey.current) return
      lastKey.current = key
      // 汇总提醒不带单条 id；精确提醒在主进程 reminders 里带 itemId
      void notify({
        title: '智匣 · 待办提醒',
        body: `今日 ${todayCount} 项${overdueCount ? `，逾期 ${overdueCount} 项` : ''}待处理`
      })
    }

    fire()
    const handle = window.setInterval(fire, CHECK_INTERVAL)
    return () => window.clearInterval(handle)
  }, [enabled, items])

  return null
}
