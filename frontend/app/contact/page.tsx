'use client'

import MarkdownContent from '../components/markdown'
import { Button } from '@heroui/react'
import { FaArrowLeft } from 'react-icons/fa6'
import { useTransitionRouter } from 'next-transition-router'
import { Metadata } from 'next'

const contactInfo = `
# Контактная информация.
### Если вы словили баг или есть вопросы по проекту:
Почта: admin@egequiz.ru \\
Телеграм: [@denvermn](https://t.me/Denvermn)
`


const Page = () => {
    const router = useTransitionRouter()
    
  return (
    <main className='px-4 py-6'>
        <div className="container mx-auto flex flex-col">
            <MarkdownContent>
                {contactInfo}
            </MarkdownContent>
            <Button className={'mt-6'} onClick={() => router.push('/')}><FaArrowLeft /> На главную</Button>
        </div>
    </main>
  )
}

export default Page