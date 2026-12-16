import { apiUrl } from "../lib/constants"

type AuthRequest =
  | {
      endpoint: 'register'
      username: string
      firstName: string
      lastName: string
      password: string
      grade?: 9 | 10 | 11
    }
  | { endpoint: 'login'; username: string; password: string }

export async function submitAuth({ endpoint, ...fields }: AuthRequest) {
  return fetch(`${apiUrl.replace(/\/$/, '')}/auth/${endpoint}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(fields),
  })
}

export async function authErrorMessage(response: Response) {
  if (response.status === 429) return 'Слишком много попыток. Попробуйте позже.'
  if (response.status >= 500) return 'Сервис временно недоступен. Попробуйте позже.'

  const body = await response.json().catch(() => null)
  if (typeof body?.message === 'string') return body.message
  if (Array.isArray(body?.message)) {
    const messages = body.message.filter((message: unknown) => typeof message === 'string')
    if (messages.length) return messages.join(' ')
  }
  return 'Не удалось отправить форму. Попробуйте ещё раз.'
}
