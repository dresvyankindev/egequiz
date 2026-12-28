import { Button, Link, Modal } from '@heroui/react';
import React, { useEffect, useState } from 'react'

const KEY = 'beta-test-alert-dismissed'

const BetaTestModal = () => {
    const [isOpen, setIsOpen] = useState(false);

    useEffect(() => {
        try {
            const dismissed = localStorage.getItem(KEY) === '1';
            if (!dismissed) {
                setIsOpen(true);
            }
        } catch {
            setIsOpen(true);
        }
    }, []);

    const handleDismiss = () => {
        try {
            localStorage.setItem(KEY, '1');
        } catch { }
        setIsOpen(false);
    };

    if (!isOpen) return null;

    return (
        <Modal isOpen={isOpen} onOpenChange={handleDismiss}>
            <Modal.Backdrop variant="blur">
                <Modal.Container placement="center">
                    <Modal.Dialog className='bg-bg-ascend border border-border rounded-3xl max-w-md w-full shadow-xl p-0 overflow-hidden'>
                        <Modal.CloseTrigger />
                        <Modal.Header className='border-b border-border px-6 py-4'>
                            <span className='text-xl font-semibold text-fg'>Бета-тест</span>
                        </Modal.Header>
                        <Modal.Body className='py-5 px-6 flex flex-col gap-2.5 text-sm leading-relaxed text-fg-muted'>
                            <span className='text-fg'>
                                Сейчас проект находится в активной разработке. Пользуясь проектом вы оказываете большой
                                вклад в развитие.
                            </span>
                            <span>
                                Если вы столкнетесь с багом, или будут идеи по проекту прошу написать мне в
                                тЭлЭграм: <Link href='https://t.me/Denvermn' className='text-fg font-medium'>@denvermn</Link>
                            </span>
                            <span className='text-fg'>
                                Это сообщение больше не будет отображаться.
                            </span>
                        </Modal.Body>
                        <Modal.Footer className='mt-0 px-4 py-5 border-t border-border'>
                            <Button
                                onPress={handleDismiss}
                                className='w-full h-11 rounded-xl text-sm font-medium bg-accent text-accent-foreground hover:bg-accent-hover'
                            >
                                Закрыть
                            </Button>
                        </Modal.Footer>
                    </Modal.Dialog>
                </Modal.Container>
            </Modal.Backdrop>
        </Modal>
    )
}

export default BetaTestModal