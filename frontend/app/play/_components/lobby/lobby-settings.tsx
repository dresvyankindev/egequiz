'use client'

import { Button, Description, Label, Slider, Switch } from '@heroui/react'
import { FaPlay } from 'react-icons/fa'
import { FaXmark } from 'react-icons/fa6'
import type { GameDifficulty, RoomState, UpdateGameSettingsPayload } from '@/app/lib/socket'

const QUESTION_COUNTS = [5, 10, 15, 20, 25, 30] as const

type DifficultyFilter = 'ANY' | GameDifficulty

const DIFFICULTY_OPTIONS: { value: DifficultyFilter; label: string }[] = [
  { value: 'ANY', label: 'Любая' },
  { value: 'EASY', label: 'Лёгкая' },
  { value: 'AVERAGE', label: 'Средняя' },
  { value: 'HARD', label: 'Сложная' },
]

const DIFFICULTY_LABELS: Record<DifficultyFilter, string> = {
  ANY: 'Любая',
  EASY: 'Лёгкая',
  AVERAGE: 'Средняя',
  HARD: 'Сложная',
  EXTREME: 'Очень сложная',
}

function formatPickedCategories(
  categories: RoomState['categories'],
  subjectId: number,
): string | null {
  const pickedNums = categories
    .filter((c) => c.subjectId === subjectId)
    .sort((a, b) => a.number - b.number)
    .map((c) => `№${c.number}`)

  if (pickedNums.length === 0) return null
  return pickedNums.length <= 3
    ? `(${pickedNums.join(', ')})`
    : `(${pickedNums.length} тем)`
}

interface LobbySettingsPanelProps {
  room: RoomState
  displayedMaxPlayers: number
  isConnected: boolean
  isStarting: boolean
  onMaxPlayersDraftChange: (value: number | null) => void
  onOpenSubjectPicker: () => void
  onRemoveSubject: (subject: RoomState['subjects'][number]) => void
  onStartGame: () => void
  onUpdateSettings: (patch: UpdateGameSettingsPayload) => void
}

export function LobbySettingsPanel({
  room,
  displayedMaxPlayers,
  isConnected,
  isStarting,
  onMaxPlayersDraftChange,
  onOpenSubjectPicker,
  onRemoveSubject,
  onStartGame,
  onUpdateSettings,
}: LobbySettingsPanelProps) {
  const currentDifficulty: DifficultyFilter = room.difficulty ?? 'ANY'
  const minPlayersLimit = Math.max(2, room.players.length)

  return (
    <div className="flex flex-col gap-5">
      <Slider
        className="w-full"
        value={Math.max(displayedMaxPlayers, minPlayersLimit)}
        onChange={(value) =>
          onMaxPlayersDraftChange(Array.isArray(value) ? value[0] : value)
        }
        onChangeEnd={(value) => {
          const next = Array.isArray(value) ? value[0] : value
          onMaxPlayersDraftChange(null)
          if (next !== room.maxPlayers) {
            onUpdateSettings({ maxPlayers: next })
          }
        }}
        minValue={minPlayersLimit}
        maxValue={35}
      >
        <Label>Количество игроков</Label>
        <Slider.Output />
        <Slider.Track className="bg-bg-ascend/50">
          <Slider.Fill />
          <Slider.Thumb />
        </Slider.Track>
      </Slider>

      <div className="flex flex-col gap-1.5">
        <Label>Количество вопросов</Label>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {QUESTION_COUNTS.map((n) => (
            <Button
              key={n}
              data-selected={n === room.questionsCount}
              className="w-full min-w-0 px-0 bg-bg-ascend/50 border-none rounded-xl transition-all duration-200 ease-out data-[selected=true]:scale-105 data-[selected=true]:bg-linear-30 from-quiz-title-start to-quiz-title-end data-[selected=true]:text-neutral-100"
              variant="outline"
              onPress={() => onUpdateSettings({ questionsCount: n })}
            >
              {n}
            </Button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label>Сложность</Label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {DIFFICULTY_OPTIONS.map((opt) => (
            <Button
              key={opt.value}
              data-selected={currentDifficulty === opt.value}
              className="w-full min-w-0 px-2 bg-bg-ascend/50 border-none rounded-xl text-sm transition-all duration-200 ease-out data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground"
              variant="outline"
              onPress={() =>
                onUpdateSettings({
                  difficulty: opt.value === 'ANY' ? null : opt.value,
                })
              }
            >
              {opt.label}
            </Button>
          ))}
        </div>
      </div>

      <Switch
        id="allow-retry"
        name="allowRetry"
        isSelected={room.allowRetry}
        onChange={(val) => onUpdateSettings({ allowRetry: val })}
        className="[--switch-control-bg:color-mix(in_oklab,var(--bg-ascend)_50%,transparent)]"
      >
        <Switch.Content>
          <Switch.Control>
            <Switch.Thumb />
          </Switch.Control>
          Повторный ответ
        </Switch.Content>
        <Description className="text-fg-muted">
          Игрок сразу узнает, что ответ неправильный, и может его поменять
        </Description>
      </Switch>

      <Switch
        id="chat-enabled"
        name="chatEnabled"
        isSelected={room.enableChat}
        onChange={(val) => onUpdateSettings({ enableChat: val })}
        className="[--switch-control-bg:color-mix(in_oklab,var(--bg-ascend)_50%,transparent)]"
      >
        <Switch.Content>
          <Switch.Control>
            <Switch.Thumb />
          </Switch.Control>
          Чат в комнате
        </Switch.Content>
        <Description className="text-fg-muted">
          Разрешить игрокам пользоваться чатом
        </Description>
      </Switch>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <Label>Предметы</Label>
          <Button
            className="rounded-xl bg-bg-ascend/50 border-none h-max py-1.5 px-3 text-sm"
            variant="outline"
            onPress={onOpenSubjectPicker}
          >
            Настроить
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          {room.subjects.length === 0 ? (
            <button
              type="button"
              onClick={onOpenSubjectPicker}
              className="text-xs sm:text-sm text-fg-muted bg-bg-ascend/45 hover:bg-bg-ascend/65 transition-colors px-3 py-1.5 rounded-xl cursor-pointer"
            >
              Все предметы · случайные задания
            </button>
          ) : (
            room.subjects.map((s) => {
              const categoriesLabel = formatPickedCategories(
                room.categories,
                s.id,
              )

              return (
                <div
                  key={s.id}
                  className="inline-flex items-center gap-1.5 py-1.5 ps-3 pe-2 rounded-xl bg-bg-ascend/55 text-sm text-fg"
                >
                  <span>{s.name}</span>
                  {categoriesLabel && (
                    <span className="text-xs text-fg-muted font-code">
                      {categoriesLabel}
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label={`Убрать ${s.name}`}
                    onClick={() => onRemoveSubject(s)}
                    className="p-1 rounded-lg text-fg-muted hover:text-fg hover:bg-bg-ascend/60 transition-colors cursor-pointer"
                  >
                    <FaXmark className="size-3.5" />
                  </button>
                </div>
              )
            })
          )}
        </div>
      </div>

      <div className="pt-2">
        <Button
          isDisabled={room.players.length < 2 || isStarting || !isConnected}
          onPress={onStartGame}
          className="w-full h-max py-3 rounded-xl text-base font-medium gap-2.5 bg-accent text-accent-foreground hover:bg-accent-hover"
        >
          <FaPlay className="text-xs" />
          <span>{isStarting ? 'Запуск…' : 'Начать игру'}</span>
        </Button>
        {room.players.length < 2 && (
          <p className="text-center text-xs text-fg-muted mt-2">
            Для старта нужно минимум 2 игрока
          </p>
        )}
      </div>
    </div>
  )
}

interface LobbySettingsSummaryProps {
  room: RoomState
}

export function LobbySettingsSummary({ room }: LobbySettingsSummaryProps) {
  const currentDifficulty: DifficultyFilter = room.difficulty ?? 'ANY'
  const hostPlayer = room.players.find((p) => p.isHost)
  const hostDisplayName =
    hostPlayer?.firstName || hostPlayer?.username || 'хост'

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-fg-muted">Предметы</span>
        <div className="flex flex-wrap gap-2">
          {room.subjects.length === 0 ? (
            <span className="text-sm bg-bg-ascend/50 px-3 py-1.5 rounded-xl">
              Все предметы
            </span>
          ) : (
            room.subjects.map((s) => {
              const categoriesLabel = formatPickedCategories(
                room.categories,
                s.id,
              )

              return (
                <span
                  key={s.id}
                  className="inline-flex items-center gap-1.5 text-sm bg-linear-30 from-quiz-title-start to-quiz-title-end text-neutral-100 px-3 py-1.5 rounded-xl"
                >
                  <span>{s.name}</span>
                  {categoriesLabel && (
                    <span className="text-xs text-neutral-100/80 font-code">
                      {categoriesLabel}
                    </span>
                  )}
                </span>
              )
            })
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="bg-bg-ascend/50 rounded-2xl px-3.5 py-2.5">
          <div className="text-xs text-fg-muted">Вопросов</div>
          <div className="text-lg font-code font-semibold">
            {room.questionsCount}
          </div>
        </div>
        <div className="bg-bg-ascend/50 rounded-2xl px-3.5 py-2.5">
          <div className="text-xs text-fg-muted">Лимит игроков</div>
          <div className="text-lg font-code font-semibold">
            до {room.maxPlayers}
          </div>
        </div>
        <div className="bg-bg-ascend/50 rounded-2xl px-3.5 py-2.5">
          <div className="text-xs text-fg-muted">Повторный ответ</div>
          <div className="text-sm font-medium mt-0.5">
            {room.allowRetry ? 'Включён' : 'Выключен'}
          </div>
        </div>
        <div className="bg-bg-ascend/50 rounded-2xl px-3.5 py-2.5">
          <div className="text-xs text-fg-muted">Чат</div>
          <div className="text-sm font-medium mt-0.5">
            {room.enableChat ? 'Включён' : 'Выключен'}
          </div>
        </div>
        <div className="col-span-2 bg-bg-ascend/50 rounded-2xl px-3.5 py-2.5 flex items-center justify-between">
          <span className="text-xs text-fg-muted">Сложность</span>
          <span className="text-sm font-medium">
            {DIFFICULTY_LABELS[currentDifficulty]}
          </span>
        </div>
      </div>

      <div className="bg-bg-ascend/50 rounded-2xl px-4 py-3 text-sm text-fg-muted text-center">
        Ожидаем, пока <span className="text-fg font-medium">{hostDisplayName}</span> запустит игру…
      </div>
    </div>
  )
}
