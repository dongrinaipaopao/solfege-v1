import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { backupRecovery, exportBackup, isLearningKey, prepareBackup, resetLearningData, type BackupPlan } from './backup'
import { dayKey } from './calendar'

const control = 'min-h-11 rounded-control border border-line px-3 py-2 text-body'

function download(json: string, prefix: string) {
  const href = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = href
  link.download = prefix + '-' + dayKey(new Date()) + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}

function checkStorage() {
  try { return backupRecovery() }
  catch { return 'blocked' as const }
}

const summaryRows = [
  ['attempts', '练习次数'], ['stars', '最佳星数'], ['points', '练习点'],
  ['custom', '自编关卡'], ['delivered', '累计交付'], ['mock', '最近模考'],
] as const

function MergePreview({ plan, onApply, onCancel }: {
  plan: BackupPlan
  onApply: () => void
  onCancel: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [])
  return (
    <section className="merge-preview" aria-labelledby="merge-heading" onKeyDown={e => {
      if (e.key === 'Escape') onCancel()
    }}>
      <header>
        <h3 ref={heading} tabIndex={-1} id="merge-heading">核对合并结果</h3>
        <time dateTime={plan.exportedAt}>备份于 {new Date(plan.exportedAt).toLocaleString('zh-CN', {
          year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit',
        })}</time>
      </header>
      <table>
        <caption className="sr-only">本机与备份的合并预览</caption>
        <thead><tr>
          <th scope="col">项目</th>
          <th scope="col">本机</th>
          <th scope="col">文件</th>
          <th scope="col">合并后</th>
        </tr></thead>
        <tbody>
          {summaryRows.map(([key, label]) => (
            <tr key={key}>
              <th scope="row">{label}</th>
              {[plan.local, plan.file, plan.after].map((totals, i) => (
                <td key={i}>{totals[key] ?? '暂无'}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p>相同练习只算一次，练习点不一定直接相加。本机已有的课表、布置和模考成绩会保留。</p>
      {plan.clearsLevel && <p className="merge-warning">合并会清除本页未完成的关卡草稿，模考草稿保留。想先答完可取消合并。</p>}
      <div>
        <button type="button" onClick={onCancel}>取消合并</button>
        <button type="button" onClick={onApply}>下载副本并合并</button>
      </div>
    </section>
  )
}

export function TheoryBackup({ onChange }: { onChange: () => void }) {
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [plan, setPlan] = useState<BackupPlan | null>(null)
  const [recovery, setRecovery] = useState(checkStorage)
  const { hash, key } = useLocation()
  const title = useRef<HTMLHeadingElement>(null)
  const reset = useRef<HTMLButtonElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const wasConfirming = useRef(false)
  const picker = useRef<HTMLInputElement>(null)
  const readId = useRef(0)
  useEffect(() => {
    if (hash !== '#learning-backup-title') return
    const timer = window.setTimeout(() => {
      title.current?.focus()
      title.current?.scrollIntoView?.({ block: 'start' })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [hash, key])
  useEffect(() => {
    function refresh(event: StorageEvent) {
      if (!isLearningKey(event.key)) return
      readId.current++
      setRecovery(checkStorage())
      setConfirm(false)
      setBusy(false)
      setPlan(null)
      setNotice(plan || busy ? '本机记录已更新，请重新选择文件。' : '')
      if (plan) title.current?.focus()
    }
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [plan, busy])
  useEffect(() => () => { readId.current++ }, [])
  useEffect(() => {
    if (confirm) cancel.current?.focus()
    else if (wasConfirming.current) reset.current?.focus()
    wasConfirming.current = confirm
  }, [confirm])

  function fail(error: unknown) {
    setRecovery(checkStorage())
    setNotice(error instanceof DOMException
      ? '保存未完成。请检查本机存储空间和浏览器权限。'
      : error instanceof Error ? error.message : '操作失败，请检查文件和浏览器存储权限。')
  }

  function recover(part: 'raw' | 'portable') {
    try {
      const current = backupRecovery()
      if (!recovery || recovery === 'blocked' || !current || current.raw !== recovery.raw) {
        setRecovery(current)
        setNotice('本机记录已变化，请核对后再下载。')
        return
      }
      const json = current[part]
      if (!json) return
      download(json, part === 'raw' ? '乐理闯关-原始副本' : '乐理闯关-可用记录')
      setNotice('已发起下载。本机记录未变动。')
    } catch (error) { fail(error) }
  }

  async function preview(file: File) {
    const id = ++readId.current
    setBusy(true)
    setConfirm(false)
    setNotice('')
    setPlan(null)
    try {
      const raw = await file.text()
      if (id !== readId.current) return
      const next = await prepareBackup(raw)
      if (id === readId.current) setPlan(next)
    } catch (error) {
      if (id === readId.current) fail(error)
    } finally {
      if (id === readId.current) setBusy(false)
    }
  }

  function restore() {
    if (!plan) return
    setPlan(null)
    try {
      plan.apply(copy => download(copy, '导入前学习记录'))
      onChange()
      setNotice('学习记录已合并。')
    } catch (error) { fail(error) }
    title.current?.focus()
  }

  return (
    <section className="report-backup" aria-labelledby="learning-backup-title">
      <h2 id="learning-backup-title" ref={title} tabIndex={-1} className="text-heading font-semibold">学习记录备份</h2>
      <p className="my-2 text-caption text-muted">备份包含闯关进度、自编题和最近模考，不含草稿。选文件先看预览，确认后下载导入前的本机副本并合并记录。</p>
      {recovery === 'blocked' ? (
        <div className="backup-recovery">
          <p role="alert">无法读取本机学习记录，请检查浏览器存储权限。</p>
          <button type="button" onClick={() => setRecovery(checkStorage())}>重新检查</button>
        </div>
      ) : recovery && (
        <div className="backup-recovery">
          <strong>有记录未通过检查</strong>
          <p>暂时不能合并。请先保留原始副本，它只供排查，不能直接导入。</p>
          <button type="button" onClick={() => recover('raw')}>下载原始副本</button>
          {recovery.portable ? (
            <>
              <p>可用备份包含{recovery.kept.join('、')}，不含{recovery.omitted.join('、')}。可在空白浏览器里导入。</p>
              <button type="button" onClick={() => recover('portable')}>导出可用记录</button>
            </>
          ) : <p>未找到能完整导入的记录，请保留原件。</p>}
        </div>
      )}
      <div className="backup-tools">
        {!recovery && <>
        <button type="button" className={control} disabled={busy || !!plan} onClick={() => {
          try { download(exportBackup(), '乐理学习记录'); setNotice('已生成备份文件。') } catch (error) { fail(error) }
        }}>导出学习记录</button>
        <label className={control + ' backup-pick'} htmlFor="learning-backup">导入学习记录（JSON）
          <input ref={picker} id="learning-backup" className="sr-only" type="file" accept=".json,application/json" disabled={busy}
            onChange={event => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              if (file) void preview(file)
            }} />
        </label>
        </>}
        {confirm ? <div className="backup-alert" onKeyDown={event => {
          if (event.key === 'Escape') setConfirm(false)
        }}>
          <p className="text-body">将删除本机闯关进度、自编题、模考成绩和当前标签页的关卡与模考草稿。清空后不可恢复。</p>
          <button type="button" className={control} onClick={() => {
            try {
              resetLearningData()
              setConfirm(false)
              setRecovery(null)
              onChange()
              setNotice('本机学习记录已清空。')
            } catch (error) { fail(error) }
          }}>确认清空</button>
          <button ref={cancel} type="button" className={control} onClick={() => setConfirm(false)}>取消</button>
        </div> : <button type="button" ref={reset} className={control + ' clear-backup'} disabled={busy || !!plan || recovery === 'blocked'}
          onClick={() => setConfirm(true)}>清空本机数据</button>}
      </div>
      {plan && <MergePreview plan={plan} onApply={restore} onCancel={() => {
        setPlan(null)
        setNotice('已取消，本机记录未变动。')
        picker.current?.focus()
      }} />}
      <p role="status" className="mt-2 text-caption">{busy ? '正在校验备份…' : notice}</p>
    </section>
  )
}
