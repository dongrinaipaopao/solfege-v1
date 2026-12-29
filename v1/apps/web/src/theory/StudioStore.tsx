import { Glyph } from './TheoryLayout'
import { BAND, Mark, Musician, Prop } from './StudioArt'
import { displayedFacilities, FACILITIES, ownedFacilities, REPUTATION_TIERS } from './studio'
import { MEMBERS, UPGRADES, nextUpgradeCost, upgradeLevel, type TheoryProgress } from './room'
import type { StudioPanel } from './StudioStage'

export function StudioStore({ progress, tier, onOpen, onBuy, onToggle, onUpgrade }: {
  progress: TheoryProgress
  tier: number
  onOpen: (panel: StudioPanel) => void
  onBuy: (id: string) => void
  onToggle: (id: string) => void
  onUpgrade: (id: string, name: string) => void
}) {
  const owned = ownedFacilities(progress)
  const shown = displayedFacilities(progress)
  return (
    <>
      <section className="room-shop" aria-label="琴房商店">
        <header className="room-section-heading">
          <h2><Mark name="shop" size={23} />琴房商店</h2>
          <span>已购 {owned.length}/{FACILITIES.length} · 每单 <b>+{owned.length}</b> 练习点</span>
        </header>
        <div className="facility-shelf">
          {FACILITIES.map(item => {
            const has = owned.includes(item.id)
            const locked = tier < item.tier && !has
            const visible = shown.includes(item.id)
            const toggle = visible ? '收纳' : '摆放'
            return (
              <article key={item.id} className="facility-slot" data-owned={has} data-locked={locked}>
                <button type="button" className="inspect-item" aria-haspopup="dialog" aria-label={'预览' + item.name}
                  onClick={() => onOpen({ preview: item.id })}>
                  <Mark name="eye" size={17} />
                  <Prop name={item.id} />
                </button>
                <div>
                  <h3>{item.name}</h3>
                  <p>{locked ? REPUTATION_TIERS[item.tier].name + '解锁' : has ? '每单 +1 · ' + (visible ? '已摆放' : '已收纳') : item.description}</p>
                </div>
                {has ? (
                  <button type="button" className="room-price" onClick={() => onToggle(item.id)} aria-label={toggle + item.name}>{toggle}</button>
                ) : (
                  <button type="button" className="room-price" disabled={locked || progress.points < item.cost}
                    aria-label={item.cost + ' 点'} title={locked ? '口碑不足' : '购买' + item.name}
                    onClick={() => onBuy(item.id)}>
                    <Mark name={locked ? 'lock' : 'music'} size={15} />{item.cost} 点
                  </button>
                )}
              </article>
            )
          })}
        </div>
      </section>

      <div className="room-bottom">
        <section className="room-upgrades">
          <header className="room-section-heading">
            <h2><Glyph name="levels" size={23} />琴房升级</h2>
          </header>
          <div className="upgrade-list">
            {UPGRADES.map(upgrade => {
              const cost = nextUpgradeCost(progress, upgrade.id)
              const level = upgradeLevel(progress, upgrade.id)
              return (
                <div className="upgrade-row" key={upgrade.id}>
                  <div aria-hidden="true"><Mark name={upgrade.id === 'room' ? 'lamp' : 'piano'} size={24} /></div>
                  <div>
                    <h3>{upgrade.name}<small>Lv.{level} / {upgrade.costs.length}</small></h3>
                    <p>{upgrade.description}</p>
                  </div>
                  <button type="button" className="room-price" disabled={cost === null || cost > progress.points}
                    onClick={() => onUpgrade(upgrade.id, upgrade.name)}>
                    {cost !== null && <Mark name="music" size={15} />}
                    {cost === null ? '已满级' : cost + ' 点'}
                  </button>
                </div>
              )
            })}
          </div>
        </section>
        <section className="room-band">
          <header className="room-section-heading">
            <h2><Mark name="music" size={23} />我的团员</h2>
            <button type="button" onClick={() => onOpen('concert')} aria-haspopup="dialog">去合奏 <Glyph name="next" size={15} /></button>
          </header>
          <div className="room-players">
            {MEMBERS.map((member, i) => {
              const unlocked = progress.members.includes(member.id)
              return (
                <article key={member.id} data-joined={unlocked}>
                  <div className="player-scene"><Musician index={i} />
                    <span>{unlocked ? '已加入' : member.unlockStars + ' 星 · 未解锁'}</span>
                  </div>
                  <h3>{BAND[i].name}<small>{member.name}</small></h3>
                  <p>{member.specialty}</p>
                </article>
              )
            })}
          </div>
        </section>
      </div>
    </>
  )
}
