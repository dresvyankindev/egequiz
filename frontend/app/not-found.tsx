'use client'
import { Button } from '@heroui/react'
import { useTransitionRouter } from 'next-transition-router'
import { usePathname } from 'next/navigation'
import React from 'react'
import { FaHome } from 'react-icons/fa'

const NotFound = () => {

    const page = usePathname()
    const router = useTransitionRouter()

    return (
        <main className='flex flex-col justify-center items-center px-4'>
            <div className="flex flex-col mt-12 sm:mt-24 bg-bg-ascend text-center rounded-2xl border border-border py-4 px-6">
                <span className='text-2xl'>Страница не найдена</span>
                <span className='text-muted'>
                    Что за страница "{page}"? Лучше вернись на главную, дружок.
                </span>
            </div>
            <Button className={'mt-4'} onPress={() => router.push('/')} variant='outline'>
                <FaHome />
                Перейти на главную
            </Button>
        </main>
    )
}

export default NotFound