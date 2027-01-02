import { useLayoutEffect, useRef, useState } from 'react'
import { checkOfflinePack, useOfflinePack } from '../offline'
import { Treasure } from './AtlasArt'

const labels = {
  checking: ['准备中', '正在准备离线', '准备好后就可以断网练习。'],
  ready: ['可离线', '可以断网练习了', '用这个浏览器打开同一网址，就能继续练习。'],
  incomplete: ['待补齐', '离线练习包还没备齐', '请联网重试。如果仍未成功，请检查设备剩余空间和浏览器存储权限。'],
  changed: ['有更新', '页面和离线包版本不同', '先完成手上的练习，再联网刷新页面。'],
  http: ['需联网', '请保持网络连接', '这个网址不支持离线保存。手机通过电脑访问时，请让电脑保持运行，两台设备连入同一网络。'],
  unsupported: ['需联网', '请保持网络连接', '这个浏览器暂时不能保存离线练习包。可以换用支持离线存储的浏览器。'],
}

const groups = [
  ['app', '首页与练习功能', 'compass'],
  ['scores', '乐理谱例', 'book'],
  ['music', '视唱练耳与浮光', 'pearl'],
  ['art', '插画与琴房场景', 'sail'],
] as const

export function OfflinePack({ shortcut = false }: { shortcut?: boolean }) {
  const pack = useOfflinePack()
  const launch = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const [opened, setOpened] = useState(false)
  useLayoutEffect(() => {
    if (opened) dialog.current?.showModal()
  }, [opened])
  if (!pack) return null
  const { phase, files, repaired } = pack
  const [badge, title, note] = labels[phase]
  const checking = phase === 'checking'
  const supported = phase !== 'http' && phase !== 'unsupported'
  const status = checking && pack.audit ? '正在逐项检查' : title

  return (
    <>
      <button type="button" ref={launch} className={shortcut ? 'pack-shortcut' : 'pack-badge'}
        aria-label={shortcut ? '离线练习包' : `离线练习包，${badge}`} aria-haspopup="dialog"
        data-state={phase} onClick={() => setOpened(true)}>
        <span>{shortcut ? '离线练习包' : badge}</span>
      </button>
      <dialog className="pack-dialog" aria-labelledby="pack-title" ref={dialog}
        onClick={event => { if (event.target === event.currentTarget) dialog.current?.close() }}
        onClose={() => {
          setOpened(false)
          launch.current?.focus({ preventScroll: true })
        }}>
        {opened && (
          <div className="pack-body">
            <div className="pack-head">
              <h2 id="pack-title">离线练习包</h2>
              <button type="button" aria-label="关闭离线练习包" onClick={() => dialog.current?.close()}>×</button>
            </div>
            <div className="pack-message" aria-live="polite" aria-atomic="true">
              <h3>{status}</h3>
              <p>{repaired && phase === 'ready' ? `已补齐 ${repaired} 份文件。` : null}{note}</p>
            </div>
            {files && (
              <dl>
                {groups.map(([id, label, icon]) => {
                  const { ready, total } = files[id]
                  return (
                    <div key={id} data-missing={ready !== total}>
                      <dt><Treasure name={icon} />{label}</dt>
                      <dd>{ready === total ? `${total} 份已备齐` : `还缺 ${total - ready} 份`}</dd>
                    </div>
                  )
                })}
              </dl>
            )}
            <p className="pack-note">{supported && '出门前可再次检查，以免浏览器清理了缓存。'}学习进度另存在本机，建议在学习报告中备份。</p>
            {supported && (
              <button type="button" className="pack-check" aria-disabled={checking} onClick={checkOfflinePack}>
                {checking ? status + '…' : phase === 'ready' ? '重新检查' : '检查并补齐'}
              </button>
            )}
          </div>
        )}
      </dialog>
    </>
  )
}
