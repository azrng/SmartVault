import { cn } from '@/lib/utils/cn'

const PROGRESS_VALUES = [0, 25, 50, 75, 100] as const

interface Props {
  value: number
  onChange: (value: number) => void
}

/** 待办进度的快捷选择，避免滑块在桌面端难以精确操作。 */
export function TodoProgressPicker({ value, onChange }: Props) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="待办进度">
      {PROGRESS_VALUES.map((progress) => (
        <button
          key={progress}
          type="button"
          aria-pressed={value === progress}
          onClick={() => onChange(progress)}
          className={cn(
            'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
            value === progress
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground'
          )}
        >
          {progress}%
        </button>
      ))}
    </div>
  )
}
