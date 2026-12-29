import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Mark, Prop } from './StudioArt'
import { DeskDialog } from './StudioDesk'
import { ROOM_LIGHT, StudioScene } from './StudioScene'
import { Glyph } from './TheoryLayout'
import type { TheoryProgress } from './room'
import {
  displayedFacilities, FACILITIES, ownedFacilities, REPUTATION_TIERS, roomIndex, studioOf,
  tierIndex, type StudioDecor,
} from './studio'

export function Panorama({ progress, tier, onDismiss }: {
  progress: TheoryProgress; tier: number; onDismiss: () => void
}) {
  const studio = studioOf(progress)
  const room = roomIndex(studio, tier)
  return (
    <DeskDialog title={REPUTATION_TIERS[room].name + ' · ' + ROOM_LIGHT[room]} variant="desk-view" onDismiss={onDismiss}>
      <StudioScene tier={room} facilities={displayedFacilities(progress)} delivered={studio.delivered} />
    </DeskDialog>
  )
}

export function StudioDecorator({ progress, score, preview, onDismiss, onArrange, onBuy }: {
  progress: TheoryProgress
  score: number
  preview?: string
  onDismiss: () => void
  onArrange: (decor: StudioDecor, message: string) => void
  onBuy: (id: string) => void
}) {
  const studio = studioOf(progress)
  const tier = tierIndex(score)
  const current = roomIndex(studio, tier)
  const [room, setRoom] = useState(current)
  const [item, setItem] = useState(preview ?? FACILITIES[0].id)
  const [showRooms, setShowRooms] = useState(!preview)
  const facility = FACILITIES.find(f => f.id === item) ?? FACILITIES[0]
  const has = ownedFacilities(progress).includes(item)
  const visible = displayedFacilities(progress)
  const out = visible.includes(item)
  const locked = !has && facility.tier > tier
  const scene = showRooms ? room : current
  const next = REPUTATION_TIERS[tier + 1]
  const auto = studio.decor?.room === undefined
  const pinned = studio.decor?.room === room
  const hidden = studio.decor?.hidden ?? []
  const name = REPUTATION_TIERS[room].name

  return (
    <DeskDialog title="布置琴房" variant="desk-decor" onDismiss={onDismiss}>
      <div className="decor-space">
        <div className="decor-model">
          <StudioScene tier={scene} facilities={showRooms || out ? visible : [...visible, item]}
            delivered={studio.delivered} />
          <span>{scene !== current || (!showRooms && !out) ? '预览' : '实景'} · {ROOM_LIGHT[scene]}</span>
        </div>
        <div className="decor-controls">
          <div className="desk-toggle" role="group" aria-label="选择布置内容">
            <button type="button" aria-pressed={showRooms} onClick={() => setShowRooms(true)}>房型</button>
            <button type="button" aria-pressed={!showRooms} onClick={() => setShowRooms(false)}>设施</button>
          </div>
          {showRooms ? (
            <>
              <p className="desk-note">口碑 {score} · {next ? '再得 ' + (next.min - score) + ' 解锁' + next.name : '已解锁所有房型'}</p>
              <div className="decor-list" role="group" aria-label="预览房型">
                {REPUTATION_TIERS.map((t, i) => (
                  <button type="button" key={t.name} aria-pressed={i === room} onClick={() => setRoom(i)}>
                    <img src={'/studio/room-' + i + '.webp'} alt="" width="72" height="48" />
                    <b>{t.name}</b>
                    <small>{i > tier ? <><Mark name="lock" size={14} />{t.min} 口碑</> :
                      i === current ? '使用中' : '已解锁'}</small>
                  </button>
                ))}
              </div>
              <div className="decor-actions">
                <button className="room-action" type="button" disabled={room > tier || pinned}
                  onClick={() => onArrange({ ...studio.decor, room }, '已把' + name + '设为常用房型。')}>
                  {pinned ? '已设为常用' : '设为常用'}
                </button>
                <button className="room-quiet" type="button" disabled={auto}
                  onClick={() => onArrange({ hidden }, '琴房将随口碑自动变化。')}>
                  {auto ? '正随口碑变化' : '恢复自动升级'}
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="desk-note">练习点 {progress.points} · 每件设施每单多得 1 点，收纳后仍有效。</p>
              <div className="decor-list" role="group" aria-label="试放设施">
                {FACILITIES.map(f => (
                  <button type="button" key={f.id} aria-pressed={item === f.id} onClick={() => setItem(f.id)}>
                    <Prop name={f.id} />
                    <b>{f.name}</b>
                    <small>{visible.includes(f.id) ? '已摆放' : progress.upgrades[f.id] ? '已收纳'
                      : f.tier > tier ? <><Mark name="lock" size={14} />{REPUTATION_TIERS[f.tier].min} 口碑</> : f.cost + ' 点'}</small>
                  </button>
                ))}
              </div>
              <div className="decor-actions">
                {has ? (
                  <button className="room-action" type="button"
                    onClick={() => onArrange({
                      ...studio.decor, hidden: out ? [...hidden, item] : hidden.filter(id => id !== item),
                    }, facility.name + (out ? '已收纳，订单加成保留。' : '已摆好。'))}>
                    {out ? '收纳' : '摆放'}{facility.name}
                  </button>
                ) : (
                  <button type="button" className="room-action" disabled={locked || progress.points < facility.cost}
                    onClick={() => onBuy(item)}>购买{facility.name} · {facility.cost} 点</button>
                )}
                {!has && (locked ? <span>{REPUTATION_TIERS[facility.tier].name}解锁</span>
                  : progress.points < facility.cost && <Link to="/theory">差 {facility.cost - progress.points} 点，去练习 <Glyph name="next" size={14} /></Link>)}
              </div>
            </>
          )}
        </div>
      </div>
    </DeskDialog>
  )
}
