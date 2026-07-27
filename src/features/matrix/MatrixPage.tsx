import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { QuadrantBoard } from './QuadrantBoard'

export function MatrixPage() {
  return (
    <PageContainer>
      <PageHeader
        title="四象限"
        description="按重要 / 紧急排定优先级，拖拽即可在象限间切换。已完成的待办移出看板。"
      />
      <QuadrantBoard />
    </PageContainer>
  )
}
