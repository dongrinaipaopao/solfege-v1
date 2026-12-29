import type { Stars } from '@solfege/core/practice'

export function Stars({ value, size = 16 }: { value: Stars; size?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" data-stars={value} aria-hidden="true">
      {[1, 2, 3].map(index => {
        const filled = index <= value
        return (
          <svg
            key={index}
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill={filled ? 'currentColor' : 'none'}
            stroke="currentColor"
            strokeWidth="1.6"
            className={filled ? 'text-[#d29922]' : 'text-line'}
          >
            <path
              d="m12 3 2.7 5.7 6.3.9-4.6 4.4 1.1 6.2-5.5-3-5.5 3 1.1-6.2L3 9.6l6.3-.9Z"
              strokeLinejoin="round"
            />
          </svg>
        )
      })}
    </span>
  )
}
