import { Suspense } from 'react'
import { hasActiveSession } from './auth/session'
import Home, { AuthButtons, GameForm } from './home-client'
import { getOverviewStats } from './lib/stats'

async function HomeContent() {
  const isAuthenticated = await hasActiveSession()
  return isAuthenticated ? <GameForm /> : <AuthButtons />
}

export default async function HomePage() {
  const overview = await getOverviewStats()

  return (
    <Home overview={overview}>
      <Suspense fallback={null}>
        <HomeContent />
      </Suspense>
    </Home>
  )
}
