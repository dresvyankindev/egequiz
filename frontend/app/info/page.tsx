import type { Metadata } from 'next'
import Markdown from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import remarkMath from 'remark-math'
import InfoClient from './info-client'

export const metadata: Metadata = {
  title: 'ЕГЭ Викторина — О проекте',
  description:
    'Информация о многопользовательской игре-викторине для подготовки к ЕГЭ: концепция, сценарий игры, система начисления очков и архитектура.',
}

const info = `
  # Something
  ## h2title
  ### h3Title
  #### H4title
  \`\`\`
    Fucking motherfuckers
  \`\`\`
`

export default function InfoPage() {
  const pointsFormula = (
    <Markdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
      {`$$\\text{P} = 100\\times\\left(1 -\\dfrac{\\text{t}}{\\text{T}} \\right)$$`}
    </Markdown>
  )

  return <InfoClient info={info} />
}
