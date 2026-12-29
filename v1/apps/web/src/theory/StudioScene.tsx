import { Prop } from './StudioArt'
import { FACILITIES, JOURNAL, journalCount, REPUTATION_TIERS } from './studio'

export const ROOM_LIGHT = ['晴海午前', '花影斜阳', '晚霞满窗', '港湾初灯', '星河月夜']
const gifts = ['bell', 'map', 'chair']

/** 与布置预览、合奏共用同一套图层。按钮单独放置，让读屏也能访问场景里的操作。 */
export function StudioScene({ tier, facilities, delivered, waiting = 0, members = [], playing = false }: {
  tier: number
  facilities: string[]
  delivered: number
  waiting?: number
  members?: string[]
  playing?: boolean
}) {
  const objects = [...facilities, ...gifts.slice(0, journalCount(delivered))]
  const names = FACILITIES.filter(item => facilities.includes(item.id))
    .map(item => item.id === 'piano' ? '钢琴' : item.name)
  const label = [
    REPUTATION_TIERS[tier].name + '，' + ROOM_LIGHT[tier],
    names.length ? '已摆放' + names.join('、') : '',
    ...JOURNAL.filter(page => delivered >= page.count).map(page => page.gift),
    waiting ? waiting + ' 位学员等待上课' : '',
    members.length ? members.length + ' 位团员已加入' : '',
  ].filter(Boolean).join('，')

  return (
    <div className="room-picture" data-room={tier} data-playing={playing} role="img" aria-label={label}>
      <img key={tier} className="room-painting" src={'/studio/room-' + tier + '.webp'} width="1440" height="960"
        alt="" fetchPriority="high" draggable={false} />
      <div className="room-glints">
        {Array.from({ length: 15 }, (_, i) => (
          <i key={i} style={{
            left: (43 + i * 13.7 % 39) + '%', top: (39 + i * 2.43 % 12) + '%', animationDelay: (-i * 0.7) + 's',
          }} />
        ))}
      </div>
      <div className="room-beams" />
      {objects.map(name => (
        <div className={'room-furnishing furn-' + name} key={name}>
          <Prop name={name} />
        </div>
      ))}
      <div className="room-motes">
        {Array.from({ length: 19 }, (_, i) => (
          <i key={i} style={{
            left: (5 + i * 23.3 % 87) + '%', top: (8 + i * 12.7 % 82) + '%',
            animationDuration: (6 + i % 5) + 's', animationDelay: (-i * 1.342) + 's',
          }} />
        ))}
      </div>
    </div>
  )
}
