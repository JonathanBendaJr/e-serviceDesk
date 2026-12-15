import { clsx } from '../../utils'

interface Props { children: React.ReactNode; className?: string }
export function Badge({ children, className }: Props) {
  return <span className={clsx('badge', className)}>{children}</span>
}
