'use client'

import { Button, Link } from '@heroui/react'
import { useSearchParams } from 'next/navigation'
import { useTransitionRouter } from 'next-transition-router'
import { useState, type FormEvent } from 'react'
import { BiArrowBack } from 'react-icons/bi'
import { FaLock, FaUser, FaYandex } from 'react-icons/fa'
import { GrGoogle } from 'react-icons/gr'
import { LuLogIn } from 'react-icons/lu'
import { AuthField, FormError } from '../form-fields'
import { authErrorMessage, submitAuth } from '../request'
import { validatePassword, validateUsername } from '../validation'

type FieldName = 'username' | 'password'

const LoginForm = () => {
  const router = useTransitionRouter()
  const searchParams = useSearchParams()
  const rawNext = searchParams.get('next')
  const safeNext =
    rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//')
      ? rawNext
      : null
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({})
  const [submitted, setSubmitted] = useState(false)
  const [pending, setPending] = useState(false)
  const [requestError, setRequestError] = useState<string>()

  const errors = {
    username: validateUsername(username),
    password: validatePassword(password),
  }

  function markTouched(field: FieldName) {
    setTouched((current) => ({ ...current, [field]: true }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setSubmitted(true)
    setRequestError(undefined)
    if (Object.values(errors).some(Boolean)) return

    setPending(true)
    try {
      const response = await submitAuth({ endpoint: 'login', username, password })
      if (!response.ok) {
        setRequestError(await authErrorMessage(response))
        return
      }
      router.replace(safeNext ?? '/me')
    } catch {
      setRequestError('Не удалось связаться с сервером. Попробуйте ещё раз.')
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="max-w-md w-full rounded-3xl bg-bg-ascend/90 backdrop-blur-md border border-border p-6 sm:p-8 shadow-sm flex flex-col gap-4">
      <h3 className="text-center text-2xl font-semibold">Вход</h3>
      <div className="mt-2">
        <AuthField
          id="username"
          label="Логин на сайте"
          placeholder="Логин"
          icon={<FaUser />}
          value={username}
          onChange={(event) => {
            setUsername(event.target.value)
            setRequestError(undefined)
          }}
          onBlur={() => markTouched('username')}
          error={submitted || touched.username ? errors.username : undefined}
          autoComplete="username"
          disabled={pending}
        />
      </div>
      <div>
        <AuthField
          id="password"
          label="Пароль"
          placeholder="Пароль"
          icon={<FaLock />}
          value={password}
          onChange={(event) => {
            setPassword(event.target.value)
            setRequestError(undefined)
          }}
          onBlur={() => markTouched('password')}
          error={submitted || touched.password ? errors.password : undefined}
          autoComplete="current-password"
          type="password"
          disabled={pending}
        />
      </div>
      <FormError message={requestError} />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2">
        <Button type="submit" isDisabled={pending} className="col-span-full w-full h-max py-2.5 text-base rounded-xl bg-accent text-accent-foreground hover:bg-accent-hover">
          <LuLogIn /> {pending ? 'Входим…' : 'Войти'}
        </Button>
        <Button
          type="button"
          onPress={() => router.push(`${process.env.NEXT_PUBLIC_API_URL ?? ''}/auth/google`)}
          className="w-full h-max py-2.5 text-base text-white bg-[#4285F4] hover:bg-[#3367d6] rounded-xl text-shadow-sm"
        >
          <GrGoogle className="drop-shadow-sm" /> Google
        </Button>
        <Button
          type="button"
          onPress={() => router.push(`${process.env.NEXT_PUBLIC_API_URL ?? ''}/auth/yandex`)}
          className="w-full h-max py-2.5 text-base text-white bg-[#FC3F1D] hover:bg-[#e53515] text-shadow-sm rounded-xl"
        >
          <FaYandex className="drop-shadow-sm" /> Яндекс
        </Button>
      </div>
      <div className="flex flex-wrap justify-between gap-2 text-sm pt-1">
        <Link onPress={() => router.push('/auth/register')}>Создать аккаунт</Link>
        <Link onPress={() => router.push('/')}><BiArrowBack /> На главную</Link>
      </div>
    </form>
  )
}

export default LoginForm
