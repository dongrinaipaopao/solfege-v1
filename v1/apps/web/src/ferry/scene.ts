// 《末班渡轮》原型的分层手绘场景。固定种子使两次盲听的画面一致。
export function createScene(canvas: HTMLCanvasElement) {
  let c = canvas.getContext('2d')!
  const W = 1440,
    H = 600,
    P = Math.PI,
    T = P * 2,
    { sin, cos } = Math
  let seed = 1771
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296,
    r = (a: number, b: number) => a + rand() * (b - a)
  function rect(x: number, y: number, w: number, h: number, s: string | CanvasGradient) {
    c.fillStyle = s
    c.fillRect(x, y, w, h)
  }
  function circ(x: number, y: number, d: number, s: string | CanvasGradient) {
    c.fillStyle = s
    c.beginPath()
    c.arc(x, y, d, 0, T)
    c.fill()
  }
  function seg(x: number, y: number, X: number, Y: number, w: number, s: string | CanvasGradient) {
    c.strokeStyle = s
    c.lineWidth = w
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(X, Y)
    c.stroke()
  }
  function poly(a: number[], s: string | CanvasGradient) {
    c.fillStyle = s
    c.beginPath()
    for (let i = 0; i < a.length; i += 2) c.lineTo(a[i], a[i + 1])
    c.closePath()
    c.fill()
  }
  function glow(x: number, y: number, d: number, col: string) {
    let g = c.createRadialGradient(x, y, 0, x, y, d)
    g.addColorStop(0, col)
    g.addColorStop(1, col.slice(0, 7) + '00')
    rect(x - d, y - d, d * 2, d * 2, g)
  }
  function grad(a: number, b: number, stops: [number, string][]) {
    let g = c.createLinearGradient(0, a, 0, b)
    stops.forEach(([i, s]) => g.addColorStop(i, s))
    return g
  }
  function light(x: number, y: number, d: number) {
    glow(x, y, d * 6, '#ff964465')
    circ(x, y, d, '#ffcc76')
    circ(x, y, d * 0.57, '#fff4cc')
  }
  function layer(draw: () => void) {
    let tmp = document.createElement('canvas')
    tmp.width = W
    tmp.height = H
    const old = c
    c = tmp.getContext('2d')!
    draw()
    c = old
    return tmp
  }
  const sky = layer(() => {
    rect(
      0,
      0,
      W,
      395,
      grad(0, 382, [
        [0, '#0a1b47'],
        [0.26, '#254c83'],
        [0.55, '#666fa5'],
        [0.76, '#cc8294'],
        [0.94, '#ffae7c'],
        [1, '#ffe7ae'],
      ]),
    )
    glow(905, 372, 470, '#ffc79572')
    for (let i = 0; i < 425; i++) {
      let x = r(0, W),
        y = r(0, 249)
      c.globalAlpha = r(0.15, 0.95) * (1 - y / 300)
      circ(x, y, r(0.33, 1.45), '#d6f9ff')
    }
    c.globalAlpha = 1
    glow(902, 165, 152, '#fff6d629')
    glow(902, 165, 85, '#fff8ce4a')
    circ(902, 165, 43, '#ffedba')
    circ(902, 165, 41, '#fff4d5')
    for (let i = 0; i < 64; i++) {
      let a = r(0, T),
        b = r(0, 37)
      circ(902 + b * cos(a), 165 + b * sin(a), r(0.6, 5), '#f9c89823')
    }
    for (let [x, y, s] of [
      [-90, 144, 1.8],
      [1098, 136, 1.22],
      [1190, 245, 1.61],
      [338, 247, 1.16],
      [617, 290, 0.89],
      [8, 297, 1.05],
      [746, 199, 0.44],
      [950, 268, 0.54],
    ]) {
      c.save()
      c.translate(x, y)
      c.scale(s, s)
      for (let i = 0; i < 52; i++) {
        let u = r(0, 300),
          v = r(1, 13),
          h = (sin((u / 300) * P) * 36 + 7) * r(0.4, 1)
        c.fillStyle = '#45447f26'
        c.beginPath()
        c.ellipse(u, -h * 0.54, r(18, 54), v, 0, 0, T)
        c.fill()
      }
      for (let i = 0; i < 40; i++) {
        let u = r(-30, 320),
          v = r(-9, 12)
        rect(u, v, r(4, 123), r(0.5, 2.4), v > 1 ? '#ffba9942' : '#ffbfd526')
      }
      c.restore()
    }
    for (let i = 0; i < 85; i++) {
      let x = r(0, W),
        y = r(268, 375)
      rect(x, y, r(6, 104), r(0.4, 1.5), '#ffd39f35')
    }
    for (let j = 0; j < 3; j++) {
      let m = [0, 395]
      for (let x = 0; x <= W + 6; x += 6) {
        let v = 0.3 + Math.abs(x - 865) / 730
        let y =
          369 -
          v * (54 - j * 15 + 28 * sin(x / 94 + j * 3) + 12 * cos(x / 34 + j) + 8 * sin(x / 16)) +
          r(-2.2, 2.2) +
          j * 6
        m.push(x, y)
      }
      poly(m.concat([W, 395]), ['#86638388', '#5e5177ad', '#393e65dc'][j])
    }
    for (let i = 0; i < 140; i++) {
      let x = r(1080, W)
      let y = 371 - 9 * cos(x / 64) - 0.0004 * (x - 1080) ** 2
      rect(x, y, r(5, 17), 388 - y, '#252f55')
      if (rand() < 0.45) light(x + 1, y + 3, r(0.6, 1.5))
    }
    rect(
      0,
      382,
      W,
      218,
      grad(382, 600, [
        [0, '#b97280'],
        [0.065, '#845e84'],
        [0.27, '#395681'],
        [0.65, '#164068'],
        [1, '#091c37'],
      ]),
    )
    for (let i = 0; i < 2450; i++) {
      let y = r(383, 600),
        v = (y - 382) / 218,
        x = r(-30, W)
      rect(x, y, r(2, 23 + v * 57), r(0.35, 1.1 + v * 2.8), rand() > 0.46 ? '#081b3e40' : '#c7e0ff20')
    }
    for (let x of [20, 143, 251, 385, 467, 532, 1110, 1233, 1380])
      for (let i = 0; i < 65; i++) {
        let f = rand() ** 1.8,
          y = 386 + f * 141
        c.globalAlpha = (1 - f) * 0.6
        rect(x + r(-12, 12) * (1 + f), y, r(2, 20), r(0.3, 2.1), '#ffab68')
      }
    c.globalAlpha = 1
  })
  const land = layer(() => {
    function pine(x: number, y: number, h: number, s: string) {
      rect(x - 1.5, y - h, 3, h, s)
      for (let j = 0; j < 6; j++) {
        let w = h * (0.08 + 0.018 * j),
          k = y - h + h * 0.118 * j
        poly([x - w, k + h * 0.31, x, k, x + w, k + h * 0.31, x + 2, k + h * 0.26], s)
      }
    }
    function house(x: number, y: number, w: number, h: number) {
      rect(x, y - h, w, h, ['#3b3658', '#59415e', '#343656', '#654659'][Math.floor(r(0, 4))])
      let a = x + w * 0.6,
        b = y - h
      poly([x - 4, b, a, b - h * 0.46, x + w + 3, b], '#222443')
      seg(a, b - h * 0.46, x + w + 3, b, 2, '#e98866')
      rect(x + w * 0.75, b - h * 0.37, 3, 8, '#393451')
      rect(x + w * 0.83, b, w * 0.17, h, '#9d5b56')
      for (let i = 4; i < w * 0.8; i += 8)
        for (let j = 4; j < h - 2; j += 10) {
          if (rand() < 0.47) continue
          rect(x + i, b + j, 4, 6, '#ffc77c')
          glow(x + i + 2, b + j, 13, '#ff9d504d')
        }
    }
    poly(
      [0, 212, 80, 240, 180, 249, 237, 277, 336, 280, 436, 336, 500, 372, 569, 383, 520, 394, 0, 408],
      '#252948',
    )
    for (let i = 0; i < 125; i++) {
      let x = r(0, 408)
      pine(x, 216 + x * 0.29 + r(0, 25), r(23, 67), '#252948')
    }
    for (let row = 0; row < 4; row++)
      for (let x = -15; x < 285 + row * 57; ) {
        let w = r(21, 51),
          y = 239 + row * 45 + 0.18 * x + sin(x / 44) * 15
        house(x, Math.min(383, y), w, r(22, 49))
        x += w + r(0, 12)
      }
    for (let i = 0; i < 45; i++) {
      let x = r(0, 342)
      pine(x, 355 + 0.12 * x, r(36, 94), '#141f39')
    }
    poly([0, 370, 317, 373, 417, 382, 575, 384, 522, 389, 402, 389, 237, 407, 0, 421], '#101c35')
    for (let i = 0; i < 25; i++) {
      let x = r(40, 529)
      light(x, 382 - Math.pow((x - 519) / 138, 2), r(1, 2.5))
    }
    for (let x = 382; x < 554; x += 14) {
      rect(x, 388, 4, 13, '#101e36')
    }
    rect(372, 384, 198, 6, '#0d1a31')
    c.save()
    c.translate(296, 0)
    poly([-26, 294, -12, 148, 12, 148, 26, 294], '#e9a780')
    poly([-26, 294, -12, 148, 3, 148, 4, 294], '#815f76')
    poly([-26, 294, -12, 148, -5, 148, -7, 294], '#444467')
    for (let y of [166, 223, 278]) {
      let w = 12 + (y - 145) * 0.097
      poly([-w, y, w, y, w + 2.3, y + 21, -w - 2.3, y + 21], '#a74341')
      poly([-w, y, 3, y, 3, y + 21, -w - 2.3, y + 21], '#673556')
    }
    for (let y of [192, 249]) {
      rect(3, y, 6, 14, '#332849')
      rect(5, y + 1, 3, 9, '#ffd184')
    }
    rect(-18, 111, 36, 31, '#242744')
    rect(-14, 114, 28, 20, '#ffe59b')
    rect(-24, 141, 48, 7, '#171e3b')
    rect(-25, 131, 50, 2, '#292843')
    for (let x = -24; x <= 24; x += 8) rect(x, 131, 1.5, 12, '#1b213e')
    poly([-23, 112, 0, 94, 23, 112], '#242747')
    seg(0, 96, 0, 80, 2, '#161d39')
    light(0, 81, 2)
    for (let i = 0; i < 41; i++) {
      let x = r(-63, 86)
      pine(x, r(314, 355), r(33, 85), '#1a2643')
    }
    c.restore()
    for (let x of [512, 562]) {
      seg(x, 384, x, 358, 2, '#16273e')
      light(x, 358, 3.2)
    }
  })
  const dock = layer(() => {
    poly([1064, 600, 1376, 512, 1442, 504, 1442, 601], '#081528')
    for (let y = 525; y < 604; y += 11) seg(1060 + (600 - y) * 3.9, y, 1442, y + 8, 2, '#18233a')
    for (let [x, y] of [
      [1103, 584],
      [1260, 542],
      [1406, 510],
    ]) {
      rect(x - 10, y - 73, 20, 88, '#081121')
      rect(x - 10, y - 73, 4, 73, '#49374a')
      rect(x - 13, y - 75, 26, 6, '#13172a')
      for (let n = 0; n < 4; n++) rect(x - 12, y - 61 + 4 * n, 24, 2, '#61454b')
    }
    c.beginPath()
    c.moveTo(1103, 531)
    c.quadraticCurveTo(1180, 569, 1260, 488)
    c.quadraticCurveTo(1330, 529, 1406, 456)
    c.strokeStyle = '#111729'
    c.lineWidth = 6
    c.stroke()
    function lamp(x: number, y: number, h: number) {
      rect(x - 4, y - h, 8, h, '#101020')
      rect(x - 9, y - 28, 18, 32, '#0b1325')
      poly([x - 17, y - h, x + 17, y - h, x + 11, y - h + 37, x - 11, y - h + 37], '#af6948')
      poly([x - 13, y - h + 3, x + 13, y - h + 3, x + 8, y - h + 34, x - 8, y - h + 34], '#ffd58a')
      poly([x - 23, y - h + 2, x, y - h - 21, x + 23, y - h + 2], '#101529')
      rect(x - 2, y - h - 25, 4, 9, '#13172a')
      glow(x, y - h + 17, 97, '#ff963b65')
      glow(x, y - h + 17, 35, '#ffcb61c0')
      rect(x - 1, y - h + 2, 2, 33, '#ffe99f')
    }
    lamp(1349, 523, 228)
    for (let i = 0; i < 128; i++) {
      let x = r(-10, 320),
        y = 515 + x * 0.39 + r(-25, 32)
      circ(x, y, r(14, 36), '#09162c')
    }
    for (let i = 0; i < 135; i++) {
      let x = r(-8, 302),
        y = 477 + x * 0.42 + r(-30, 60)
      seg(x, y, x + r(-5, 18), y + 68, r(1, 3), '#0b172a')
      for (let j = 0; j < 5; j++) {
        let a = r(0, T)
        c.fillStyle = ['#152944', '#202846', '#183857', '#111938'][i % 4]
        c.beginPath()
        c.ellipse(x + sin(a) * 11, y + cos(a) * 10, 5, 17, -a, 0, T)
        c.fill()
      }
      if (rand() < 0.45) {
        for (let a = 0; a < T; a += 1.25)
          circ(x + 5 * sin(a), y + 5 * cos(a), r(2, 5), ['#53568d', '#706096', '#b87e90', '#385582'][i % 4])
        circ(x, y, 1.8, '#f6b47b')
      }
    }
  })
  function ferry(x: number, y: number, u: number) {
    c.save()
    c.translate(x, y)
    c.rotate(0.009 * sin(u * 1.8))
    for (let i = 0; i < 72; i++) {
      let a = r(0, 1)
      rect(72 + a * 232, 6 + sin(i) * a * 8 + r(-3, 5), r(4, 24), 1, '#ffdfb14a')
    }
    for (let i = 0; i < 115; i++) {
      let dy = r(5, 80),
        dx = r(-103, 101) + 12 * sin(dy * 0.58 + u * 2)
      c.globalAlpha = 0.65 * (1 - dy / 80)
      rect(dx, dy, r(2, 20), r(0.6, 3.7), i % 4 ? '#121d38' : '#ffbc6b')
    }
    c.globalAlpha = 1
    poly([-126, -26, -83, -20, 108, -20, 98, 0, 86, 5, -102, 5], '#0b1a33')
    poly([-126, -26, -83, -20, 108, -20, 106, -14, -92, -14, -121, -21], '#db7353')
    rect(-78, -49, 154, 29, '#e2aa83')
    rect(-80, -47, 162, 22, '#41334a')
    rect(-87, -52, 184, 6, '#14203b')
    rect(-70, -70, 72, 19, '#ffd991')
    rect(-74, -73, 85, 5, '#17213d')
    for (let i = 0; i < 5; i++) rect(-67 + i * 14, -67, 10, 11, '#613b46')
    rect(-58, -66, 13, 10, '#ffc376')
    for (let n = 0; n < 12; n++) {
      rect(-75 + n * 13, -43, 9, 13, '#ffcb79')
      glow(-70 + n * 13, -39, 17, '#ff990036')
    }
    for (let n = 0; n < 13; n++) circ(-85 + n * 14, -9, 2.6, n % 4 ? '#c98e58' : '#9a6965')
    rect(28, -82, 25, 30, '#28243a')
    rect(28, -76, 25, 9, '#a74246')
    rect(26, -85, 29, 5, '#171c35')
    seg(-29, -72, -29, -105, 3, '#151b36')
    seg(-26, -96, 69, -52, 1, '#151b36')
    poly([-28, -104, -6, -102 + sin(u * 6) * 3, -28, -94], '#e86c52')
    for (let x = -106; x < 110; x += 12) seg(x, -20, x, -31, 1.5, '#14273b')
    seg(-107, -31, 105, -31, 1, '#14273b')
    light(-29, -105, 2)
    light(-110, -29, 3.5)
    light(97, -33, 2.5)
    for (let i = 0; i < 45; i++) {
      let dx = r(-122, 117)
      rect(dx, r(2, 7) + sin(dx * 0.05 + u) * 2, r(5, 24), 1.2, '#ffdfae97')
    }
    c.restore()
  }
  function frame(t: number) {
    seed = 35477
    c.drawImage(sky, 0, 0)
    for (let i = 0; i < 65; i++) {
      let x = r(0, W),
        y = r(0, 231)
      c.globalAlpha = 0.45 + 0.45 * sin(t * 2 + i)
      circ(x, y, 1.25, '#fffad6')
      if (i % 6 === 0) {
        seg(x - 4, y, x + 4, y, 0.9, '#fff4dd')
        seg(x, y - 5, x, y + 5, 0.9, '#fff4dd')
      }
    }
    c.globalAlpha = 1
    for (let i = 0; i < 540; i++) {
      let k = rand() ** 2,
        y = 384 + 202 * k,
        x = 902 + sin(y * 0.6 + t * 1.7) * 10 + r(-1, 1) * (15 + 112 * k)
      c.globalAlpha = (1 - k) * (0.23 + 0.22 * sin(i + 2 * t))
      rect(x, y, r(4, 26), r(0.7, 2.3), '#fff0ac')
    }
    c.globalAlpha = 1
    for (let i = 0; i < 440; i++) {
      let x = r(-30, W),
        y = r(392, 600)
      c.globalAlpha = 0.18 + 0.14 * sin(t * 2 + x)
      rect(x + 7 * sin(y + t), y, r(2, 35), 1.2, '#a8c6da')
    }
    c.globalAlpha = 1
    c.drawImage(land, 0, 0)
    let beam = 56 + 135 * sin(-0.55 + t * 0.44),
      g = c.createLinearGradient(286, 0, 1310, 0)
    g.addColorStop(0, '#ffebabad')
    g.addColorStop(1, '#fff4cb00')
    poly([296, 119, 1340, beam - 72, 1340, beam + 72, 296, 135], g)
    glow(296, 124, 84, '#ffc15181')
    light(296, 124, 9)
    for (let i = 0; i < 7; i++) {
      let x = 541 + i * 39 + t * 12,
        y = 216 - 27 * sin(i * 0.7) + 9 * sin(i + t * 0.49),
        w = 7 + (i % 3) * 2
      let j = 4 + sin(t * 2.6 + i * 2) * 4
      c.strokeStyle = '#2c3358'
      c.lineWidth = 1.7
      c.beginPath()
      c.moveTo(x - w, y - j)
      c.quadraticCurveTo(x - w / 2, y - j, x, y)
      c.quadraticCurveTo(x + w / 2, y - j, x + w, y - j)
      c.stroke()
    }
    ferry(1043 - 38 * t, 438 + sin(t * 2) * 2, t)
    c.drawImage(dock, 0, 0)
    for (let i = 0; i < 31; i++) {
      let x = r(20, W),
        y = r(425, 600)
      c.globalAlpha = 0.45 + 0.4 * sin(t * 1.8 + i * 7)
      glow(x + sin(t * 0.6 + i) * 14, y + cos(t * 0.8 + i) * 9, 6, '#ffc66fae')
      circ(x + sin(t * 0.6 + i) * 14, y + cos(t * 0.8 + i) * 9, 1.7, '#ffd99f')
    }
    c.globalAlpha = 1
  }
  return frame
}
