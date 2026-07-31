import { Clipboard, Download } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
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
        <div className="max-h-[60vh] overflow-auto rounded-md border border-border bg-muted/60 p-4 text-sm leading-6 text-foreground">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              h1: ({ children }) => <h1 className="mb-4 text-xl font-semibold">{children}</h1>,
              h2: ({ children }) => <h2 className="mb-2 mt-5 text-base font-semibold">{children}</h2>,
              p: ({ children }) => <p className="my-2">{children}</p>,
              ul: ({ children }) => <ul className="my-2 list-disc space-y-1 pl-5">{children}</ul>,
              li: ({ children }) => <li>{children}</li>,
              hr: () => <hr className="my-4 border-border" />
            }}
          >
            {report}
          </ReactMarkdown>
        </div>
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
