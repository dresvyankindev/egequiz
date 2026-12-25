'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { useTransitionRouter } from 'next-transition-router';
import { Button, Spinner } from '@heroui/react';
import { joinGame } from '@/app/lib/games';

const JoinClient = () => {
  const { code } = useParams<{ code: string }>();
  const roomCode = decodeURIComponent(code ?? '').trim().toUpperCase();
  const router = useTransitionRouter();
  const routerRef = useRef(router);

  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function join() {
      if (!roomCode) {
        routerRef.current.replace('/');
        return;
      }

      const result = await joinGame(roomCode);
      if (cancelled) return;

      if (result.ok) {
        routerRef.current.replace('/play');
        return;
      }

      if (result.status === 401) {
        routerRef.current.replace('/auth/login');
        return;
      }

      setError(result.message);
    }

    void join();

    return () => {
      cancelled = true;
    };
  }, [roomCode]);

  if (!error) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center gap-3 p-6 text-sm text-fg-muted">
        <Spinner size="lg" />
        <span>Входим в комнату…</span>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="bg-bg-ascend border border-border rounded-3xl p-6 max-w-sm w-full text-center flex flex-col items-center gap-4 shadow-sm">
        <p className="text-sm text-fg">{error}</p>
        <Button
          onPress={() => router.replace('/')}
          className="rounded-xl px-5 py-2 h-max bg-accent text-accent-foreground hover:bg-accent-hover text-sm"
        >
          На главную
        </Button>
      </div>
    </main>
  );
};

export default JoinClient;
