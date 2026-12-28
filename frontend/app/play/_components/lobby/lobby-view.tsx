'use client';

import React, { useState } from 'react';
import { FaSliders } from 'react-icons/fa6';
import { motion } from 'framer-motion';
import { useMediaQuery } from '@/app/hooks/use-media-query';
import type { AuthMeUser } from '@/app/lib/games';
import type { RoomState, UpdateGameSettingsPayload } from '@/app/lib/socket';
import { LobbyPlayers } from './lobby-players';
import {
  LobbySettingsPanel,
  LobbySettingsSummary,
} from './lobby-settings';
import { RoomInvite } from './room-invite';
import { SubjectPickerModal } from './subject-picker-modal';

export interface LobbyViewProps {
  room: RoomState;
  me: AuthMeUser | null;
  isHost: boolean;
  isConnected: boolean;
  isLeaving: boolean;
  isStarting: boolean;
  error: string | null;
  onLeave: () => void;
  onStartGame: () => void;
  onUpdateSettings: (patch: UpdateGameSettingsPayload) => void;
  onKickPlayer: (userId: number) => void;
}

export const LobbyView: React.FC<LobbyViewProps> = ({
  room,
  me,
  isHost,
  isConnected,
  isStarting,
  error,
  onStartGame,
  onUpdateSettings,
  onKickPlayer,
}) => {
  const [maxPlayersDraft, setMaxPlayersDraft] = useState<number | null>(null);
  const [isSubjectsModalOpen, setIsSubjectsModalOpen] = useState(false);

  const isMobile = useMediaQuery('(max-width: 1023px)');

  const displayedMaxPlayers = maxPlayersDraft ?? room.maxPlayers;

  function removeSubjectImmediately(subject: RoomState['subjects'][number]) {
    onUpdateSettings({
      subjectIds: room.subjects
        .map((s) => s.id)
        .filter((id) => id !== subject.id),
      categoryIds: room.categories
        .filter((c) => c.subjectId !== subject.id)
        .map((c) => c.id),
    });
  }

  return (
    <div className="min-h-dvh relative">
      <div className="mx-auto grid w-full max-w-6xl min-h-dvh grid-cols-1 lg:grid-cols-2 items-center gap-8 lg:gap-12 px-4 sm:px-6 pt-24 pb-24">
        <div className="order-2 lg:order-1 flex flex-col justify-center w-full">
          <motion.div
            className="bg-bg-ascend/70 backdrop-blur-2xl backdrop-saturate-150 border border-fg/12 px-5 sm:px-6 py-5 rounded-3xl h-max mx-auto w-full max-w-xl shadow-sm"
            variants={{
              initial: {
                opacity: 0,
                filter: 'blur(2px)',
              },
              animate: {
                opacity: 1,
                y: 0,
                filter: 'blur(0px)',
                transition: {
                  ease: 'easeInOut',
                  duration: 0.5,
                },
              },
              exit: {
                opacity: 0,
                x: isMobile ? -120 : 0,
                y: isMobile ? 0 : 120,
                filter: 'blur(2px)',
                transition: {
                  ease: 'easeIn',
                  duration: 0.15,
                  delay: 0,
                },
              },
            }}
          >
            <div className="flex justify-center items-center gap-2.5 mb-5">
              <FaSliders className="text-fg" />
              <span className="text-xl font-medium">
                {isHost ? 'Настройки игры' : 'Параметры игры'}
              </span>
            </div>

            {isHost ? (
              <LobbySettingsPanel
                room={room}
                displayedMaxPlayers={displayedMaxPlayers}
                isConnected={isConnected}
                isStarting={isStarting}
                onMaxPlayersDraftChange={setMaxPlayersDraft}
                onOpenSubjectPicker={() => setIsSubjectsModalOpen(true)}
                onRemoveSubject={removeSubjectImmediately}
                onStartGame={onStartGame}
                onUpdateSettings={onUpdateSettings}
              />
            ) : (
              <LobbySettingsSummary room={room} />
            )}

            {error && (
              <p className="mt-3 text-center text-xs text-status-danger">
                {error}
              </p>
            )}
          </motion.div>
        </div>

        <motion.div
          className="order-1 lg:order-2 flex flex-col items-center justify-center w-full"
          variants={{
            initial: {
              opacity: 0,
              filter: 'blur(2px)',
            },
            animate: {
              opacity: 1,
              y: 0,
              filter: 'blur(0px)',
              transition: {
                ease: 'easeInOut',
                duration: 0.5,
                delay: 0.25,
              },
            },
            exit: {
              opacity: 0,
              x: isMobile ? 120 : 0,
              y: isMobile ? 0 : 120,
              filter: 'blur(4px)',
              transition: {
                ease: 'easeIn',
                duration: 0.15,
                delay: 0.15,
              },
            },
          }}
        >
          <RoomInvite code={room.code} />

          <LobbyPlayers
            players={room.players}
            maxPlayers={isHost ? displayedMaxPlayers : room.maxPlayers}
            myUserId={me?.id}
            isHost={isHost}
            onKickPlayer={onKickPlayer}
          />
        </motion.div>
      </div>

      {isHost && (
        <SubjectPickerModal
          isOpen={isSubjectsModalOpen}
          onOpenChange={setIsSubjectsModalOpen}
          initialSubjects={room.subjects}
          initialCategories={room.categories}
          onApply={onUpdateSettings}
        />
      )}
    </div>
  );
};
