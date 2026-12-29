/**
 * 练习页装饰：原创蓝色五线谱 + 音符，纯内联 SVG，不引外部资源。
 *
 * 纯装饰：读屏跳过（aria-hidden + focusable="false"），不承载信息，
 * 所以页面任何文案都不依赖它。坐标按 320×100 设计，宽度自适应。
 */
export function HomeStaff({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 320 100"
      role="presentation"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient
          id="theoryHomeStaffLine"
          gradientUnits="userSpaceOnUse"
          x1="16"
          y1="0"
          x2="304"
          y2="0"
        >
          <stop offset="0" stopColor="#47e3db" stopOpacity="0.08" />
          <stop offset="0.2" stopColor="#47e3db" stopOpacity="0.58" />
          <stop offset="0.8" stopColor="#47e3db" stopOpacity="0.52" />
          <stop offset="1" stopColor="#47e3db" stopOpacity="0.22" />
        </linearGradient>
        <linearGradient id="theoryHomeNote" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#9ff6f0" />
          <stop offset="1" stopColor="#368cd3" />
        </linearGradient>
      </defs>

      {/* 五线谱：两端渐隐，收尾用一条低透明度小节线。 */}
      <g stroke="url(#theoryHomeStaffLine)" strokeWidth="2" strokeLinecap="round">
        <path d="M16 28h288" />
        <path d="M16 40h288" />
        <path d="M16 52h288" />
        <path d="M16 64h288" />
        <path d="M16 76h288" />
      </g>
      <path
        d="M304 28v48"
        stroke="#47e3db"
        strokeOpacity="0.3"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* 二分音符 */}
      <ellipse
        cx="80"
        cy="64"
        rx="9.2"
        ry="6.6"
        transform="rotate(-20 80 64)"
        fill="none"
        stroke="#47e3db"
        strokeWidth="3.4"
      />

      <path d="M88.6 62V20" stroke="#47e3db" strokeWidth="2" />
      {/* 两个八分音符，符尾用一条斜梁连起来 */}
      <ellipse
        cx="140"
        cy="64"
        rx="9"
        ry="6.4"
        transform="rotate(-20 140 64)"
        fill="url(#theoryHomeNote)"
      />
      <path d="M148.6 62V26" stroke="#47e3db" strokeWidth="2" strokeLinecap="round" />
      <ellipse
        cx="182"
        cy="52"
        rx="9"
        ry="6.4"
        transform="rotate(-20 182 52)"
        fill="url(#theoryHomeNote)"
      />
      <path d="M190.6 50V20" stroke="#47e3db" strokeWidth="2" strokeLinecap="round" />
      <path d="M148.6 26l42-6v7l-42 7z" fill="url(#theoryHomeNote)" />

      {/* 四分音符，符干向下 */}
      <ellipse
        cx="238"
        cy="40"
        rx="9"
        ry="6.4"
        transform="rotate(-20 238 40)"
        fill="url(#theoryHomeNote)"
      />
      <path d="M229.4 42v38" stroke="#47e3db" strokeWidth="2" strokeLinecap="round" />

      {/* 反复记号的两个点 */}
      <circle cx="288" cy="40" r="2.2" fill="#47e3db" opacity="0.55" />
      <circle cx="288" cy="64" r="2.2" fill="#47e3db" opacity="0.55" />
    </svg>
  )
}
