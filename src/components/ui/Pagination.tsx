import { ChevronLeft, ChevronRight } from 'lucide-react'

interface Props {
  total: number
  page: number
  pageSize: number
  onPageChange: (p: number) => void
  onPageSizeChange?: (s: number) => void
  pageSizeOptions?: number[]
  className?: string
}

export function Pagination({
  total, page, pageSize, onPageChange,
  onPageSizeChange, pageSizeOptions = [10, 25, 50], className = '',
}: Props) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const safe = Math.min(page, totalPages)
  const from = total === 0 ? 0 : (safe - 1) * pageSize + 1
  const to   = Math.min(safe * pageSize, total)

  // Page number pills — show at most 7 (with ellipsis)
  function pages(): (number | '…')[] {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1)
    const result: (number | '…')[] = [1]
    if (safe > 3) result.push('…')
    for (let i = Math.max(2, safe - 1); i <= Math.min(totalPages - 1, safe + 1); i++) result.push(i)
    if (safe < totalPages - 2) result.push('…')
    result.push(totalPages)
    return result
  }

  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-gray-100 text-xs text-gray-500 ${className}`}>
      {/* Page size picker */}
      {onPageSizeChange && (
        <div className="flex items-center gap-2">
          <span>Rows:</span>
          {pageSizeOptions.map(n => (
            <button key={n} onClick={() => { onPageSizeChange(n); onPageChange(1) }}
              className={`px-2 py-1 rounded transition-colors ${pageSize === n ? 'bg-lra-navy text-white' : 'hover:bg-gray-100'}`}>
              {n}
            </button>
          ))}
        </div>
      )}

      {/* Count */}
      <span className="tabular-nums">
        {from === 0 ? 'No results' : `Showing ${from}–${to} of ${total}`}
      </span>

      {/* Page buttons */}
      <div className="flex items-center gap-1">
        <button onClick={() => onPageChange(Math.max(1, safe - 1))} disabled={safe === 1}
          className="p-1 rounded hover:bg-gray-100 disabled:opacity-30 transition-colors">
          <ChevronLeft size={15} />
        </button>

        {pages().map((p, i) =>
          p === '…'
            ? <span key={`e${i}`} className="px-1 text-gray-300">…</span>
            : <button key={p} onClick={() => onPageChange(p as number)}
                className={`min-w-[28px] h-7 rounded text-xs font-medium transition-colors ${p === safe ? 'bg-lra-navy text-white' : 'hover:bg-gray-100 text-gray-600'}`}>
                {p}
              </button>
        )}

        <button onClick={() => onPageChange(Math.min(totalPages, safe + 1))} disabled={safe === totalPages}
          className="p-1 rounded hover:bg-gray-100 disabled:opacity-30 transition-colors">
          <ChevronRight size={15} />
        </button>
      </div>
    </div>
  )
}
