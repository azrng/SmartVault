import type { Quadrant } from '@/types'

export interface QuadrantMeta {
  key: Quadrant
  label: string
  sublabel: string
  badgeClass: string
  dotClass: string
  headerBorderClass: string
}

export const QUADRANT_ORDER: Quadrant[] = ['q1', 'q2', 'q3', 'q4']

export const QUADRANTS: Record<Quadrant, QuadrantMeta> = {
  q1: {
    key: 'q1',
    label: '重要 · 紧急',
    sublabel: '立即做',
    badgeClass: 'bg-q1-soft text-q1-solid',
    dotClass: 'bg-q1-solid',
    headerBorderClass: 'border-q1-solid/40'
  },
  q2: {
    key: 'q2',
    label: '重要 · 不紧急',
    sublabel: '计划做',
    badgeClass: 'bg-q2-soft text-q2-solid',
    dotClass: 'bg-q2-solid',
    headerBorderClass: 'border-q2-solid/40'
  },
  q3: {
    key: 'q3',
    label: '不重要 · 紧急',
    sublabel: '委托 / 快做',
    badgeClass: 'bg-q3-soft text-q3-solid',
    dotClass: 'bg-q3-solid',
    headerBorderClass: 'border-q3-solid/40'
  },
  q4: {
    key: 'q4',
    label: '不重要 · 不紧急',
    sublabel: '尽量少做',
    badgeClass: 'bg-q4-soft text-q4-solid',
    dotClass: 'bg-q4-solid',
    headerBorderClass: 'border-q4-solid/40'
  }
}
