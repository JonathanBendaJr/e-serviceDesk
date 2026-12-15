import { useOrg } from '../../context/OrgContext'

export function Spinner({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const s = size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-10 h-10' : 'w-6 h-6'
  return (
    <svg className={`spinner ${s} text-lra-navy`} viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeDasharray="30" strokeDashoffset="10" strokeLinecap="round" />
    </svg>
  )
}

export function PageSpinner() {
  const { orgProfile } = useOrg()
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-white/70 z-50">
      <div className="flex flex-col items-center gap-3">
        <div className="w-12 h-12 rounded-full border-4 border-lra-navy/20 border-t-lra-navy spinner" />
        <span className="text-sm text-gray-500 font-medium">{orgProfile.acronym} e-Ticketing</span>
      </div>
    </div>
  )
}
