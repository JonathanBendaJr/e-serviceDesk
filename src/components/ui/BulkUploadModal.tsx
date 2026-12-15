import { useState, useRef, type ChangeEvent, Fragment } from 'react'
import { Upload, Download, FileText, AlertCircle, CheckCircle2, X, ChevronDown, ChevronRight } from 'lucide-react'

export interface BulkColumn {
  key: string       // normalized key used in parsed row lookup
  label: string     // display label (also used as CSV header; spaces→underscores when parsed)
  required?: boolean
  example?: string
}

interface ParsedRow<T> {
  index: number
  raw: Record<string, string>
  data?: T
  errors: string[]
}

interface Props<T> {
  open: boolean
  onClose: () => void
  title: string
  entity: string        // e.g. "users" or "case types"
  columns: BulkColumn[]
  parseRow: (row: Record<string, string>) => { data?: T; errors: string[] }
  onImport: (rows: T[]) => void
}

/** Minimal CSV parser — handles quoted fields, CRLF, skips blank rows. */
function parseCSV(text: string): Record<string, string>[] {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean)
  if (lines.length < 2) return []

  function parseLine(line: string): string[] {
    const fields: string[] = []
    let cur = ''
    let inQ = false
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++ }
        else inQ = !inQ
      } else if (ch === ',' && !inQ) {
        fields.push(cur.trim()); cur = ''
      } else {
        cur += ch
      }
    }
    fields.push(cur.trim())
    return fields
  }

  // Normalize headers: lowercase, spaces → underscores, strip parens/special chars
  const headers = parseLine(lines[0]).map(h =>
    h.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
  )

  return lines.slice(1)
    .map(line => {
      const vals = parseLine(line)
      const row: Record<string, string> = {}
      headers.forEach((h, i) => { row[h] = vals[i] ?? '' })
      return row
    })
    .filter(row => Object.values(row).some(v => v.trim()))
}

function downloadCSV(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/csv' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename; a.click()
  URL.revokeObjectURL(url)
}

export function BulkUploadModal<T>({ open, onClose, title, entity, columns, parseRow, onImport }: Props<T>) {
  const [mode, setMode] = useState<'file' | 'paste'>('file')
  const [csvText, setCsvText] = useState('')
  const [parsed, setParsed] = useState<ParsedRow<T>[]>([])
  const [step, setStep] = useState<'input' | 'preview'>('input')
  const [expanded, setExpanded] = useState<Set<number>>(new Set())
  const fileRef = useRef<HTMLInputElement>(null)

  if (!open) return null

  // Build template using column labels as headers
  const templateHeader = columns.map(c => c.label).join(',')
  const templateExample = columns.map(c => c.example ?? '').join(',')
  const templateCsv = `${templateHeader}\n${templateExample}`

  function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = ev => setCsvText(ev.target?.result as string ?? '')
    reader.readAsText(file)
    // reset so same file can be re-selected
    e.target.value = ''
  }

  function handleParse() {
    const rows = parseCSV(csvText.trim())
    const result: ParsedRow<T>[] = rows.map((raw, i) => {
      const r = parseRow(raw)
      return { index: i + 1, raw, data: r.data, errors: r.errors }
    })
    setParsed(result)
    setStep('preview')
  }

  function handleImport() {
    const valid = parsed.filter(r => r.errors.length === 0 && r.data != null).map(r => r.data!)
    onImport(valid)
    handleClose()
  }

  function handleClose() {
    setCsvText(''); setParsed([]); setStep('input'); setMode('file'); setExpanded(new Set())
    onClose()
  }

  function toggleExpand(i: number) {
    setExpanded(prev => {
      const next = new Set(prev)
      if (next.has(i)) next.delete(i); else next.add(i)
      return next
    })
  }

  const validCount = parsed.filter(r => r.errors.length === 0).length
  const errorCount = parsed.filter(r => r.errors.length > 0).length
  const fileLoaded = csvText.trim().split('\n').length > 1 && csvText.trim().length > 0

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-lra-navy/10 flex items-center justify-center">
              <Upload size={16} className="text-lra-navy" />
            </div>
            <div>
              <h2 className="font-semibold text-gray-800">{title}</h2>
              <p className="text-xs text-gray-500">Upload a CSV file or paste CSV text to import in bulk</p>
            </div>
          </div>
          <button onClick={handleClose} className="text-gray-400 hover:text-gray-600 transition-colors p-1"><X size={18} /></button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {step === 'input' ? (
            <div className="p-6 space-y-5">

              {/* Template download */}
              <div className="flex items-center justify-between bg-gray-50 rounded-xl px-4 py-3 gap-4">
                <div>
                  <p className="text-sm font-medium text-gray-700">Download CSV Template</p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    Required: {columns.filter(c => c.required).map(c => c.label).join(', ')}
                  </p>
                </div>
                <button
                  onClick={() => downloadCSV(`${entity.replace(/\s+/g, '_')}_template.csv`, templateCsv)}
                  className="btn-secondary text-xs flex items-center gap-1.5 shrink-0"
                >
                  <Download size={13} /> Template
                </button>
              </div>

              {/* Input mode toggle */}
              <div className="flex gap-1 bg-gray-100 rounded-lg p-1 w-fit">
                {(['file', 'paste'] as const).map(m => (
                  <button key={m} onClick={() => setMode(m)}
                    className={`px-3 py-1.5 text-sm rounded-md font-medium transition-colors capitalize ${mode === m ? 'bg-white shadow text-lra-navy' : 'text-gray-500 hover:text-gray-700'}`}>
                    {m === 'file' ? 'Upload File' : 'Paste CSV'}
                  </button>
                ))}
              </div>

              {mode === 'file' ? (
                <div
                  onClick={() => fileRef.current?.click()}
                  className="border-2 border-dashed border-gray-200 rounded-xl p-8 text-center cursor-pointer hover:border-lra-navy/40 hover:bg-blue-50/20 transition-colors"
                >
                  <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleFile} />
                  <FileText size={32} className={`mx-auto mb-3 ${fileLoaded ? 'text-green-400' : 'text-gray-300'}`} />
                  {fileLoaded ? (
                    <p className="text-sm text-green-600 font-medium">
                      File loaded — {csvText.trim().split('\n').length - 1} data row(s) detected
                    </p>
                  ) : (
                    <>
                      <p className="text-sm text-gray-600 font-medium">Click to browse or drop a CSV file</p>
                      <p className="text-xs text-gray-400 mt-1">Comma-separated values (.csv)</p>
                    </>
                  )}
                </div>
              ) : (
                <div>
                  <label className="label">Paste CSV content</label>
                  <textarea
                    value={csvText}
                    onChange={e => setCsvText(e.target.value)}
                    className="input font-mono text-xs leading-relaxed"
                    rows={8}
                    placeholder={templateCsv}
                  />
                </div>
              )}

              {/* Columns reference */}
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Expected Columns</p>
                <div className="rounded-xl border border-gray-100 overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-gray-50">
                      <tr>
                        {['Column Header', 'Required', 'Example'].map(h => (
                          <th key={h} className="px-3 py-2 text-left text-gray-500 font-semibold">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {columns.map(c => (
                        <tr key={c.key}>
                          <td className="px-3 py-2 font-mono text-blue-700">{c.label}</td>
                          <td className="px-3 py-2">
                            {c.required
                              ? <span className="text-red-500 font-semibold">Yes</span>
                              : <span className="text-gray-400">No</span>}
                          </td>
                          <td className="px-3 py-2 text-gray-500">{c.example ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-6 space-y-4">
              {/* Summary cards */}
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 text-center">
                  <p className="text-2xl font-bold text-green-600">{validCount}</p>
                  <p className="text-xs text-green-700 mt-0.5">Ready to import</p>
                </div>
                <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-center">
                  <p className="text-2xl font-bold text-red-500">{errorCount}</p>
                  <p className="text-xs text-red-600 mt-0.5">With errors (skipped)</p>
                </div>
                <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-center">
                  <p className="text-2xl font-bold text-gray-600">{parsed.length}</p>
                  <p className="text-xs text-gray-500 mt-0.5">Total rows</p>
                </div>
              </div>

              {errorCount > 0 && (
                <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-800">
                  <AlertCircle size={14} className="shrink-0 mt-0.5" />
                  Rows with errors will be skipped. Fix the errors in your file and re-import those rows separately.
                </div>
              )}

              {/* Preview table */}
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Preview</p>
                <div className="rounded-xl border border-gray-100 overflow-hidden">
                  <div className="overflow-x-auto max-h-72 overflow-y-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-gray-50 sticky top-0 z-10">
                        <tr>
                          <th className="px-3 py-2 text-left text-gray-400 w-8">#</th>
                          {columns.map(c => (
                            <th key={c.key} className="px-3 py-2 text-left text-gray-500 font-semibold whitespace-nowrap">{c.label}</th>
                          ))}
                          <th className="px-3 py-2 text-left text-gray-500 font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50">
                        {parsed.map(row => (
                          <Fragment key={row.index}>
                            <tr className={row.errors.length ? 'bg-red-50/60' : 'hover:bg-gray-50'}>
                              <td className="px-3 py-2 text-gray-400">{row.index}</td>
                              {columns.map(c => (
                                <td key={c.key} className="px-3 py-2 text-gray-700 max-w-[130px] truncate" title={row.raw[c.key]}>
                                  {row.raw[c.key] || <span className="text-gray-300">—</span>}
                                </td>
                              ))}
                              <td className="px-3 py-2">
                                {row.errors.length === 0 ? (
                                  <span className="flex items-center gap-1 text-green-600 font-medium">
                                    <CheckCircle2 size={12} /> OK
                                  </span>
                                ) : (
                                  <button
                                    onClick={() => toggleExpand(row.index)}
                                    className="flex items-center gap-1 text-red-500 font-medium hover:text-red-700"
                                  >
                                    {expanded.has(row.index) ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                                    {row.errors.length} error{row.errors.length > 1 ? 's' : ''}
                                  </button>
                                )}
                              </td>
                            </tr>
                            {expanded.has(row.index) && (
                              <tr className="bg-red-50">
                                <td />
                                <td colSpan={columns.length + 1} className="px-4 py-2">
                                  <ul className="space-y-1">
                                    {row.errors.map((err, i) => (
                                      <li key={i} className="flex items-start gap-1.5 text-red-600">
                                        <AlertCircle size={11} className="mt-0.5 shrink-0" /> {err}
                                      </li>
                                    ))}
                                  </ul>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-100 flex gap-3 shrink-0">
          {step === 'input' ? (
            <>
              <button onClick={handleClose} className="btn-secondary flex-1">Cancel</button>
              <button
                onClick={handleParse}
                disabled={!csvText.trim()}
                className="btn-primary flex-1 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Preview Import
              </button>
            </>
          ) : (
            <>
              <button onClick={() => setStep('input')} className="btn-secondary flex-1">Back</button>
              <button
                onClick={handleImport}
                disabled={validCount === 0}
                className="btn-primary flex-1 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Import {validCount} {entity}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
