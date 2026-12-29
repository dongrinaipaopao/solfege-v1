import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

// 只解析项目生产构建生成的三种标签，不依赖属性排列或分包名称。
function attributes(tag) {
  return Object.fromEntries(
    [...tag.matchAll(/([:\w-]+)\s*=\s*["']([^"']*)["']/g)].map(match => [match[1].toLowerCase(), match[2]]),
  )
}

/** ADR-014、028。包括预加载依赖，避免仅主文件变小却增加首页负担。 */
export function checkEntry(dist) {
  const html = readFileSync(join(dist, 'index.html'), 'utf8')
  const tags = [...html.matchAll(/<(meta|script|link)\b[^>]*>/gi)]
    .map(match => ({ name: match[1].toLowerCase(), a: attributes(match[0]) }))
  const content = tags.find(tag => tag.name === 'meta' && tag.a.name === 'offline-chunks')?.a.content
  if (!content) throw new Error('缺少 offline-chunks 清单')
  const list = content.trim().split(/\s+/)
  const manifest = new Set(list)
  if (manifest.size !== list.length) throw new Error('offline-chunks 清单有重复路径')
  const actual = new Set(readdirSync(join(dist, 'assets'), { withFileTypes: true })
    .filter(item => item.isFile() && /\.(js|css)$/.test(item.name))
    .map(item => '/assets/' + item.name))
  for (const file of actual) if (!manifest.has(file)) throw new Error('离线清单缺少 ' + file)
  for (const file of manifest) if (!actual.has(file)) throw new Error('离线清单含无效路径 ' + file)

  const scripts = tags.filter(t => t.name === 'script' && t.a.type === 'module' && t.a.src).map(t => t.a.src)
  if (!scripts.length) throw new Error('未找到入口脚本')
  const preloads = tags.filter(t => t.name === 'link' && t.a.rel === 'modulepreload').map(t => t.a.href)
  let total = 0
  for (const file of new Set([...scripts, ...preloads])) {
    if (!manifest.has(file) || !file.endsWith('.js')) throw new Error('无效入口脚本 ' + file)
    total += gzipSync(readFileSync(join(dist, file))).length
  }
  if (total > 140000) throw new Error('首页 JS gzip 合计 ' + total + ' 字节，超过 140000 字节')
  console.log('✓ 首页 JS gzip ' + (total / 1000).toFixed(2) + ' kB，离线分包共 ' + manifest.size + ' 项')
  return total
}
