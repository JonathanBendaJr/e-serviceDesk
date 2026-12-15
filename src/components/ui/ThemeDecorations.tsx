import { useMemo } from 'react'
import { useTheme } from '../../context/ThemeContext'

interface Particle { id: number; left: string; delay: string; duration: string; size: string }

function makeParticles(count: number): Particle[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    left:     `${Math.random() * 100}%`,
    delay:    `${(Math.random() * 8).toFixed(1)}s`,
    duration: `${(5 + Math.random() * 7).toFixed(1)}s`,
    size:     `${(0.8 + Math.random() * 0.8).toFixed(2)}rem`,
  }))
}

const CONFIGS = {
  snowflakes: { emoji: '❄', count: 18, animClass: 'particle-fall' },
  sparkles:   { emoji: '✦', count: 14, animClass: 'particle-twinkle' },
  stars:      { emoji: '★', count: 12, animClass: 'particle-twinkle' },
  petals:     { emoji: '🌸', count: 10, animClass: 'particle-fall' },
  crescents:  { emoji: '☽', count: 10, animClass: 'particle-float' },
}

export function ThemeDecorations() {
  const { theme } = useTheme()
  const cfg = theme.decoration ? CONFIGS[theme.decoration] : null

  // Stable particles — only regenerated when decoration type changes
  const particles = useMemo(() => cfg ? makeParticles(cfg.count) : [], [cfg?.count, theme.decoration])

  if (!cfg) return null

  return (
    <>
      {particles.map(p => (
        <span
          key={p.id}
          className={`theme-particle ${cfg.animClass}`}
          style={{
            left: p.left,
            top: cfg.animClass === 'particle-float' ? '100%' : '-10%',
            animationDelay: p.delay,
            animationDuration: p.duration,
            fontSize: p.size,
            opacity: 0.7,
          }}
          aria-hidden
        >
          {cfg.emoji}
        </span>
      ))}
    </>
  )
}
