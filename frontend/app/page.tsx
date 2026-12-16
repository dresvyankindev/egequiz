import { Suspense } from 'react'
import { hasActiveSession } from './auth/session'
import Home, { AuthButtons, GameForm } from './home-client'

async function HomeContent() {
  const isAuthenticated = await hasActiveSession()
  return isAuthenticated ? <GameForm /> : <AuthButtons />
}

export default function HomePage() {
  return (
    <Home>
      <Suspense fallback={null}>
        <HomeContent />
      </Suspense>
    </Home>
  )
}
