import { useEffect, useState } from "react";

export function useMobileKeyboardOpen() {
    const [isOpen, setIsOpen] = useState(false);

    useEffect(() => {
        const isTouch = window.matchMedia('(pointer: coarse)').matches;
        if (!isTouch) return;

        const vv = window.visualViewport;
        let baseHeight = vv?.height ?? window.innerHeight;

        const check = () => {
            const el = document.activeElement as HTMLElement | null;
            const isTextInput =
                el?.tagName === 'INPUT' ||
                el?.tagName === 'TEXTAREA' ||
                Boolean(el?.isContentEditable);

            const shrunk = vv ? baseHeight - vv.height > 140 : false;
            setIsOpen(isTextInput || shrunk);
        };

        const onOrientation = () => {
            baseHeight = vv?.height ?? window.innerHeight;
            check();
        };

        window.addEventListener('focusin', check);
        window.addEventListener('focusout', check);
        vv?.addEventListener('resize', check);
        window.addEventListener('orientationchange', onOrientation);

        return () => {
            window.removeEventListener('focusin', check);
            window.removeEventListener('focusout', check);
            vv?.removeEventListener('resize', check);
            window.removeEventListener('orientationchange', onOrientation);
        };
    }, []);

    return isOpen;
}