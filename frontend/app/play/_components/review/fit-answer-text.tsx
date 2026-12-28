'use client';

import React, { useLayoutEffect, useRef } from 'react';

export const FitAnswerText: React.FC<{ text: string }> = React.memo(
  ({ text }) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const textRef = useRef<HTMLHeadingElement>(null);

    useLayoutEffect(() => {
      const container = containerRef.current;
      const el = textRef.current;
      if (!container || !el) return;

      const fit = () => {
        const available = container.clientWidth;
        if (available <= 0) return;

        const isDesktop = window.matchMedia('(min-width: 640px)').matches;
        const maxPx = isDesktop ? 56 : 36;
        const minPx = isDesktop ? 22 : 18;

        el.style.whiteSpace = 'nowrap';
        el.style.fontSize = `${maxPx}px`;

        const naturalWidth = el.scrollWidth;
        if (naturalWidth <= available) {
          return;
        }

        const scaled = Math.floor((maxPx * (available - 2)) / naturalWidth);
        if (scaled >= minPx) {
          el.style.fontSize = `${scaled}px`;
        } else {
          el.style.fontSize = `${minPx}px`;
          el.style.whiteSpace = 'normal';
        }
      };

      fit();

      const observer = new ResizeObserver(fit);
      observer.observe(container);

      let cancelled = false;
      if (typeof document !== 'undefined' && document.fonts?.ready) {
        void document.fonts.ready.then(() => {
          if (!cancelled) fit();
        });
      }

      return () => {
        cancelled = true;
        observer.disconnect();
      };
    }, [text]);

    return (
      <div ref={containerRef} className="w-full min-w-0 flex justify-center">
        <h1
          ref={textRef}
          className="max-w-full text-4xl sm:text-6xl font-title font-bold tracking-wide text-fg drop-shadow-xs mt-0.5 leading-tight text-center [overflow-wrap:anywhere]"
        >
          {text}
        </h1>
      </div>
    );
  },
);
FitAnswerText.displayName = 'FitAnswerText';
