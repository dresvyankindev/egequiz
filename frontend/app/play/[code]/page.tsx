'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useTransitionRouter } from 'next-transition-router';
import { joinGame } from '../../lib/games';

export default function JoinGamePage() {
  const { code } = useParams<{ code: string }>();
  const router = useTransitionRouter();
  const [error, setError] = useState<string | null>(null);
  const [activeCode, setActiveCode] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function join() {
      const decoded = decodeURIComponent(code ?? '').trim().toUpperCase();
      if (!decoded) {
        router.replace('/');
        return;
      }

      const result = await joinGame(decoded);
      if (cancelled) return;

      if (result.ok) {
        router.replace('/play');
        return;
      }

      if (result.status === 401) {
        router.replace('/auth/login');
        return;
      }

      setError(result.message);
      setActiveCode(result.activeCode ?? null);
    }

    void join();

    return () => {
      cancelled = true;
    };
  }, [code, router]);

  if (!error) {
    return <main className="p-6">Подключение к комнате...</main>;
  }

  return (
    <main className="p-6 flex flex-col gap-3">
      <p>{error}</p>
      <div className="flex gap-2">
        {activeCode && (
          <button type="button" onClick={() => router.replace('/play')}>
            Вернуться в комнату {activeCode}
          </button>
        )}
        <button type="button" onClick={() => router.replace('/')}>
          На главную
        </button>
      </div>
    </main>
  );
}
