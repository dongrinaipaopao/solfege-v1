import { afterClassNote, type Ledger } from './ledger'

/** 仅接收日期和计数。卡面永远没有自编题目、原始作答或人物姓名等可识别信息。 */
export async function drawLedgerCard(ledger: Ledger, painting: HTMLImageElement, sample: boolean): Promise<Blob> {
  await painting.decode()
  const card = document.createElement('canvas')
  card.width = 1080
  card.height = 1350
  const context = card.getContext('2d')
  if (!context) throw new Error('此浏览器无法生成图片')
  const ctx = context

  const ink = '#183d4d'
  const teal = '#146766'
  const bronze = '#955324'
  const paper = '#fff6e3'
  const display = '"Songti SC","STSong","Noto Serif CJK SC",serif'
  const face = '"PingFang SC","Microsoft Yahei",system-ui,sans-serif'

  function text(value: string, x: number, y: number, size: number, color: string,
    align: CanvasTextAlign = 'left', width = 860, font = face, weight = 600) {
    ctx.font = weight + ' ' + size + 'px ' + font
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.fillText(value, x, y, width)
  }
  function line(x: number, y: number, x2: number, y2: number, color: string, width: number) {
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x2, y2)
    ctx.lineWidth = width
    ctx.strokeStyle = color
    ctx.stroke()
  }

  const ocean = ctx.createLinearGradient(0, 0, 1080, 1350)
  ocean.addColorStop(0, '#0c3044')
  ocean.addColorStop(0.64, '#164756')
  ocean.addColorStop(1, '#0c2339')
  ctx.fillStyle = ocean
  ctx.fillRect(0, 0, 1080, 1350)
  ctx.fillStyle = paper
  ctx.fillRect(40, 40, 1000, 1216)
  ctx.drawImage(painting, 40, 40, 1000, 455)
  ctx.strokeStyle = '#e9c17c'
  ctx.lineWidth = 2
  ctx.strokeRect(54, 54, 972, 1188)

  text('乐理闯关', 90, 155, 32, '#ffe1a2')
  text('海边琴房', 88, 261, 73, '#fff7df', 'left', 350, display, 800)
  text(ledger.day.replaceAll('-', '  /  '), 91, 335, 32, '#ffebb8', 'left', 320, 'Georgia, serif')
  if (sample) text('离线试玩', 91, 407, 29, '#b6e7e5')

  text('课后小票', 99, 584, 52, ink, 'left', 380, display, 800)
  text(ledger.slots > 0 && ledger.slots === ledger.done ? '今日已下课' : '今日练习', 978, 578, 33, bronze, 'right')
  line(99, 621, 981, 621, '#c5a778', 2)
  const stats = [
    [ledger.sessions + ' 次', '整关练习'],
    [ledger.reviewed + ' 题', '订正与回顾'],
    [ledger.done + ' / ' + ledger.slots, '学员交付'],
  ]
  stats.forEach(([number, caption], i) => {
    const x = 246 + i * 294
    text(number, x, 716, 56, teal, 'center', 252, face, 750)
    text(caption, x, 780, 32, '#43606a', 'center')
    if (i > 0) line(x - 147, 670, x - 147, 783, '#d9c5a4', 2)
  })
  ctx.setLineDash([8, 9])
  line(99, 830, 981, 830, '#c5a778', 2)
  ctx.setLineDash([])
  text(ledger.unknown ? '有记录的练习点' : '今日获得练习点', 99, 919, 42, ink)
  text('+' + ledger.total, 978, 925, 77, bronze, 'right', 400, 'Georgia, serif', 700)
  text('闯关 +' + ledger.practice + '　　学员报酬 +' + ledger.tuition, 100, 987, 32, '#43606a')
  if (ledger.unknown) text('另有 ' + ledger.unknown + ' 笔旧订单未记录金额', 100, 1040, 27, bronze)
  line(99, 1083, 981, 1083, '#c5a778', 2)
  text(afterClassNote(ledger), 540, 1171, 34, ink, 'center', 883, display)
  text(sample ? '乐理闯关　·　试玩示例' : '乐理闯关　·　海边琴房', 540, 1316, 29, '#ffe7bc', 'center')
  return new Promise((resolve, reject) => card.toBlob(blob => {
    if (blob) resolve(blob)
    else reject(new Error('未能生成图片'))
  }, 'image/png'))
}
