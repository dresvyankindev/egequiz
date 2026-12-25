'use client'
import { ThemeProvider } from 'next-themes'
import { TransitionRouter } from "next-transition-router";
import { animate } from 'framer-motion';
import { ReactNode, Suspense, useRef } from 'react'
import Header from '../header'
import SnowEffect from '../components/snow';
import { usePathname } from 'next/navigation';

const Providers = ({ children }: { children: ReactNode }) => {
    const pathname = usePathname()
    const animatedRef = useRef<HTMLDivElement>(null)

    return (
        <ThemeProvider
            defaultTheme='system'
            attribute={'data-theme'}
            enableSystem
        >
            <Suspense fallback={null}>
                <TransitionRouter
                leave={(next) => {
                    const page = animatedRef.current
                    if (!page) {
                        next()
                        return
                    }

                    const controls = animate(page, {
                        opacity: [1, 0],
                    }, { onComplete: next, duration: 0.2 })

                    return () => controls.stop()
                }}
                enter={(next) => {
                    const page = animatedRef.current
                    if (!page) {
                        next()
                        return
                    }

                    const controls = animate(page, {
                        opacity: [0, 1],
                    }, { onComplete: next, duration: 0.2 })

                    return () => controls.stop()
                }}
            >
                <div className="flex flex-col min-h-screen">
                    <Header />
                    <div ref={animatedRef} className='flex-1 flex flex-col'>
                        {children}
                    </div>
                </div>
                </TransitionRouter>
            </Suspense>
        </ThemeProvider>
    )
}

export default Providers