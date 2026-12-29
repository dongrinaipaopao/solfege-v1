import { render } from './score'

self.onmessage = (event: MessageEvent<number[]>) => {
  const pair = render(event.data)
  self.postMessage(pair, { transfer: pair.map((channel) => channel.buffer) })
}
