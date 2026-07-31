import { Clipboard, Download } from 'lucide-react'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

interface Props {
  open: boolean
  report: string
  onOpenChange: (open: boolean) => void
  onCopy: () => void
  onDownload: () => void
}

/** 周报生成后先预览，用户可按需复制或下载 Markdown。 */
export function WeeklyReportDialog({ open, report, onOpenChange, onCopy, onDownload }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="本周周报"
        description="可先检查内容，再复制到协作工具或下载为 Markdown 文件。"
        className="max-w-3xl"
      >
        <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-md border border-border bg-muted/60 p-4 font-mono text-xs leading-5 text-foreground">
          {report}
        </pre>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            关闭
          </Button>
          <Button type="button" variant="outline" onClick={onDownload}>
            <Download className="h-4 w-4" /> 下载
          </Button>
          <Button type="button" onClick={onCopy}>
            <Clipboard className="h-4 w-4" /> 复制
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
