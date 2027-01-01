import { lazy, Suspense, useState, type ReactNode } from 'react'

const DemoDialog = lazy(() => import('./DemoDialog'))

interface Props {
  levelId: string
  title: string
  className: string
  children: ReactNode
  beforeOpen?: () => void
}

export function DemoButton({ levelId, title, className, children, beforeOpen }: Props) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className={className} aria-haspopup="dialog" onClick={event => {
        // WebKit 轻点按钮不一定给它焦点。让原生 dialog 能恢复到正确的入口。
        event.currentTarget.focus({ preventScroll: true })
        beforeOpen?.()
        setOpen(true)
      }}>{children}</button>
      {open && (
        <Suspense fallback={<span role="status" className="sr-only">正在打开声音示范</span>}>
          <DemoDialog levelId={levelId} title={title} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  )
}
