import { useCallback, useEffect, useRef, useState } from 'react'
import { beautifyStream, type BeautifyStream } from '@/lib/ipc/ai'
import { toast } from '@/stores/toastStore'

interface UseBeautifyOptions {
  /** 把当前完整文本写回输入框（组件传入 RHF setValue） */
  applyText: (full: string) => void
  /** 读取输入框当前文本（组件传入 RHF getValues） */
  readText: () => string
}

export interface UseBeautify {
  isStreaming: boolean
  canUndo: boolean
  /** 启动美化；content 缺省时读取当前输入框 */
  start: (content?: string) => void
  /** 中止进行中的请求；revert=true 回退原文（停止/关闭弹窗），revert=false 保留用户输入（手动编辑） */
  stop: (revert: boolean) => void
  /** 撤销最近一次美化，回退到原文 */
  undo: () => void
}

/**
 * AI 内容美化的流式状态机：逐 token 累积并写回输入框，支持停止 / 关闭弹窗 / 手动编辑中止与撤销。
 * 错误时保留原文并 toast 具体原因（不静默吞错）。
 */
export function useBeautify({ applyText, readText }: UseBeautifyOptions): UseBeautify {
  const [isStreaming, setIsStreaming] = useState(false)
  const [canUndo, setCanUndo] = useState(false)

  const streamRef = useRef<BeautifyStream | null>(null)
  const originalRef = useRef<string | null>(null)
  const accumulatedRef = useRef('')
  const abortedRef = useRef(false)

  const stop = useCallback(
    (revert: boolean) => {
      const stream = streamRef.current
      if (!stream) return
      abortedRef.current = true
      stream.cancel()
      if (revert && originalRef.current !== null) {
        applyText(originalRef.current)
      }
      streamRef.current = null
      setIsStreaming(false)
      setCanUndo(false)
    },
    [applyText]
  )

  const start = useCallback(
    (content?: string) => {
      if (streamRef.current) return // 已在流式中，忽略重复触发
      const text = (content ?? readText()) ?? ''
      originalRef.current = text
      accumulatedRef.current = ''
      abortedRef.current = false

      const stream = beautifyStream(text)
      streamRef.current = stream
      setIsStreaming(true)
      setCanUndo(false)

      stream.onChunk((delta) => {
        if (abortedRef.current) return
        accumulatedRef.current += delta
        applyText(accumulatedRef.current)
      })

      stream.done
        .then((result) => {
          const wasAborted = abortedRef.current
          streamRef.current = null
          setIsStreaming(false)
          // 正常完成且内容有变化才允许撤销
          if (!wasAborted && !result.cancelled) {
            setCanUndo(originalRef.current !== accumulatedRef.current)
          }
        })
        .catch((err: unknown) => {
          const wasAborted = abortedRef.current
          streamRef.current = null
          setIsStreaming(false)
          // 失败时保留原文，并 toast 具体原因
          if (!wasAborted) {
            if (originalRef.current !== null) applyText(originalRef.current)
            const message = (err as { message?: string })?.message
            toast.error('美化失败', message || '请稍后重试或检查 AI 配置')
          }
        })
    },
    [applyText, readText]
  )

  const undo = useCallback(() => {
    if (originalRef.current === null) return
    applyText(originalRef.current)
    originalRef.current = null
    accumulatedRef.current = ''
    setCanUndo(false)
  }, [applyText])

  // 卸载时中止进行中的请求，避免泄漏
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.cancel()
        streamRef.current = null
      }
    }
  }, [])

  return { isStreaming, canUndo, start, stop, undo }
}
