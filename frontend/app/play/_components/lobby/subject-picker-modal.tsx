'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Modal, ScrollShadow, Tooltip } from '@heroui/react'
import type { RoomState, UpdateGameSettingsPayload } from '@/app/lib/socket'
import {
  type CategoryItem,
  type SubjectItem,
  getSubjectCategories,
  getSubjects,
} from '@/app/lib/subjects'

interface SubjectPickerModalProps {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  initialSubjects: RoomState['subjects']
  initialCategories: RoomState['categories']
  onApply: (
    patch: Pick<UpdateGameSettingsPayload, 'subjectIds' | 'categoryIds'>,
  ) => void
}

interface SelectionDraft {
  subjectIds: number[]
  categoryIds: number[]
}

export function SubjectPickerModal({
  isOpen,
  onOpenChange,
  initialSubjects,
  initialCategories,
  onApply,
}: SubjectPickerModalProps) {
  const [subjects, setSubjects] = useState<SubjectItem[]>([])
  const [subjectsLoaded, setSubjectsLoaded] = useState(false)
  const [categoriesBySlug, setCategoriesBySlug] = useState<
    Record<string, CategoryItem[]>
  >({})
  const [failedSlugs, setFailedSlugs] = useState<Record<string, boolean>>({})
  const [draft, setDraft] = useState<SelectionDraft | null>(null)

  const mountedRef = useRef(true)
  const requestedSlugsRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    getSubjects().then((data) => {
      if (!cancelled) {
        setSubjects(data)
        setSubjectsLoaded(true)
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  const selectedSubjectIds = useMemo(
    () => draft?.subjectIds ?? initialSubjects.map((s) => s.id),
    [draft, initialSubjects],
  )
  const selectedCategoryIds = useMemo(
    () => draft?.categoryIds ?? initialCategories.map((c) => c.id),
    [draft, initialCategories],
  )

  const selectedSubjects = useMemo(() => {
    const map = new Map<number, { id: number; slug: string; name: string }>()
    for (const s of initialSubjects) map.set(s.id, s)
    for (const s of subjects) map.set(s.id, s)
    return selectedSubjectIds
      .map((id) => map.get(id))
      .filter((s): s is { id: number; slug: string; name: string } => Boolean(s))
  }, [initialSubjects, subjects, selectedSubjectIds])

  useEffect(() => {
    if (!isOpen) return

    const toFetch = selectedSubjects.filter(
      (s) => !requestedSlugsRef.current.has(s.slug),
    )
    if (toFetch.length === 0) return

    for (const s of toFetch) {
      requestedSlugsRef.current.add(s.slug)
    }

    for (const s of toFetch) {
      getSubjectCategories(s.slug)
        .then((list) => {
          if (!mountedRef.current) return
          const sorted = [...list].sort((a, b) => a.number - b.number)
          setCategoriesBySlug((prev) => ({
            ...prev,
            [s.slug]: sorted,
          }))
          setFailedSlugs((prev) => {
            if (!prev[s.slug]) return prev
            const next = { ...prev }
            delete next[s.slug]
            return next
          })
        })
        .catch(() => {
          requestedSlugsRef.current.delete(s.slug)
          if (!mountedRef.current) return
          setFailedSlugs((prev) => ({
            ...prev,
            [s.slug]: true,
          }))
        })
    }
  }, [isOpen, selectedSubjects])

  function toggleSubject(subject: SubjectItem) {
    const exists = selectedSubjectIds.includes(subject.id)
    if (exists) {
      const catIdsOfSubject = new Set([
        ...(categoriesBySlug[subject.slug] ?? []).map((c) => c.id),
        ...initialCategories
          .filter((c) => c.subjectId === subject.id)
          .map((c) => c.id),
      ])
      setDraft({
        subjectIds: selectedSubjectIds.filter((id) => id !== subject.id),
        categoryIds:
          catIdsOfSubject.size > 0
            ? selectedCategoryIds.filter((id) => !catIdsOfSubject.has(id))
            : selectedCategoryIds,
      })
    } else {
      setDraft({
        subjectIds: [...selectedSubjectIds, subject.id],
        categoryIds: selectedCategoryIds,
      })
    }
  }

  function toggleCategory(categoryId: number) {
    setDraft({
      subjectIds: selectedSubjectIds,
      categoryIds: selectedCategoryIds.includes(categoryId)
        ? selectedCategoryIds.filter((id) => id !== categoryId)
        : [...selectedCategoryIds, categoryId],
    })
  }

  function clearSubjectCategories(subjectId: number, slug: string) {
    const catIds = new Set([
      ...(categoriesBySlug[slug] ?? []).map((c) => c.id),
      ...initialCategories
        .filter((c) => c.subjectId === subjectId)
        .map((c) => c.id),
    ])
    setDraft({
      subjectIds: selectedSubjectIds,
      categoryIds: selectedCategoryIds.filter((id) => !catIds.has(id)),
    })
  }

  function resetSubjects() {
    setDraft({ subjectIds: [], categoryIds: [] })
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setDraft(null)
    }
    onOpenChange(nextOpen)
  }

  function handleApply() {
    onApply({
      subjectIds: selectedSubjectIds,
      categoryIds: selectedCategoryIds,
    })
    setDraft(null)
    onOpenChange(false)
  }

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={handleOpenChange}
    >
      <Modal.Backdrop>
        <Modal.Container placement="center">
          <Modal.Dialog className="bg-bg-ascend border border-border rounded-3xl max-w-2xl w-full p-0 overflow-hidden">
            <Modal.CloseTrigger />
            <Modal.Header className="px-6 pt-5 pb-3 border-b border-border flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-fg">
                  Предметы и задания КИМ
                </h3>
                <p className="text-xs text-fg-muted mt-0.5">
                  Если ничего не выбирать, в игру попадут задания по всем предметам
                </p>
              </div>
            </Modal.Header>

            <Modal.Body className="px-6 py-4">
              <ScrollShadow className="max-h-[58vh] pr-1">
                <div className="flex flex-col gap-5">
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-fg">
                        Предметы
                      </span>
                      {selectedSubjectIds.length > 0 && (
                        <button
                          type="button"
                          onClick={resetSubjects}
                          className="text-xs text-fg-muted hover:text-fg transition-colors cursor-pointer"
                        >
                          Сбросить все
                        </button>
                      )}
                    </div>

                    {!subjectsLoaded ? (
                      <p className="text-sm text-fg-muted py-2">
                        Загружаем предметы…
                      </p>
                    ) : subjects.length === 0 ? (
                      <p className="text-sm text-fg-muted py-2">
                        Предметы пока не добавлены в базу данных.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {subjects.map((subject) => {
                          const selected = selectedSubjectIds.includes(
                            subject.id,
                          )
                          return (
                            <Button
                              key={subject.id}
                              data-selected={selected}
                              variant="outline"
                              onPress={() => toggleSubject(subject)}
                              className={`rounded-xl text-sm h-max py-1.5 px-3.5 border transition-all ${selected
                                ? 'border-transparent bg-linear-30 from-quiz-title-start to-quiz-title-end text-neutral-100'
                                : 'bg-bg-raised border-border text-fg hover:bg-bg-subtle'
                                }`}
                            >
                              {subject.name}
                            </Button>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  {selectedSubjects.length > 0 && (
                    <div className="flex flex-col gap-4 pt-3 border-t border-border">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-fg">
                          Номера заданий КИМ
                        </span>
                        <span className="text-xs text-fg-muted">
                          Пусто = все номера предмета
                        </span>
                      </div>

                      {selectedSubjects.map((s) => {
                        const cats = categoriesBySlug[s.slug] ?? []
                        const isLoading =
                          !(s.slug in categoriesBySlug) && !failedSlugs[s.slug]
                        const hasPicked = cats.some((c) =>
                          selectedCategoryIds.includes(c.id),
                        )

                        return (
                          <div key={s.id} className="flex flex-col gap-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-medium text-fg-muted">
                                {s.name}
                              </span>
                              {hasPicked && (
                                <button
                                  type="button"
                                  onClick={() => clearSubjectCategories(s.id, s.slug)}
                                  className="text-xs text-fg-muted hover:text-fg cursor-pointer"
                                >
                                  Все номера
                                </button>
                              )}
                            </div>

                            {isLoading ? (
                              <span className="text-xs text-fg-subtle">
                                Загружаем номера…
                              </span>
                            ) : cats.length === 0 ? (
                              <span className="text-xs text-fg-subtle">
                                Номера заданий не найдены
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {cats.map((cat) => {
                                  const picked = selectedCategoryIds.includes(
                                    cat.id,
                                  )
                                  return (
                                    <Tooltip key={cat.id} delay={150}>
                                      <Tooltip.Trigger>
                                        <Button
                                          data-selected={picked}
                                          variant="outline"
                                          aria-label={`№${cat.number} ${cat.name}`}
                                          onPress={() => toggleCategory(cat.id)}
                                          className={`min-w-11 h-8 px-2.5 rounded-lg text-xs font-code border transition-all ${picked
                                            ? 'border-transparent bg-accent text-accent-foreground hover:bg-accent-hover'
                                            : 'bg-bg-root border-border text-fg hover:bg-bg-raised'
                                            }`}
                                        >
                                          №{cat.number}
                                        </Button>
                                      </Tooltip.Trigger>
                                      <Tooltip.Content
                                        placement="top"
                                        offset={8}
                                        className="bg-bg-ascend/90 backdrop-blur-xl border border-fg/12 rounded-xl px-2.5 py-1.5 text-xs text-fg max-w-60 text-center shadow-lg"
                                      >
                                        {cat.name}
                                      </Tooltip.Content>
                                    </Tooltip>
                                  )
                                })}
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </ScrollShadow>
            </Modal.Body>

            <Modal.Footer className="mt-0 px-4 py-5 border-t border-border flex items-center justify-between gap-3">
              <span className="text-xs text-fg-muted pl-2">
                {selectedSubjects.length === 0
                  ? 'Выбраны все предметы'
                  : `Предметов: ${selectedSubjects.length}${selectedCategoryIds.length > 0
                    ? ` · Номеров КИМ: ${selectedCategoryIds.length}`
                    : ' · Все номера'
                  }`}
              </span>
              <Button
                onPress={handleApply}
                className="rounded-xl h-11 px-5 bg-accent text-accent-foreground hover:bg-accent-hover text-sm font-medium"
              >
                Готово
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  )
}
