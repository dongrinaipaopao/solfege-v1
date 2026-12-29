const paths = {
  sound: 'M3 10v4m4-8v12m5-16v20m5-17v14m4-10v6',
  practice: 'M9 17V6l11-2v11M9 9l11-2 M9 17a3 2.5 0 1 1-6 0 3 2.5 0 0 1 6 0 M20 15a3 2.5 0 1 1-6 0 3 2.5 0 0 1 6 0',
  challenge: 'M5 21V4m0 1c5-5 9 5 15 0v10c-6 5-10-5-15 0',
  classes: 'M15 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M6 20v-2a6 6 0 0 1 12 0v2 M18 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 2 4 M6 5a3 3 0 0 0 0 6m-2 3a5 5 0 0 0-2 4',
  profile: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M4 21v-1a8 7 0 0 1 16 0v1',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
}

export type IconName = keyof typeof paths

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}
