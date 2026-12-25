'use client';

import { Spinner } from '@heroui/react';
import { motion } from 'framer-motion';
import GameClient from './game-client';
import { useGameRoom } from './use-game-room';

export default function PlayPage() {
  const {
    room,
    me,
    phase,
    countdown,
    question,
    answeredUserIds,
    myAnswer,
    review,
    finished,
    chatMessages,
    isHost,
    isConnected,
    isLoading,
    isLeaving,
    isStarting,
    error,
    leave,
    startGame,
    updateSettings,
    kickPlayer,
    submitAnswer,
    sendChatMessage,
  } = useGameRoom();

  if (isLoading) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center gap-3 p-6 text-sm text-fg-muted">
        <Spinner size="lg" />
        <span>Подключение к комнате…</span>
      </main>
    );
  }

  if (!room) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6 text-fg-muted">
        <p>{error ?? 'Комната недоступна.'}</p>
      </main>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
    >
      <GameClient
        key={room.code}
        room={room}
        me={me}
        phase={phase}
        countdown={countdown}
        question={question}
        answeredUserIds={answeredUserIds}
        myAnswer={myAnswer}
        review={review}
        finished={finished}
        chatMessages={chatMessages}
        isHost={isHost}
        isConnected={isConnected}
        isLeaving={isLeaving}
        isStarting={isStarting}
        error={error}
        onLeave={leave}
        onStartGame={startGame}
        onUpdateSettings={updateSettings}
        onKickPlayer={kickPlayer}
        onSubmitAnswer={submitAnswer}
        onSendChatMessage={sendChatMessage}
      />
    </motion.div>
  );
}
