import { Metadata } from 'next'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import React, { FC, ReactNode } from 'react'

interface AuthLayoutProps {
    children?: ReactNode
}

export const metadata: Metadata = {
    title: 'ЕГЭ Викторина - Аутентификация',
    description: 'Др'
}

const AuthLayout: FC<AuthLayoutProps> = ({ children }) => {
  return (
    <main
        className='relative min-h-screen overflow-hidden flex justify-center items-center px-4 py-6'
    >
        <span aria-hidden="true" className='pointer-events-none absolute -z-5 auth-grid-bg inset-0 size-full text-fg/5' />
        {children}
    </main>
  )
}

export default AuthLayout