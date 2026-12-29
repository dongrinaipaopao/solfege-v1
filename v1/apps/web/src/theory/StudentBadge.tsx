import type { BadgeKind } from './studio'

const BG: Record<BadgeKind, string> = {
  fish: '#FFF2E8', jelly: '#F3EDFF', whale: '#EAF7FF', star: '#FFF8E0',
}

function Face({ y = 34, gap = 7.5, blush = '#FF9E9E' }: { y?: number, gap?: number, blush?: string }) {
  const lx = 32 - gap
  const rx = 32 + gap
  return (
    <>
      <circle cx={lx} cy={y} r="3.1" fill="#26384A" />
      <circle cx={rx} cy={y} r="3.1" fill="#26384A" />
      <circle cx={lx - 0.9} cy={y - 1.1} r="1" fill="#FFFFFF" />
      <circle cx={rx - 0.9} cy={y - 1.1} r="1" fill="#FFFFFF" />
      <ellipse cx={lx - 6.5} cy={y + 5} rx="3" ry="1.9" fill={blush} opacity="0.75" />
      <ellipse cx={rx + 6.5} cy={y + 5} rx="3" ry="1.9" fill={blush} opacity="0.75" />
      <path d={`M28.6 ${y + 6} Q32 ${y + 10} 35.4 ${y + 6}`} stroke="#26384A" strokeWidth="1.9" strokeLinecap="round" fill="none" />
    </>
  )
}

function Art({ kind }: { kind: BadgeKind }) {
  if (kind === 'fish') return (
    <>
      <path d="M17 33 L5 22 Q9 33 5 44 Z" fill="#E8623F" />
      <path d="M24 20 Q28 11 37 18 Q31 20 24 20 Z" fill="#FFB39B" />
      <ellipse cx="33" cy="34" rx="19" ry="15" fill="#FF8662" />
      <ellipse cx="32" cy="40" rx="12" ry="6" fill="#FFC3AE" opacity="0.75" />
      <ellipse cx="23" cy="26" rx="5.5" ry="2.6" fill="#FFFFFF" opacity="0.55" transform="rotate(-18 23 26)" />
      <Face y={33} gap={7.5} />
    </>
  )
  if (kind === 'jelly') return (
    <>
      <path d="M20 40 Q16 48 21 56 M32 41 Q29 50 32 58 M44 40 Q48 48 43 56" stroke="#A98CF0" strokeWidth="4.5" strokeLinecap="round" fill="none" />
      <path d="M32 8 C17 8 10 20 10 31 C10 38 18 41 32 41 C46 41 54 38 54 31 C54 20 47 8 32 8 Z" fill="#CDB9FF" />
      <path d="M10 31 C10 38 18 41 32 41 C46 41 54 38 54 31 Q48 36 42 32 Q36 37 30 33 Q24 38 18 33 Q14 35 10 31 Z" fill="#A98CF0" opacity="0.65" />
      <ellipse cx="23" cy="19" rx="5.5" ry="3" fill="#FFFFFF" opacity="0.6" transform="rotate(-28 23 19)" />
      <Face y={27} gap={7.5} blush="#FF9EC8" />
    </>
  )
  if (kind === 'whale') return (
    <>
      <path d="M30 15 Q27 8 21 7 M30 15 Q32 7 38 6" stroke="#7CC7F2" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <circle cx="20" cy="6" r="1.6" fill="#A8DCF9" />
      <circle cx="39" cy="5" r="1.6" fill="#A8DCF9" />
      <path d="M54 34 Q60 28 63 21 Q63 32 58 38 Q63 43 61 50 Q54 45 51 40 Z" fill="#4E9FD9" />
      <path d="M10 35 C10 23 21 16 34 16 C46 16 55 23 56 34 C56 42 47 48 34 48 C20 48 10 44 10 35 Z" fill="#85CDF5" />
      <path d="M14 41 C22 47 45 48 53 39 C51 46 44 49 34 49 C24 49 17 46 14 41 Z" fill="#D9F2FF" />
      <ellipse cx="22" cy="23" rx="5.5" ry="2.6" fill="#FFFFFF" opacity="0.6" transform="rotate(-22 22 23)" />
      <Face y={34} gap={8} blush="#FFA6B5" />
    </>
  )
  return (
    <>
      <path d="M32 8 L39 23 L55 25 L44 37 L47 53 L32 45 L17 53 L20 37 L9 25 L25 23 Z" fill="#FFD45C" stroke="#FFD45C" strokeWidth="5" strokeLinejoin="round" />
      <path d="M32 12 L36 22 L27 24 Z" fill="#FFF0B8" opacity="0.85" />
      <circle cx="48" cy="29" r="1.7" fill="#EBA637" opacity="0.6" />
      <circle cx="38" cy="47" r="1.7" fill="#EBA637" opacity="0.6" />
      <circle cx="23" cy="44" r="1.7" fill="#EBA637" opacity="0.6" />
      <Face y={32} gap={6.5} />
    </>
  )
}

export function StudentBadge({ kind }: { kind: BadgeKind }) {
  return (
    <svg width="48" height="48" viewBox="0 0 64 64" className="student-badge" aria-hidden="true">
      <circle cx="32" cy="32" r="32" fill={BG[kind]} />
      <Art kind={kind} />
    </svg>
  )
}
