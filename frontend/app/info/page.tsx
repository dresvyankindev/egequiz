import type { Metadata } from 'next'
import Markdown from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import remarkMath from 'remark-math'
import InfoClient from './info-client'

export const metadata: Metadata = {
  title: 'ЕГЭ Викторина - О проекте',
  description:
    'Информация о многопользовательской игре-викторине для подготовки к ЕГЭ: концепция, сценарий игры, система начисления очков и архитектура.',
}

const info = `
# ЕГЭ-Викторина

Многопользовательская браузерная викторина для совместной подготовки к ЕГЭ. Игроки собираются в комнате по коду или ссылке, выбирают нужные предметы и номера КИМ, решают задания первой части на время в реальном времени и сразу видят разбор решений.

Проект делается в рамках школьного индивидуального проекта и сейчас находится в стадии открытого бета-теста. \\
\\
**GITHUB РЕПОЗИТОРИЙ** => https://github.com/dresvyankindev/egequiz

## Стек

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, HeroUI, Framer Motion, Socket.IO Client, KaTeX.
- **Backend:** NestJS 12, TypeScript, Socket.IO, Prisma 8 (\`@prisma/orm-postgres\`), PostgreSQL 18, Redis 8, Argon2, Cloudinary.
- **Инфраструктура:** Docker Compose, Caddy(автоматический HTTPS и проксирование WebSocket).
`

export default function InfoPage() {
  const pointsFormula = (
    <Markdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
      {`$$\\text{ P } = 100\\times\\left(1 -\\dfrac{ \\text{ t }}{ \\text{ T }} \\right)$$`}
    </Markdown>
  )

  return <InfoClient info={info} />
}
