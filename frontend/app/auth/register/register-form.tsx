'use client'

import { Button, Label, Link, ListBox, Select } from '@heroui/react'
import { useTransitionRouter } from 'next-transition-router'
import { useState, type FormEvent } from 'react'
import { BiArrowBack, BiPlus } from 'react-icons/bi'
import { FaGraduationCap, FaLock, FaUser, FaYandex } from 'react-icons/fa'
import { GrGoogle } from 'react-icons/gr'
import { AuthField, FormError } from '../form-fields'
import { authErrorMessage, submitAuth } from '../request'
import {
  validateFirstName,
  validateLastName,
  validatePassword,
  validateUsername,
} from '../validation'

type FieldName = 'username' | 'firstName' | 'lastName' | 'password'
type GradeValue = '9' | '10' | '11'

const GRADE_OPTIONS: Array<{ id: GradeValue; label: string }> = [
  { id: '9', label: '9 класс' },
  { id: '10', label: '10 класс' },
  { id: '11', label: '11 класс' },
]

const RegisterForm = () => {
  const router = useTransitionRouter()
  const [username, setUsername] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [grade, setGrade] = useState<GradeValue | null>(null)
  const [password, setPassword] = useState('')
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({})
  const [submitted, setSubmitted] = useState(false)
  const [pending, setPending] = useState(false)
  const [requestError, setRequestError] = useState<string>()
  const [usernameTaken, setUsernameTaken] = useState(false)

  const errors = {
    username:
      validateUsername(username) ??
      (usernameTaken ? 'Имя пользователя занято.' : undefined),
    firstName: validateFirstName(firstName),
    lastName: validateLastName(lastName),
    password: validatePassword(password, true),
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
      const response = await submitAuth({
        endpoint: 'register',
        username,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        password,
        ...(grade ? { grade: Number(grade) as 9 | 10 | 11 } : {}),
      })
      if (response.status === 409) {
        setUsernameTaken(true)
        return
      }
      if (!response.ok) {
        setRequestError(await authErrorMessage(response))
        return
      }
      router.replace('/me')
    } catch {
      setRequestError('Не удалось связаться с сервером. Попробуйте ещё раз.')
    } finally {
      setPending(false)
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="max-w-md w-full rounded-3xl bg-bg-ascend/90 backdrop-blur-md border border-border p-6 sm:p-8 shadow-sm flex flex-col gap-4"
    >
      <h3 className="text-center text-2xl font-semibold">Регистрация</h3>

      <div className="mt-2">
        <AuthField
          id="username"
          label="Имя пользователя"
          placeholder="Логин"
          icon={<FaUser />}
          value={username}
          onChange={(event) => {
            setUsername(event.target.value)
            setRequestError(undefined)
            setUsernameTaken(false)
          }}
          className="w-full"
          onBlur={() => markTouched('username')}
          error={submitted || touched.username ? errors.username : undefined}
          autoComplete="username"
          disabled={pending}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <AuthField
          id="firstName"
          label="Имя"
          placeholder="Имя"
          className="w-full"
          icon={<FaUser />}
          value={firstName}
          onChange={(event) => {
            setFirstName(event.target.value)
            setRequestError(undefined)
          }}
          onBlur={() => markTouched('firstName')}
          error={submitted || touched.firstName ? errors.firstName : undefined}
          autoComplete="given-name"
          disabled={pending}
        />
        <AuthField
          id="lastName"
          label="Фамилия"
          placeholder="Фамилия"
          className="w-full"
          icon={<FaUser />}
          value={lastName}
          onChange={(event) => {
            setLastName(event.target.value)
            setRequestError(undefined)
          }}
          onBlur={() => markTouched('lastName')}
          error={submitted || touched.lastName ? errors.lastName : undefined}
          autoComplete="family-name"
          disabled={pending}
        />
      </div>

      <Select
        fullWidth
        isDisabled={pending}
        placeholder="Не выбран"
        value={grade}
        onChange={(value) => {
          const next = value === null ? null : String(value)
          setGrade(
            next === '9' || next === '10' || next === '11' ? next : null,
          )
          setRequestError(undefined)
        }}
        onClear={() => setGrade(null)}
        className="w-full"
      >
        <Label className="mb-1.5 block text-sm text-fg-muted">
          Класс <span className="text-fg-subtle">(необязательно)</span>
        </Label>
        <Select.Trigger className="py-3 ps-4 pe-7 h-max w-full rounded-xl bg-bg-raised/70 border border-border backdrop-blur-xs text-base flex items-center justify-between gap-2">
          <span className="flex items-center gap-2.5 min-w-0">
            <FaGraduationCap aria-hidden="true" className="text-fg-muted shrink-0" />
            <Select.Value className="truncate" />
          </span>
          <span className="flex items-center gap-1 shrink-0">
            {grade && <Select.ClearButton />}
            <Select.Indicator />
          </span>
        </Select.Trigger>
        <Select.Popover className="rounded-2xl bg-bg-ascend border border-border shadow-md">
          <ListBox>
            {GRADE_OPTIONS.map((option) => (
              <ListBox.Item
                key={option.id}
                id={option.id}
                textValue={option.label}
                className="rounded-xl px-3 py-2 text-sm text-fg"
              >
                {option.label}
                <ListBox.ItemIndicator />
              </ListBox.Item>
            ))}
          </ListBox>
        </Select.Popover>
      </Select>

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
          autoComplete="new-password"
          type="password"
          disabled={pending}
        />
      </div>

      <FormError message={requestError} />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2">
        <Button
          type="submit"
          isDisabled={pending}
          className="col-span-full w-full h-max py-2.5 text-base rounded-xl bg-accent text-accent-foreground hover:bg-accent-hover"
        >
          <BiPlus /> {pending ? 'Создаём аккаунт…' : 'Создать аккаунт'}
        </Button>
        <Button
          type="button"
          onPress={() => router.push(`${process.env.NEXT_PUBLIC_API_URL ?? ''}/auth/google`)}
          className="w-full h-max py-2.5 text-base text-white bg-linear-30 from-[#4285F4] via-[#EA4335] to-[#34A853] rounded-xl text-shadow-sm"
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
        <Link onPress={() => router.push('/auth/login')}>Уже есть аккаунт</Link>
        <Link onPress={() => router.push('/')}>
          <BiArrowBack /> На главную
        </Link>
      </div>
    </form>
  )
}

export default RegisterForm
