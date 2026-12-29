// The score follows the melody. Only the selected exercise defines the targets.
window.rhythmTiming = (() => {
  const precise = 35
  const limit = 70
  const penalty = 50

  function plan(chart, mode) {
    const end = chart.notes.at(-1) + chart.durations.at(-1)
    const pulse = mode === 'pulse'
    const beats = pulse ? Array.from({length:end}, (_,i) => i) : chart.notes
    // Score durations remain visible even when the user only taps the pulse.
    const written = chart.notes.map((beat,index) => ({
      index, beat, duration:chart.durations[index], hold:chart.durations[index] > 1
    }))
    const spans = written.filter(note => note.hold)
    const notes = pulse
      ? beats.map((beat,index) => ({index, beat, pulse, duration:1, hold:false, judged:false}))
      : written.map(note => ({...note, pulse, judged:false}))
    return { notes, spans, end, interval:60/chart.bpm }
  }

  // Map DOM event timestamps to the sample actually heard at that instant.
  // currentTime alone points ahead to the audio render buffer.
  function audioTime(ctx, stamp) {
    const now = performance.now()
    const at = stamp > 0 && stamp <= now ? stamp : now
    const output = ctx.getOutputTimestamp?.()
    if (output?.contextTime > 0 && output.performanceTime > 0 &&
        Math.abs(now-output.performanceTime) < 250) {
      return output.contextTime + (at-output.performanceTime)/1000
    }
    return ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) - (now-at)/1000
  }

  function offset(state, beat, target) {
    // Round sub-microsecond floating point noise at inclusive boundaries only.
    return Math.round((beat-target)*state.interval*1e6)/1000
  }

  function judge(delta) {
    const error = Math.abs(delta)
    return error <= precise ? 'perfect' : error <= limit ? 'good' : 'miss'
  }

  function points({perfect,good,extra}) {
    return Math.max(0,perfect*100 + good*50 - extra*penalty)
  }

  function result(counts) {
    const total = counts.perfect + counts.good + counts.miss
    const score = points(counts)
    const maxScore = total * 100
    const ratio = maxScore ? score/maxScore : 0
    const grade = ratio >= .95 ? 'S' : ratio >= .85 ? 'A' : ratio >= .7 ? 'B' : ratio >= .5 ? 'C' : 'D'
    return { ...counts, total, score, maxScore, accuracy:Math.round(ratio*1000)/10, grade }
  }

  return { plan, audioTime, offset, judge, limit, penalty, points, result }
})()
