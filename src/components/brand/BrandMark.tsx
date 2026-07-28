import { cn } from '@/lib/utils/cn'

/** 智匣品牌标：精简匣盒 + 念头光点，侧栏 / 关于页复用 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={cn('h-7 w-7 shrink-0', className)}
      aria-hidden
    >
      <defs>
        <linearGradient id="bm-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3b82f6" />
          <stop offset="1" stopColor="#1e40af" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="30" height="30" rx="8" fill="url(#bm-bg)" />
      {/* 匣身 */}
      <rect x="8" y="15" width="16" height="11" rx="2.2" fill="#f8fafc" />
      <line x1="16" y1="16.5" x2="16" y2="24.5" stroke="#2563eb" strokeOpacity="0.2" strokeWidth="1" />
      <circle cx="16" cy="20.5" r="1.6" fill="none" stroke="#1e40af" strokeOpacity="0.55" strokeWidth="1.2" />
      {/* 盖 */}
      <path
        d="M7.5 15.2 L9.2 9.6 Q9.6 8.6 10.8 8.6 H21.2 Q22.4 8.6 22.8 9.6 L24.5 15.2 Q24.5 16 23.5 16 H8.5 Q7.5 16 7.5 15.2 Z"
        fill="#eef4ff"
        transform="rotate(-7 16 12)"
      />
      {/* 念头 */}
      <circle cx="16" cy="13.2" r="2.2" fill="#fffbeb" />
      <circle cx="16" cy="13.2" r="1.1" fill="#ffffff" />
    </svg>
  )
}
