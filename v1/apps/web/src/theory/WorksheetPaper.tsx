import type { TheoryQuestion } from './types'

const number = (index: number) => String(index + 1).padStart(2, '0')
const letter = (index: number) => 'ABCD'[index]

/** 此组件会直接成为独立文件的正文。只接收题目和经过校验的本机谱例。 */
export function WorksheetPaper({ questions, figures, solutions }: {
  questions: TheoryQuestion[]
  figures: ReadonlyMap<string, string>
  solutions: boolean
}) {
  return (
    <article className="work-paper">
      <header className="paper-head">
        <div><span className="paper-brand">海边琴房</span><h2>乐理练习单</h2></div>
        <p>单选题 · 共 {questions.length} 题</p>
      </header>
      <ol className="paper-questions" role="list">
        {questions.map((question, i) => (
          <li key={i}>
            <div className="paper-line">
              <span className="paper-number">{number(i)}</span>
              <h3>{question.prompt}</h3>
              <span className="paper-gap" aria-hidden="true">（　　 ）</span>
            </div>
            {question.image && <img src={figures.get(question.image)} alt={`第 ${i + 1} 题谱例`} />}
            <ol className="paper-picks" role="list">
              {question.options.map((option, j) => <li key={j}><b>{letter(j)}.</b><span>{option}</span></li>)}
            </ol>
          </li>
        ))}
      </ol>
      {solutions && (
        <section className="paper-key">
          <h2>答案与解析</h2>
          <ol role="list">
            {questions.map((question, i) => (
              <li key={i}>
                <div className="paper-line">
                  <span className="paper-number">{number(i)}</span>
                  <h3>{letter(question.answer)}. {question.options[question.answer]}</h3>
                </div>
                {question.explanation && <p>{question.explanation}</p>}
              </li>
            ))}
          </ol>
        </section>
      )}
    </article>
  )
}
