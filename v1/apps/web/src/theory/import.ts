import type { TheoryLevel, TheoryQuestion } from './types'
import { hasScore } from './scoreCatalog'

export interface ImportError {
  row: number
  message: string
}

export interface ImportPreview {
  levels: TheoryLevel[]
  questionCount: number
  errors: ImportError[]
}

export const CSV_COLUMNS = [
  'level_id',
  'level_title',
  'chapter',
  'knowledge_point',
  'concept',
  'question_id',
  'prompt',
  'option_a',
  'option_b',
  'option_c',
  'option_d',
  'answer',
  'explanation',
  'image',
] as const

export const CSV_TEMPLATE = `${CSV_COLUMNS.join(',')}
demo-01,导入示例·音程,音程,C-99 导入测试,两个音之间的距离叫音程。,q1,C 到 E 是什么音程？,大三度,小三度,纯四度,大二度,A,字母跨 3 度、含 2 个全音。,
demo-01,导入示例·音程,音程,C-99 导入测试,两个音之间的距离叫音程。,q2,E 到 C（上行）是什么音程？,大六度,小六度,纯五度,增五度,B,6 度且含 4 个全音。,,
`

/** 轻量 CSV 解析：支持引号、逗号、换行和 "" 转义。 */
function readCsv(text: string) {
  const input = text.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  const lines: number[] = []
  let line = 1
  let start = 1
  let row: string[] = []
  let field = ''
  let inQuotes = false

  function endRow() {
    row.push(field)
    if (row.some(value => value.trim() !== '')) {
      rows.push(row)
      lines.push(start)
    }
    row = []
    field = ''
  }

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i]
    if (inQuotes) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        if (char === '\n' || (char === '\r' && input[i + 1] !== '\n')) line++
        field += char
      }
      continue
    }
    if (char === '"' && !field) {
      inQuotes = true
    } else if (char === ',') {
      row.push(field)
      field = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && input[i + 1] === '\n') i++
      endRow()
      start = ++line
    } else {
      field += char
    }
  }
  endRow()
  return { rows, lines, unclosed: inQuotes ? start : null }
}

export function parseCsv(text: string): string[][] {
  return readCsv(text).rows
}

function parseAnswer(raw: string): number | null {
  const value = raw.trim().toUpperCase()
  if (/^[A-D]$/.test(value)) return value.charCodeAt(0) - 65
  if (/^[1-4]$/.test(value)) return Number(value) - 1
  return null
}

/**
 * 把 CSV 变成可玩的关卡。
 *
 * 只认单选：每题至少两个非空选项，答案必须指向一个存在的选项。
 * 校验失败时返回错误行，调用方不要落库。
 */
export function previewImport(csv: string): ImportPreview {
  const errors: ImportError[] = []
  const { rows, lines, unclosed } = readCsv(csv)
  if (unclosed) {
    return { levels: [], questionCount: 0, errors: [{ row: unclosed, message: '双引号未闭合，请补齐后重新校验' }] }
  }
  if (rows.length === 0) {
    return { levels: [], questionCount: 0, errors: [{ row: 0, message: '文件是空的' }] }
  }

  const header = rows[0].map(value => value.trim().toLowerCase())
  const index = new Map<string, number>()
  header.forEach((name, position) => {
    if (name && index.has(name)) errors.push({ row: lines[0], message: '表头重复：' + name })
    index.set(name, position)
  })

  const required = ['level_id', 'level_title', 'prompt', 'option_a', 'option_b', 'answer']
  for (const column of required) {
    if (!index.has(column)) errors.push({ row: lines[0], message: `缺少列：${column}` })
  }
  if (errors.length > 0) return { levels: [], questionCount: 0, errors }

  if (rows.length === 1) {
    return { levels: [], questionCount: 0, errors: [{ row: 0, message: '只有表头，请添加题目' }] }
  }
  if (rows.length - 1 > 2000) {
    return { levels: [], questionCount: 0, errors: [{ row: 0, message: '一次最多导入 2000 行' }] }
  }

  const byLevel = new Map<string, { level: TheoryLevel; questionIds: Set<string> }>()

  for (let rowIndex = 1; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex]
    if (row.length > header.length && row.slice(header.length).some(s => s.trim())) {
      errors.push({ row: lines[rowIndex], message: '内容超出表头列数，含英文逗号的字段请用双引号包住' })
    }
    const value = (column: string): string => {
      const position = index.get(column)
      return position === undefined ? '' : (row[position] ?? '').trim()
    }
    const levelId = value('level_id')
    const levelTitle = value('level_title')
    const prompt = value('prompt')
    if (!levelId) errors.push({ row: lines[rowIndex], message: 'level_id 不能为空' })
    if (!levelTitle) errors.push({ row: lines[rowIndex], message: 'level_title 不能为空' })
    if (!prompt) errors.push({ row: lines[rowIndex], message: 'prompt 不能为空' })

    const slots = ['option_a', 'option_b', 'option_c', 'option_d'].map(value)
    const options = slots.filter(Boolean)
    if (options.length < 2) {
      errors.push({ row: lines[rowIndex], message: '至少要有两个非空选项' })
    }

    const answer = parseAnswer(value('answer'))
    if (answer === null) {
      errors.push({ row: lines[rowIndex], message: 'answer 必须是 A–D 或 1–4' })
    } else if (!slots[answer]) {
      errors.push({ row: lines[rowIndex], message: 'answer 指向的选项为空' })
    }

    const levelKey = `custom-${levelId}`
    let entry = byLevel.get(levelKey)
    if (!entry) {
      entry = {
        level: {
          id: levelKey,
          chapter: value('chapter') || '导入题库',
          index: byLevel.size + 1,
          title: levelTitle || levelId,
          knowledgePoint: value('knowledge_point') || '导入题库',
          concept: {
            definition: value('concept') || '本关来自导入题库，按题目作答即可。',
            points: [],
            example: '',
            pitfalls: [],
          },
          questions: [],
        },
        questionIds: new Set(),
      }
      byLevel.set(levelKey, entry)
    }

    const questionId = value('question_id') || `q${rowIndex}`
    if (entry.questionIds.has(questionId)) {
      errors.push({ row: lines[rowIndex], message: `同一关里 question_id 重复：${questionId}` })
      continue
    }
    entry.questionIds.add(questionId)

    const question: TheoryQuestion = {
      id: questionId,
      prompt,
      options,
      // 答案指向 CSV 原始列，移除空选项后再换算下标。
      answer: slots.slice(0, answer ?? 0).filter(Boolean).length,
      explanation: value('explanation'),
    }
    const image = value('image')
    if (image && !hasScore(image)) {
      errors.push({ row: lines[rowIndex], message: 'image 请填写内置谱例的文件名，或留空。' })
    } else if (image) question.image = image
    entry.level.questions.push(question)
  }

  const levels = [...byLevel.values()].map(entry => entry.level).filter(level => level.questions.length > 0)
  return {
    levels,
    questionCount: levels.reduce((sum, level) => sum + level.questions.length, 0),
    errors,
  }
}
