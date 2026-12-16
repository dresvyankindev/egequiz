export function validateUsername(value: string) {
  if (!value) return 'Введите имя пользователя.'
  if (value.length < 4 || value.length > 16) return 'Имя пользователя должно содержать от 4 до 16 символов.'
  if (!/^[a-zA-Z0-9]+(?:[-_][a-zA-Z0-9]+)?$/.test(value)) {
    return 'Латиница и цифры, допускается один "-" или "_" (не в начале и не в конце).'
  }
}

function validateNamePart(value: string, label: string) {
  const trimmed = value.trim()
  if (!trimmed) return `Введите ${label}.`
  const length = Array.from(trimmed).length
  if (length < 2 || length > 32) return `${label[0].toUpperCase()}${label.slice(1)} должно содержать от 2 до 32 символов.`
  if (!/^(?:[a-zA-Z-]|(?=\p{Script=Cyrillic})\p{Letter})+$/u.test(trimmed)) {
    return 'Используйте только буквы (кириллица или латиница) и дефис.'
  }
}

export function validateFirstName(value: string) {
  return validateNamePart(value, 'имя')
}

export function validateLastName(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return 'Введите фамилию.'
  const length = Array.from(trimmed).length
  if (length < 2 || length > 32) return 'Фамилия должна содержать от 2 до 32 символов.'
  if (!/^(?:[a-zA-Z-]|(?=\p{Script=Cyrillic})\p{Letter})+$/u.test(trimmed)) {
    return 'Используйте только буквы (кириллица или латиница) и дефис.'
  }
}

export function validatePassword(value: string, registering = false) {
  if (!value) return 'Введите пароль.'
  const length = Array.from(value).length - (value.match(/[^\uFE0F\uFE0E][\uFE0F\uFE0E]/g)?.length ?? 0)
  if (length > 128) return 'Пароль может содержать до 128 символов.'
  if (!registering) return
  if (length < 8) return 'Пароль должен содержать не менее 8 символов.'

  const symbols = "-#!$@£%^&*()_+|~=`{}[]:\";'<>?,./\\ "
  if (!/[a-z]/.test(value) || !/[A-Z]/.test(value) || !/[0-9]/.test(value)
    || !Array.from(value).some((character) => symbols.includes(character))) {
    return 'Добавьте строчную и заглавную латинские буквы, цифру и спецсимвол.'
  }
}
