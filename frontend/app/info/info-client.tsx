'use client'

import React from 'react'
import { MarkdownContent } from '../components/markdown'
import { Button } from '@heroui/react'
import { FaArrowLeft } from 'react-icons/fa6'
import { useTransitionRouter } from 'next-transition-router'
import { RiTelegram2Fill } from 'react-icons/ri'

const InfoClient = ({ info }: { info: string }) => {
  const router = useTransitionRouter()

  return <main className='px-4 flex flex-col py-6 container mx-auto'>
    <MarkdownContent>{info}</MarkdownContent>
    <div className="flex gap-4">
      <Button className={'mt-6'} onPress={() => router.push('/')}><FaArrowLeft /> На главную</Button>
      <Button className={'mt-6'} onPress={() => router.push('/contact')}><RiTelegram2Fill /> Мои контакты</Button>
    </div>
  </main>
}

export default InfoClient
