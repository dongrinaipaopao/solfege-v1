// All moving notes and the pulse use the same fractional beat as the judge.
window.createBeatLane = function (canvas, pad) {
  const ctx = canvas.getContext('2d')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const left = pad.querySelector('.malletL')
  const right = pad.querySelector('.malletR')
  const shell = pad.querySelector('.shell')
  const wave = pad.querySelector('.drum-wave')
  let alternate = false
  let width = 0, height = 0, scale = 1
  let impact = null
  const aqua = '#54ddff', gold = '#ffc968'

  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    scale = Math.min(devicePixelRatio || 1, 2)
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
  }

  function reset() {
    impact = null
    pad.getAnimations({ subtree: true }).forEach(anim => anim.cancel())
  }

  function strike(kind) {
    impact = { at: performance.now(), kind }
    if (reduced.matches || kind === 'miss') return
    alternate = !alternate
    const stick = alternate ? left : right
    const dir = alternate ? 1 : -1
    for (const part of [stick, shell, wave]) part.getAnimations().forEach(anim => anim.cancel())
    const options = { duration: 210, easing: 'cubic-bezier(.2,.6,.35,1)' }
    stick.animate([
      { transform: 'rotate(' + dir * 2 + 'deg)' },
      { transform: 'rotate(' + dir * 4 + 'deg)', offset: 0.13 },
      { transform: 'rotate(' + dir * -25 + 'deg)', offset: 0.62 },
      { transform: 'rotate(' + dir * -17 + 'deg)' }
    ], options)
    shell.animate([{transform:'translateY(4px)'},{transform:'translateY(-1px)'},{transform:'none'}], options)
    wave.animate([{ opacity:1, transform:'scale(.35)' }, { opacity:0, transform:'scale(1.55)' }], options)
  }

  function circle(x,y,r,color,stroke = 0) {
    ctx.beginPath()
    ctx.arc(x,y,r,0,Math.PI*2)
    if (stroke) {
      ctx.lineWidth = stroke
      ctx.strokeStyle = color
      ctx.stroke()
    } else {
      ctx.fillStyle = color
      ctx.fill()
    }
  }

  function line(x,y,u,v,color,size = 1) {
    ctx.beginPath()
    ctx.moveTo(x,y)
    ctx.lineTo(u,v)
    ctx.strokeStyle = color
    ctx.lineWidth = size
    ctx.stroke()
  }

  // Keep the score's duration below the hit targets. A release and the next
  // attack can share exactly the same x coordinate without obscuring each other.
  function drawLengths(spans, beat, x, y, spacing, r, steady, holding) {
    const rail = y + Math.min(32,y-21)
    ctx.font = 'bold 12px system-ui'
    ctx.textAlign = 'center'
    for (const span of spans) {
      const start = x + (span.beat-beat)*spacing
      const end = start + span.duration*spacing
      if (end < 0 || start > width) continue
      const split = start + spacing
      const active = holding?.index === span.index
      const dotted = span.duration === 1.5
      const color = active ? '#ffeb9c' : gold
      const tip = dotted ? '#ff9862' : color
      const used = '#725d43'
      const size = active ? 8 : 6
      const left = Math.max(start,Math.min(x,end))
      if (left > start) line(start,rail,left,rail,used,size)
      if (left < split) line(left,rail,split,rail,color,size)
      if (left < end) line(Math.max(left,split),rail,end,rail,tip,size)
      // Tick marks delimit the first beat and the added half or full beat.
      line(start,y+r+3,start,rail,start<x ? used : color,2)
      line(split,rail-5,split,rail+5,'#111e33',2)
      line(end,rail-6,end,rail+5,end<x ? used : tip,3)
      if (start<=x && end>x) {
        circle(x,rail,5,'#fff5c4')
        circle(x,rail,2,'#b65300')
      }
      const label = span.duration + ' 拍'
      const from = Math.max(0,start)
      const to = Math.min(width,end)
      if (to-from >= 40) {
        ctx.fillStyle = end < x ? '#c0aa8b' : color
        ctx.fillText(label,(from+to)/2,rail+17)
      }
      if (!steady && active) {
        // The lower cap stays visible even when the next note covers the tail.
        line(end,y+r+2,end,rail-5,'#fff5c4',2)
      }
    }
  }

  function draw(chart, beat, notes, running, holding, spans) {
    if (!width || !height) return
    ctx.clearRect(0, 0, width, height)
    const small = width < 480
    const steady = notes[0].pulse
    const dense = !steady && small && chart.id === 'mel-rain'
    const r = dense ? 6 : small ? 10 : 14
    const x = small ? 46 : Math.round(width * .155)
    const y = Math.round(height / 2)
    const spacing = (width - x) / (small ? 3.6 : 5.5)
    const pulse = reduced.matches || !running || beat < -chart.meter[0] || beat >= notes.at(-1).beat + notes.at(-1).duration ? 0 : Math.max(0, 1 - (beat - Math.floor(beat)) * 3)
    const elapsed = impact ? (performance.now() - impact.at) / 360 : 1
    const power = Math.max(0,1 - elapsed)
    const tint = holding || impact?.kind === 'perfect' ? gold :
      impact?.kind === 'miss' ? '#ff867f' : aqua
    const targetColor = power || holding ? tint : '#8aeaff'
    const gap = Math.min(y-12, 37)
    ctx.fillStyle = '#3982fa0d'
    ctx.fillRect(0,y-gap,width,2*gap)
    for (let j = -1; j <= 1; j++) {
      line(0,y+j*gap,width,y+j*gap,j ? '#2a4161' : '#456895')
    }
    for (let b = Math.floor(beat)-2; b < beat+7; b++) {
      const bx = x + (b-beat) * spacing
      const strong = b % chart.meter[0] === 0
      line(bx,y-gap,bx,y+gap,strong ? '#6584b2aa' : '#385070aa',strong ? 2 : 1)
      for (let t = 1; t < 4; t++) {
        const xx = bx + t * spacing/4
        line(xx,y-3,xx,y+3,'#486081')
      }
    }
    const glow = ctx.createRadialGradient(x,y,0,x,y,gap*1.65)
    glow.addColorStop(0,targetColor+'70')
    glow.addColorStop(1,targetColor+'00')
    ctx.fillStyle = glow
    ctx.fillRect(0,0,x+gap*2,height)
    line(x,2,x,height-2,targetColor,2)
    for (const side of [-1,1]) {
      const top = side < 0 ? 1 : height-1
      ctx.beginPath()
      ctx.moveTo(x-7,top)
      ctx.lineTo(x+7,top)
      ctx.lineTo(x,top-side*8)
      ctx.fillStyle = targetColor
      ctx.fill()
    }
    circle(x,y,r+6,'#102b4c')
    circle(x,y,r+6,targetColor,2.5)
    circle(x,y,r+11+pulse*4,targetColor+'66',1.5)
    circle(x,y,3,targetColor)
    ctx.lineCap = 'round'
    drawLengths(spans,beat,x,y,spacing,r,steady,holding)
    for (const n of notes) {
      if (n.judged && n !== holding) continue
      const nx = x + (n.beat-beat)*spacing
      const end = nx + n.duration * spacing
      const start = n === holding ? x : nx
      if (start > width+r || start < -r) continue
      const long = n.hold
      const color = long ? gold : aqua
      if (long) {
        line(start,y,end,y,'#744c23',r*1.6)
        const split = Math.max(start,nx+spacing)
        line(start,y,split,y,gold,r*1.1)
        line(split,y,end,y,n.duration === 1.5 ? '#ff9862' : gold,r*1.1)
        line(start,y-2,end,y-2,'#fff0bb',2)
        line(end,y-r,end,y+r,'#fff0bb',3)
      }
      circle(start,y,r+4,color+'27')
      circle(start,y,r,color)
      circle(start,y,r-3,long ? '#fc982c' : '#1373e9')
      circle(start,y,r*.36,'#f9ffff')
      if (steady) {
        const number = n.beat % chart.meter[0] + 1
        ctx.fillStyle = number === 1 ? gold : '#d6f5ff'
        ctx.textAlign = 'center'
        ctx.font = 'bold 13px system-ui'
        ctx.fillText(String(number),start,y-r-7)
      } else if (long || (chart.pitches && !dense)) {
        ctx.fillStyle = color
        ctx.font = '600 11px system-ui'
        ctx.textAlign = 'center'
        ctx.fillText(long ? '按住' : window.SolfegeRhythm.pitchName(chart.pitches[n.index]),start,y-r-8)
      }
    }
    if (power && !reduced.matches) {
      const burst = impact.kind === 'perfect' || impact.kind === 'demo'
      ctx.globalAlpha = power
      circle(x,y,r+elapsed*(burst ? 48 : 28),tint,4*power+.5)
      if (burst || impact.kind === 'good') {
        for (let i=0; i<12; i++) {
          const a = i * Math.PI / 6 + .25
          const distance = r + 7 + (i%2 ? 38 : 64)*(1-power*power)
          const dx = Math.cos(a), dy = Math.sin(a)
          line(x+dx*distance,y+dy*distance,x+dx*(distance+10*power),y+dy*(distance+10*power),i%3 ? tint : 'white',2.8)
        }
      }
      ctx.globalAlpha = 1
    }
    ctx.lineCap = 'butt'
  }

  return { draw, resize, strike, reset }
}
