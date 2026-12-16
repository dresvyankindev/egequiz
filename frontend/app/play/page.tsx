'use client';

import { useEffect, useState } from 'react';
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

  const [showSlowLoader, setShowSlowLoader] = useState(false);

  useEffect(() => {
    if (!isLoading) {
      setShowSlowLoader(false);
      return;
    }
    const id = setTimeout(() => setShowSlowLoader(true), 600);
    return () => clearTimeout(id);
  }, [isLoading]);

  if (isLoading) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6 text-sm text-fg-muted">
        {showSlowLoader ? 'Подключение к комнате…' : null}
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
  );
}
