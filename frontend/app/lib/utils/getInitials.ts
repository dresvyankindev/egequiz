export function getInitials(
  firstName: string | null,
  lastName: string | null,
  username: string,
) {
  const first = firstName?.trim()
  const last = lastName?.trim()
  if (first && last) {
    return `${first[0]}${last[0]}`.toUpperCase()
  }
  const source = first || last || username.trim()
  return source.slice(0, 2).toUpperCase() || '??'
}