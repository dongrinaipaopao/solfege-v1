import type { Meter } from './relay'

/** 题卡只接收拍号、题码和两张内置插画。生成过程不接触答卷或设备存档。 */
export async function drawInvitation(meter: Meter, code: string, room: HTMLImageElement, trio: HTMLImageElement) {
  await Promise.all([room.decode(), trio.decode()])
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1350
  const context = canvas.getContext('2d')
  if (!context) throw new Error('无法绘制题卡')
  const ctx = context
  const seal = '#a75c29'
  const gold = '#f7d396'
  const ink = '#153c4b'
  const green = '#005958'
  const face = '"PingFang SC","Microsoft YaHei",sans-serif'
  const title = '"Songti SC","STSong","Noto Serif CJK SC",serif'
  function text(s: string, x: number, y: number, size: number, color = ink,
    font = face, weight = 600, align: CanvasTextAlign = 'left') {
    ctx.fillStyle = color
    ctx.font = weight + ' ' + size + 'px ' + font
    ctx.textAlign = align
    ctx.fillText(s, x, y, 892)
  }
  function rule(y: number, color: string, dash: number[] = []) {
    ctx.strokeStyle = color
    ctx.lineWidth = 3
    ctx.setLineDash(dash)
    ctx.beginPath()
    ctx.moveTo(109, y)
    ctx.lineTo(971, y)
    ctx.stroke()
    ctx.setLineDash([])
  }
  function circle(x: number, y: number, radius: number, color: string) {
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, 2 * Math.PI)
    ctx.fillStyle = color
    ctx.fill()
  }

  ctx.fillStyle = '#082b3c'
  ctx.fillRect(0, 0, 1080, 1350)
  const paper = ctx.createLinearGradient(0, 470, 0, 1310)
  paper.addColorStop(0, '#fffdf1')
  paper.addColorStop(1, '#fae8c6')
  ctx.fillStyle = paper
  ctx.fillRect(40, 40, 1000, 1270)
  ctx.drawImage(room, 0, 172, 1440, 648, 40, 40, 1000, 450)
  const dusk = ctx.createLinearGradient(80, 260, 1040, 260)
  dusk.addColorStop(0, '#072537f5')
  dusk.addColorStop(0.55, '#093848bb')
  dusk.addColorStop(1, '#23586855')
  ctx.fillStyle = dusk
  ctx.fillRect(40, 40, 1000, 450)
  ctx.strokeStyle = '#c9a670'
  ctx.lineWidth = 2
  ctx.strokeRect(55, 55, 970, 1240)
  text('乐理闯关　/　海边琴房', 106, 154, 32, gold)
  text('听鼓接力', 99, 292, 103, '#fff6de', title, 800)
  text('来听我排的两小节鼓点。', 108, 399, 38, '#e5fffb')
  circle(817, 274, 162, gold)
  circle(817, 274, 159, '#154353')
  circle(817, 274, 150, gold)
  circle(817, 274, 147, '#2a6b6e')
  ctx.save()
  ctx.clip()
  ctx.drawImage(trio, 280, 0, 280, 280, 672, 137, 290, 290)
  ctx.restore()

  text('五位题码', 109, 596, 40, seal)
  text(meter + ' 拍　·　两小节', 971, 596, 37, ink, face, 650, 'right')
  rule(642, '#cfb98a')
  text(code, 540, 816, 147, green, 'Menlo,Consolas,monospace', 700, 'center')
  rule(911, '#c4a675', [10, 11])
  for (const x of [40, 1040]) circle(x, 911, 32, '#082b3c')
  const steps = ['打开「我的琴房」，进入「节奏排练」', '点「听鼓接力」，再点「输入题码」', '输入上面五个数字，听完把鼓点拼回来']
  steps.forEach((label, i) => {
    const y = 1024 + i * 98
    circle(144, y - 14, 30, green)
    text(String(i + 1), 144, y - 2, 35, '#fff6de', face, 750, 'center')
    text(label, 204, y, 39)
  })
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => {
    if (blob) resolve(blob)
    else reject(new Error('无法导出题卡'))
  }, 'image/png'))
}
