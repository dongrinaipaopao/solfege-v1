import { useEffect, useRef, useState } from 'react'
import { Mark } from '../theory/StudioArt'
import type { Bar } from './score'
import { relayCode } from './relay'
import { drawInvitation } from './invitation'
import { Teacher } from './RehearsalParts'

export function RelayInvitation({ task }: { task: Bar }) {
  const code = relayCode(task.meter, task.score)
  const input = useRef<HTMLInputElement>(null)
  const room = useRef<HTMLImageElement>(null)
  const band = useRef<HTMLImageElement>(null)
  const download = useRef<HTMLAnchorElement>(null)
  const generate = useRef<HTMLButtonElement>(null)
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  const [preview, setPreview] = useState(false)
  const image = useRef('')
  const alive = useRef(false)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      if (image.current) URL.revokeObjectURL(image.current)
    }
  }, [])
  useEffect(() => {
    if (preview) download.current?.focus({ preventScroll: true })
    else if (image.current) generate.current?.focus()
  }, [preview])

  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setMessage('题码已复制，可以发给同学了。')
    } catch {
      input.current?.focus()
      input.current?.select()
      input.current?.setSelectionRange(0, code.length)
      setMessage('请长按题码复制，或直接记下五位数字。')
    }
  }

  async function makeCard() {
    if (pending || !room.current || !band.current) return
    if (image.current) { setPreview(true); return }
    setPending(true)
    setMessage('')
    try {
      const blob = await drawInvitation(task.meter, code, room.current, band.current)
      if (!alive.current) return
      image.current = URL.createObjectURL(blob)
      setPreview(true)
    } catch {
      setMessage('题卡暂时画不出来，可以重试或直接分享题码。')
    } finally {
      if (alive.current) setPending(false)
    }
  }

  return (
    <div className="rhythm-stage relay-invite">
      <Teacher series="听鼓接力 · 分享" title={preview ? '给同学的题卡' : '分享题码'}
        instructions={preview ? '长按图片或保存题卡，再发给同学。题卡上只印题码和玩法。'
          : '请同学打开「听鼓接力」，点「输入题码」。只输五个数字，就能听到这两小节。'} />
      <div className="rhythm-desk">
        {preview ? (
          <>
            <img className="relay-preview" width="1080" height="1350" src={image.current}
              alt={'听鼓接力，' + task.meter + ' 拍，题码 ' + code + '。从我的琴房进入节奏排练，打开听鼓接力，选择输入题码。'} />
            <div className="relay-actions">
              <button type="button" onClick={() => setPreview(false)}>查看题码</button>
              <a className="rhythm-submit" ref={download} href={image.current} download={'听鼓接力-' + code + '.png'}>保存题卡</a>
            </div>
          </>
        ) : (
          <>
            <img hidden src="/studio/room-3.webp" ref={room} alt="" />
            <img hidden src="/studio/trio.webp" ref={band} alt="" />
            <div className="rhythm-page relay-code">
              <Mark name="ticket" size={34} />
              <label htmlFor="relay-share">{task.meter} 拍 · 两小节</label>
              <input id="relay-share" ref={input} value={code} readOnly aria-label="本题题码"
                onClick={e => e.currentTarget.select()} />
              <p>我的琴房　→　节奏排练　→　听鼓接力</p>
            </div>
            <div className="relay-actions">
              <button type="button" onClick={copy}>复制题码</button>
              <button type="button" ref={generate} className="rhythm-submit" disabled={pending} onClick={makeCard}>
                <Mark name="ticket" size={17} />{pending ? '正在绘制…' : image.current ? '查看题卡' : '生成题卡'}
              </button>
            </div>
            <p className="relay-message" role="status">{message}</p>
          </>
        )}
      </div>
    </div>
  )
}
