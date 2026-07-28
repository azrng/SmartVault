import { useState } from 'react'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useSettingsStore } from '@/stores/settingsStore'
import { useUiStore } from '@/stores/uiStore'
import { BRAND } from '@/lib/brand'

const STEPS = [
  {
    title: '把念头收好',
    body: `欢迎使用 ${BRAND.nameZh}。随时用快捷键快速记下想法，不必先分类。`
  },
  {
    title: '变成待办',
    body: '在收件箱把记录「转为待办」，再拖进四象限，按重要/紧急推进。'
  },
  {
    title: '让事情发生',
    body: '设置截止与提醒、打标签归类；今日视图与日历帮你盯进度。准备好了就开始记一条吧。'
  }
]

export function Onboarding() {
  const done = useSettingsStore((s) => s.onboardingDone)
  const setDone = useSettingsStore((s) => s.setOnboardingDone)
  const openCapture = useUiStore((s) => s.openCapture)
  const [step, setStep] = useState(0)

  if (done) return null

  const last = step >= STEPS.length - 1
  const current = STEPS[step]

  return (
    <Dialog open onOpenChange={() => undefined}>
      <DialogContent title={current.title} description={current.body}>
        <div className="flex gap-1.5">
          {STEPS.map((_, i) => (
            <span
              key={i}
              className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-primary' : 'bg-muted'}`}
            />
          ))}
        </div>
        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => {
              setDone(true)
            }}
          >
            跳过
          </Button>
          {!last ? (
            <Button onClick={() => setStep((s) => s + 1)}>下一步</Button>
          ) : (
            <Button
              onClick={() => {
                setDone(true)
                openCapture()
              }}
            >
              开始记录
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
