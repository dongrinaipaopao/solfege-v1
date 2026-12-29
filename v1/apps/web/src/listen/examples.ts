import { THEORY_LEVELS } from '../theory/levels'

/**
 * 只给概念卡配短示范。一个 step 表示一次起音，notes 中的音同时发声。
 * 以秒表示基本单位，时值是它的倍数，图和声音从同一份数据生成。
 */
export type Step = {
  notes: string[]
  units: number
  label: string
  accent?: 1 | 2 | 3
}

export interface Clip {
  title: string
  detail: string
  steps: Step[]
  unit: number
  /** 正拍提示的间隔（单位数）。 */
  tick?: number
  /** 保持到结尾的背景和弦。 */
  support?: string[]
}

export interface Pair {
  cue: string
  clips: [Clip, Clip]
}

function pair(cue: string, a: Clip, b: Clip): Pair {
  return { cue, clips: [a, b] }
}

/** 空格隔开连续起音，加号连接同时发声的音。 */
function keys(title: string, detail: string, groups: string, unit = 0.58): Clip {
  return {
    title, detail, unit,
    steps: groups.split(' ').map(group => ({
      notes: group.split('+'), units: 1, label: group.replaceAll('+', ' · '),
    })),
  }
}

function count(title: string, detail: string, lengths: number[]): Clip {
  return {
    title, detail, unit: 0.65, tick: 1,
    steps: lengths.map(units => ({ units, notes: ['C4'], label: units + ' 拍' })),
  }
}

/** 3、2、1 分别为强、次强、弱。 */
function pulse(title: string, detail: string, pattern: string, unit: number): Clip {
  return {
    title, detail, unit,
    steps: [...pattern].map(num => ({
      units: 1, notes: [], accent: Number(num) as 1 | 2 | 3, label: ['', '弱', '次强', '强'][Number(num)],
    })),
  }
}

function rhythm(title: string, detail: string, pattern: number[], unit: number, tick: number): Clip {
  return {
    title, detail, unit, tick,
    steps: pattern.map((units, i) => ({
      units, notes: [], accent: i ? 2 : 3, label: String(units),
    })),
  }
}

const majorC = 'C4+E4+G4'
const minorC = 'C4+E♭4+G4'
const majorG = 'G3+B3+D4'
const majorD = 'D4+F♯4+A4'
const minorD = 'D4+F4+A4'
const upC = 'C4 D4 E4 F4 G4 A4 B4 C5'
const minorA = 'A3 B3 C4 D4 E4 F4 G4 A4'
const heldC = ['C3', 'E3', 'G3']

export const PAIRS: Readonly<Record<string, Pair>> = {
  'A-01': pair('从中央 C 出发。第二个音落在高音谱表的哪一条线上？',
    keys('第一线 E4', '第二个音是 E4。高音谱表从下往上数，第一线记 E4。', 'C4 E4'),
    keys('第二线 G4', '第二个音是 G4。高音谱号的卷曲处围着第二线。', 'C4 G4')),
  'A-02': pair('每声轻响是一拍。听钢琴音持续了几拍。',
    count('二分音符', '四分音符为一拍，二分音符持续两拍。', [2]),
    count('附点二分音符', '附点多出原时值的一半，2 拍加 1 拍，共 3 拍。', [3])),
  'A-03': pair('两拍里，钢琴重新起音了吗？轻响只用来数拍。',
    count('延音线相连', '两个同音高的四分音符用延音线连接，起音一次，持续两拍。', [2]),
    count('分别起音', '两个四分音符各奏一次。总时值相同，第二拍能听到再次起音。', [1, 1])),
  'A-04': pair('先听中央 C，再听另一个 C。第二个音向哪边走？',
    keys('高八度 C5', 'C4 上行一个八度到 C5，频率变为原来的两倍。', 'C4 C5'),
    keys('低八度 C3', 'C4 下行一个八度到 C3，频率变为原来的一半。', 'C4 C3')),
  'A-05': pair('从高音谱表第一线 E4 往下听，落在哪条加线上？',
    keys('下加一线 C4', 'E4 到 C4 下行三度，落在高音谱表下加一线。', 'E4 C4'),
    keys('下加二线 A3', 'E4 到 A3 下行五度，比下加一线的 C4 再低一个三度。', 'E4 A3')),
  'A-06': pair('同一小节里第一次是升 F，再次弹这个音时有没有还原？',
    keys('保持升 F', '同小节、同八度的 F 仍受前一个临时升号影响。', 'F♯4 F♯4'),
    keys('还原为 F', '第二个音加还原号，F♯4 降半音回到 F4。', 'F♯4 F4')),
  'A-07': pair('听主音有没有和上方的音快速交替。',
    keys('长音', '一直保持 C4，声音没有在两个音高间交替。', 'C4', 1.2),
    keys('颤音示意', '这里用 C4 和上方二度 D4 快速交替，示意颤音。', 'C4 D4 C4 D4 C4 D4 C4 D4 C4 D4', 0.12)),
  'A-08': pair('简谱 1=C。听三个音是逐级走还是跳着走。',
    keys('1 2 3', '从 C 依次上行到 D、E，每次走一级。', 'C4 D4 E4'),
    keys('1 3 5', '从 C 跳到 E，再跳到 G，两次都是三度。', 'C4 E4 G4')),

  'B-01': pair('六个等长的八分音符，听重音怎样分组。',
    pulse('6/8 · 两组', '第 1、4 个音分别是强、次强，每组三个八分音符。', '311211', 0.32),
    pulse('3/4 · 三组', '同样长的六个八分音符，每两个组成一拍。这里加重每拍开头来示意分组。', '312121', 0.32)),
  'B-02': pair('轻响标出正拍。第二拍开始时有没有新的鼓声？',
    rhythm('切分节奏', '八分、四分、八分的时值比为 1∶2∶1。第二个鼓点跨过第二拍的起点。', [1, 2, 1], 0.39, 2),
    rhythm('均分节奏', '四个八分音符一样长，第三个鼓点和第二拍一起落下。', [1, 1, 1, 1], 0.39, 2)),
  'B-03': pair('同是 7/8，较长的那组在开头还是结尾？',
    pulse('2 + 2 + 3', '第 1、3、5 个音开始新的一组。最后一组有三个音。', '3121211', 0.3),
    pulse('3 + 2 + 2', '第 1、4、6 个音开始新的一组。第一组有三个音。', '3112121', 0.3)),
  'B-04': pair('把重音当作落脚点，数一数隔几拍再落脚。',
    pulse('三拍子', '强、弱、弱循环，六拍里有两次重落点。', '311311', 0.36),
    pulse('二拍子', '强、弱循环，六拍里有三次重落点。', '313131', 0.36)),
  'B-05': pair('两拍都分成长、短两段。注意第二次起音离结尾有多近。',
    rhythm('附点 · 3∶1', '附点四分音符占 1.5 拍，八分音符占半拍。', [3, 1], 0.4, 2),
    rhythm('复附点 · 7∶1', '复附点四分音符占 1.75 拍，余下四分之一拍给十六分音符。', [7, 1], 0.2, 4)),
  'B-06': pair('同样是一拍，听听这一拍平均分成了几份。',
    rhythm('三个八分三连音', '一拍分三份，每个八分三连音占三分之一拍。', [1, 1, 1], 0.4, 3),
    rhythm('两个八分音符', '一拍分两份，每个八分音符占半拍。', [1, 1], 0.6, 2)),
  'B-07': pair('都是四下。听相邻两次起音之间相隔多久。',
    pulse('每分钟 60 拍', '原速下，每拍 1 秒。四拍共 4 秒。', '3111', 1),
    pulse('每分钟 120 拍', '原速下，每拍 0.5 秒。四拍共 2 秒。', '3111', 0.5)),
  'B-08': pair('第一声重拍之前有没有两个轻轻的鼓点？',
    pulse('弱起', '4/4 拍，先在第四拍弹两个八分音符，再进入下一小节的强拍。', '1131112111', 0.23),
    pulse('强拍起', '从完整小节的第一拍出发，这里没有提前进入的弱起音。', '31112111', 0.23)),

  'C-01': pair('两组都从 C 出发，听第二个音离 C 有多远。',
    keys('大三度', 'C 到 E 跨三个字母，相距四个半音。', 'C4 E4'),
    keys('小三度', 'C 到 E♭ 也跨三个字母，相距三个半音。', 'C4 E♭4')),
  'C-02': pair('把下方的 C 移高八度，听跨度怎样改变。',
    keys('原音程 · 大三度', 'C4 上行到 E4，跨度较窄。', 'C4 E4'),
    keys('转位 · 小六度', 'E4 到 C5。三度转成六度，大转小。', 'E4 C5')),
  'C-03': pair('从 E 出发，目标音是 G 还是升 G？',
    keys('E 上方大三度', 'E4 到 G♯4 是四个半音，构成大三度。', 'E4 G♯4'),
    keys('E 上方小三度', 'E4 到 G4 是三个半音，构成小三度。', 'E4 G4')),
  'C-04': pair('两个声部各走半音，最后是收拢还是展开？',
    keys('向内收拢', 'B3 升到 C4，F4 降到 E4。减五度收拢为大三度。', 'B3+F4 C4+E4', 0.88),
    keys('向外展开', 'F4 降到 E4，B4 升到 C5。增四度展开为小六度。', 'F4+B4 E4+C5', 0.88)),
  'C-05': pair('下方的 C 不变，比较纯四度与增四度。',
    keys('纯四度', 'C4 和 F4 相距五个半音。', 'C4+F4', 1.4),
    keys('增四度', '上方音升半音变成 F♯4，相距六个半音。', 'C4+F♯4', 1.4)),
  'C-06': pair('两次都是从 C 到 D。留意有没有多出一个八度。',
    keys('大二度', 'C4 到 D4 是大二度。', 'C4 D4'),
    keys('大九度', 'C4 到 D5 比大二度多一个八度，是复音程。', 'C4 D5')),
  'C-07': pair('两个音同时弹下，比较宽阔的五度和紧挨的小二度。',
    keys('纯五度', 'C4 和 G4 相隔七个半音，属于完全协和音程。', 'C4+G4', 1.48),
    keys('小二度', 'C4 和 D♭4 只差一个半音，属于不协和音程。', 'C4+D♭4', 1.48)),
  'C-08': pair('先听 F，再找它上方相隔七个半音的音。',
    keys('F 上方纯五度', '从 F 数到 C 是五度，F4 到 C5 为七个半音。', 'F4 C5'),
    keys('F 上方增四度', 'F4 到 B4 是四度，相距六个半音。', 'F4 B4')),
  'D-01': pair('根音 C 和五音 G 不动，只听中间的音。',
    keys('C 大三和弦', '三音是 E。由下往上是大三度和小三度。', majorC, 1.65),
    keys('C 小三和弦', '把 E 降到 E♭。由下往上变成小三度和大三度。', minorC, 1.65)),
  'D-02': pair('四个音的音名相同。注意最低音在 G 还是 B。',
    keys('G7 原位', '根音 G 在低音声部，上面依次是 B、D、F。', 'G3+B3+D4+F4', 1.7),
    keys('G7 第一转位', 'G3 移高八度，最低音换成了三音 B3。', 'B3+D4+F4+G4', 1.7)),
  'D-03': pair('从 C 大调的主和弦出发，第二个和弦的根音在哪里？',
    keys('主到下属', '先听 C 大三和弦，再听 F 大三和弦。低音从 C3 上行到 F3。', 'C3+E3+G3 F3+A3+C4', 0.92),
    keys('主到属', '第二个是 G 大三和弦。低音从 C3 上行到 G3。', 'C3+E3+G3 ' + majorG, 0.92)),
  'D-04': pair('C 大调中，低音都从 G 走向 C。比较最高音的落点。',
    keys('落在主音 C', '原位属和弦到原位主和弦，最高声部从 B4 到 C5，示范完满正格终止。', 'G3+D4+G4+B4 C3+E4+G4+C5', 1.12),
    keys('落在三音 E', '还是原位属到原位主，最高声部从 D5 到 E5，结束在主和弦的三音上。', 'G3+B3+G4+D5 C3+C4+G4+E5', 1.12)),
  'D-05': pair('在 C 大调中，两段都走向 G 和弦，先听第一个和弦的三音。',
    keys('D 大三和弦到 G', '起始和弦有 F♯，D 大三和弦在这里作属的属和弦。', 'D3+A3+D4+F♯4 G3+B3+D4+G4', 1),
    keys('D 小三和弦到 G', '三音是 F 自然音。D 小三和弦是 C 大调的二级和弦。', 'D3+A3+D4+F4 G3+B3+D4+G4', 1)),
  'D-06': pair('背景保持 C 大三和弦。旋律经过 D 之后，是回头还是继续上行？',
    { ...keys('辅助音', 'C 到 D 再回到 C。D 离开和弦音又回到原音。', 'C4 D4 C4'), support: heldC },
    { ...keys('经过音', '从 C 经 D 走到 E。D 连接两个不同的和弦音。', 'C4 D4 E4'), support: heldC }),
  'D-07': pair('同一个 C 大三和弦，听最低的音。',
    keys('第一转位', '三音 E 在最下方，根音 C 放在上方。', 'E4+G4+C5', 1.65),
    keys('第二转位', '五音 G 在最下方，根音 C 在中间。', 'G4+C5+E5', 1.65)),
  'D-08': pair('根音 D 和五音 A 不动，分辨 F♯ 和 F。',
    keys('D 大三和弦', 'D 到 F♯ 是大三度。三音是 F♯。', majorD, 1.65),
    keys('D 小三和弦', '三音降低半音，D 到 F 变成小三度。', minorD, 1.65)),

  'E-01': pair('都用白键弹。留意音阶从哪个音开始，最后又回到哪个音。',
    keys('C 自然大调', '从 C 开始，依次弹白键到高八度的 C。', upC, 0.32),
    keys('A 自然小调', '同样没有升降号，这次主音是 A。', minorA, 0.32)),
  'E-02': pair('听中间的 G 有没有升高半音。',
    keys('D 大调音阶片段', 'D 大调有 F♯ 和 C♯。这里依次是 F♯、G、A。', 'F♯4 G4 A4'),
    keys('A 大调音阶片段', 'A 大调多一个 G♯。这里第二个音升高半音。', 'F♯4 G♯4 A4')),
  'E-03': pair('从 C 弹到高八度的 C，注意 E 和 G 之间有没有 F。',
    keys('C 宫五声', 'C、D、E、G、A 是宫、商、角、徵、羽。最后回到 C。', 'C4 D4 E4 G4 A4 C5', 0.4),
    keys('C 自然大调', '多出 F 和 B，七个不同的音依次上行，再回到 C。', upC, 0.4)),
  'E-04': pair('听两组属七到主和弦的解决，比较落点。',
    keys('落到 C', 'G7 中的 B 走向 C，F 走向 E，解决到 C 大三和弦。', 'G3+B3+F4+G4 C3+C4+E4+G4', 1.05),
    keys('落到 G', 'D7 中的 F♯ 走向 G，C 走向 B，解决到 G 大三和弦。单凭这两下还不能断定转调。', 'D3+F♯3+C4+D4 G2+G3+B3+D4', 1.05)),
  'E-05': pair('从 E 上行到 A。留意 F 到下一个音的距离。',
    keys('A 和声小调', 'F 到 G♯ 是增二度，G♯ 再上行半音到 A。', 'E4 F4 G♯4 A4'),
    keys('A 自然小调', 'F 后面是 G，G 到 A 是一个全音。', 'E4 F4 G4 A4')),
  'E-06': pair('主音都是 D。第六个音是 B 还是降 B？',
    keys('D 多利亚', '第六级是 B，与 D 构成大六度。', 'D4 E4 F4 G4 A4 B4 C5 D5', 0.36),
    keys('D 自然小调', '第六级是 B♭，比多利亚调式低半音。', 'D4 E4 F4 G4 A4 B♭4 C5 D5', 0.36)),
  'E-07': pair('同一组五声音列，哪一个音听起来像出发点和落脚点？',
    keys('C 宫调式', '这里从 C 开始并回到 C，宫音是主音。', 'C4 D4 E4 G4 A4 C5', 0.41),
    keys('A 羽调式', '音名集合相同，从 A 开始并回到 A，羽音是主音。', 'A3 C4 D4 E4 G4 A4', 0.41)),
  'E-08': pair('都落在 E，听倒数第二个音离终点还有多远。',
    keys('e 和声小调片段', 'D♯ 到 E 仅差半音。还要结合调号和终止等线索判断全曲调性。', 'B3 C4 D♯4 E4'),
    keys('e 自然小调片段', 'D 自然音上行一个全音到 E。这里没有升高第七级。', 'B3 C4 D4 E4')),
}

const pairsByLevel = new Map(THEORY_LEVELS.map(level =>
  [level.id, PAIRS[level.knowledgePoint.slice(0, 4)]],
))

export function lessonPair(levelId: string): Pair | undefined {
  return pairsByLevel.get(levelId)
}
