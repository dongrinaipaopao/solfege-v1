import { useEffect, useRef, useState } from 'react'
import { DeskDialog } from './StudioDesk'
import { Mark } from './StudioArt'
import { afterClassNote, dailyLedger } from './ledger'
import { drawLedgerCard } from './ledgerCard'
import type { TheoryProgress } from './room'

export function StudioLedger({ progress, sample, onDismiss }: {
  progress: TheoryProgress; sample: boolean; onDismiss: () => void
}) {
  const ledger = dailyLedger(progress)
  const orders = progress.studio?.day === ledger.day ? progress.studio.orders.filter(order => order.delivered) : []
  const art = useRef<HTMLImageElement>(null)
  const download = useRef<HTMLAnchorElement>(null)
  const generate = useRef<HTMLButtonElement>(null)
  const alive = useRef(false)
  const url = useRef('')
  const [preview, setPreview] = useState(false)
  const [working, setWorking] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      if (url.current) URL.revokeObjectURL(url.current)
    }
  }, [])

  useEffect(() => {
    if (preview) {
      const dialog = download.current?.closest('dialog')
      if (dialog) dialog.scrollTop = 0
      download.current?.focus({ preventScroll: true })
    } else if (url.current) generate.current?.focus()
  }, [preview])

  async function makeCard() {
    if (url.current) { setPreview(true); return }
    if (!art.current || working) return
    setWorking(true)
    setFailed(false)
    try {
      const blob = await drawLedgerCard(ledger, art.current, sample)
      if (!alive.current) return
      url.current = URL.createObjectURL(blob)
      setPreview(true)
    } catch {
      if (alive.current) setFailed(true)
    } finally {
      if (alive.current) setWorking(false)
    }
  }

  return (
    <DeskDialog title={preview ? '今日纪念卡' : '课后小票'} variant="desk-paper studio-ledger" onDismiss={onDismiss}>
      {preview ? (
        <div className="ledger-preview">
          <img src={url.current} width="1080" height="1350" alt={`${ledger.day} 的纪念卡，整关练习 ${ledger.sessions} 次，订正与回顾 ${ledger.reviewed} 题，交付 ${ledger.done} 单，已记录 ${ledger.total} 练习点`} />
          <p className="desk-note">可长按图片保存，也可下载到本机。</p>
          <div>
            <button type="button" className="room-quiet" onClick={() => setPreview(false)}>回到小票</button>
            <a className="room-action" ref={download} download={`海边琴房-${ledger.day}${sample ? '-试玩' : ''}.png`} href={url.current}>
              保存纪念卡
            </a>
          </div>
        </div>
      ) : (
        <>
          <div className="ledger-cover">
            <img ref={art} src="/studio/xiaoxi-ledger.webp" width="1344" height="612" alt="" />
            <div>
              <time dateTime={ledger.day}>{ledger.day.replaceAll('-', ' / ')}</time>
              <p>{ledger.unknown ? '已记录练习点' : '今日获得练习点'}</p>
              <b>+{ledger.total}</b>
            </div>
          </div>
          <p className="ledger-note">{afterClassNote(ledger)}</p>
          <dl className="ledger-lines">
            <div><dt>整关练习 <small>{ledger.sessions} 次 · {ledger.questions} 题</small></dt><dd>+{ledger.practice}</dd></div>
            <div><dt>订正与回顾 <small>{ledger.reviewed} 题</small></dt><dd>不计点</dd></div>
            <div><dt>学员报酬 <small>已交付 {ledger.done} / {ledger.slots}</small></dt><dd>+{ledger.tuition}</dd></div>
          </dl>
          {orders.length > 0 && (
            <ul className="ledger-students" aria-label="已交付的学员报酬">
              {orders.map(order => <li key={order.id}>{order.student}　{order.paid === undefined ? '未记录' : '+' + order.paid}</li>)}
            </ul>
          )}
          {ledger.unknown > 0 && <p className="desk-note">有 {ledger.unknown} 笔旧课没有记录金额，未计入合计。</p>}
          <p className="desk-note">只列今天获得的练习点。余额已扣除设施和升级花费，零点换新小票。</p>
          <button type="button" ref={generate} className="room-action" disabled={working} onClick={makeCard}>
            <Mark name="ticket" size={18} />{working ? '正在绘制…' : url.current ? '查看今日纪念卡' : '生成今日纪念卡'}
          </button>
          {failed && <p role="alert">图片暂时无法生成，可以重试或直接截屏。</p>}
        </>
      )}
    </DeskDialog>
  )
}
