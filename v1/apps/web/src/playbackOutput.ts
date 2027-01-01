/** 仅管理播放设备。由按钮或琴键事件创建，音频内容与听完判定留给各页面。 */
export class PlaybackOutput {
  readonly ctx = new AudioContext()
  private opening?: Promise<void>
  private watching = false
  private disposed = false
  private cancel?: () => void

  constructor(private readonly onInterrupt: () => void) {
    this.ctx.addEventListener('statechange', this.check)
  }

  // 个别浏览器的 statechange 晚于下一个动画帧，出声和记为听完前也要检查。
  readonly check = () => {
    if (this.watching && this.ctx.state !== 'running') {
      this.watching = false
      this.onInterrupt()
    }
    return this.watching
  }

  private async change(target: 'running' | 'suspended') {
    this.watching = false
    if (this.disposed || this.ctx.state === 'closed' || document.hidden) throw Error('播放已取消')
    if (this.ctx.state !== target || (target === 'running' && this.ctx.currentTime === 0)) {
      let timer: number | undefined
      let frame = 0
      try {
        // 在当前用户手势里同步发起，避免移动浏览器拦截。
        const changed = this.ctx.state === target ? Promise.resolve()
          : target === 'running' ? this.ctx.resume() : this.ctx.suspend()
        const cancelled = new Promise<never>((_, reject) => {
          this.cancel = () => reject(Error('设备未就绪'))
          timer = window.setTimeout(this.cancel, 4500)
        })
        await Promise.race([changed, cancelled])
        if (target === 'running' && this.ctx.currentTime === 0 && !this.disposed) {
          // WebKit 首次启动有时先报告 running，实际音频时钟尚未走动。
          // 等第一帧，避免在设备真正启动前排音或把无声片段记作听完。
          const firstFrame = new Promise<void>(resolve => {
            const checkClock = () => {
              if (this.ctx.currentTime > 0 || this.ctx.state !== 'running') resolve()
              else frame = requestAnimationFrame(checkClock)
            }
            checkClock()
          })
          await Promise.race([firstFrame, cancelled])
        }
      } finally {
        window.clearTimeout(timer)
        cancelAnimationFrame(frame)
        this.cancel = undefined
      }
    }
    if (this.disposed || this.ctx.state !== target || document.hidden) throw Error('设备未就绪')
    this.watching = target === 'running'
  }

  start() {
    // 多指同时按下也只发出一次唤醒请求。
    return this.opening ??= this.change('running').finally(() => { this.opening = undefined })
  }

  pause() {
    return this.change('suspended')
  }

  /** 声音已停。连点下一段可复用正常的设备，未就绪的旧请求必须释放。 */
  idle() {
    this.watching = false
    if (this.opening || this.ctx.state !== 'running') this.close()
    return !this.disposed
  }

  close() {
    if (this.disposed) return
    this.disposed = true
    this.watching = false
    this.ctx.removeEventListener('statechange', this.check)
    this.cancel?.()
    if (this.ctx.state !== 'closed') void this.ctx.close().catch(() => {})
  }
}
