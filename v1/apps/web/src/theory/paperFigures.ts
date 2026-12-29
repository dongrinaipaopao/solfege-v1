import { THEORY_LEVELS } from './levels'
import { readFigure } from './paperSource'
import type { TheoryQuestion } from './types'

const available = new Set(THEORY_LEVELS.flatMap(level => level.questions.map(q => q.image).filter(Boolean)))
const svgNS = 'http://www.w3.org/2000/svg'
const graphicAttributes = new Map([
  ['points', /^[\d.,eE+\s-]+$/], ['d', /^[MLHVCSQTAZmlhvcsqtaz\d.,eE+\s-]+$/],
  ['fill', /^(none|#[a-f\d]{6})$/i], ['fill-rule', /^(evenodd|nonzero)$/],
  ['stroke', /^#[a-f\d]{6}$/i], ['stroke-width', /^[\d.]+$/],
  ['stroke-linejoin', /^(bevel|round|miter)$/], ['transform', /^matrix\([\d.,eE+\s-]+\)$/],
])
const invalid = () => { throw new Error('谱例内容无法识别') }

export class MissingFigure extends Error {
  constructor(readonly image: string) { super('有谱例未能载入。') }
}

/** 本应用的 MuseScore 输出只用路径和折线。重建这两种图形，排除文件名、标题、注解和外部引用。 */
function figureData(text: string) {
  if (text.length > 100_000 || /<!DOCTYPE|<!ENTITY/i.test(text)) return invalid()
  const source = new window.DOMParser().parseFromString(text, 'image/svg+xml').documentElement
  const viewBox = source.getAttribute('viewBox')
  if (source.localName !== 'svg' || source.namespaceURI !== svgNS || !viewBox ||
      !/^-?[\d.]+(?:\s+-?[\d.]+){3}$/.test(viewBox)) return invalid()
  const svg = document.createElementNS(svgNS, 'svg')
  svg.setAttribute('viewBox', viewBox)
  for (const node of source.children) {
    const tag = node.localName
    if (tag === 'desc' || tag === 'title') continue
    if (node.namespaceURI !== svgNS || (tag !== 'polyline' && tag !== 'path') || node.childElementCount) return invalid()
    const shape = document.createElementNS(svgNS, tag)
    for (const { name, value } of node.attributes) {
      if (name === 'class') continue
      if (!graphicAttributes.get(name)?.test(value)) return invalid()
      shape.setAttribute(name, value)
    }
    if (!shape.hasAttribute(tag === 'path' ? 'd' : 'points')) return invalid()
    svg.append(shape)
  }
  if (!svg.querySelector('path') || !svg.querySelector('polyline')) return invalid()
  const markup = new window.XMLSerializer().serializeToString(svg)
  return 'data:image/svg+xml;base64,' + window.btoa(markup)
}

export async function prepareFigures(
  questions: Pick<TheoryQuestion, 'image'>[], signal: AbortSignal, read = readFigure,
) {
  const names = new Set(questions.flatMap(q => q.image ? [q.image] : []))
  const figures = new Map<string, string>()
  await Promise.all(Array.from(names, async name => {
    if (!available.has(name)) throw new MissingFigure(name)
    try { figures.set(name, figureData(await read(name, signal))) }
    catch { throw new MissingFigure(name) }
  }))
  return figures
}
