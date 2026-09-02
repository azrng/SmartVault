import type { ReactNode } from 'react'
import { cn } from '@/lib/utils/cn'

export function PageContainer({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('mx-auto w-full max-w-6xl space-y-7 p-6 lg:p-8', className)}>{children}</div>
}
