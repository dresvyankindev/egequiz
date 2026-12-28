function Bone({ className }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-bg-subtle ${className ?? ''}`} />
}

/** Suspense fallback that mirrors the profile layout to avoid a blank screen and layout shift. */
export function ProfileSkeleton() {
  return (
    <main
      aria-busy="true"
      aria-label="Загрузка профиля"
      className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-4 sm:gap-6 font-sans"
    >
      <div className="flex flex-col">
        <div className="flex pt-16 sm:pt-24 px-2 pb-2 border border-border border-b-0 rounded-t-3xl bg-bg-raised/70">
          <div className="w-full max-w-md p-3.5 sm:p-4 rounded-3xl rounded-b-xl border border-border/75 bg-bg-ascend/75 flex items-center gap-3.5 sm:gap-5">
            <Bone className="size-16 sm:size-20 rounded-2xl shrink-0" />
            <div className="flex-1 flex flex-col gap-2">
              <Bone className="h-6 w-2/3" />
              <Bone className="h-4 w-1/3" />
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5 bg-bg-ascend border shadow-sm border-border rounded-b-3xl flex flex-col gap-4 sm:gap-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {Array.from({ length: 4 }, (_, i) => (
              <div
                key={i}
                className="rounded-2xl border border-border bg-bg-raised/60 p-3.5 sm:p-4 flex flex-col gap-3"
              >
                <Bone className="h-4 w-2/3" />
                <Bone className="h-8 w-1/2" />
                <Bone className="h-3 w-3/4" />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-4">
            <div className="rounded-2xl border border-border bg-bg-raised/60 h-64" />
            <div className="rounded-2xl border border-border bg-bg-raised/60 h-64" />
          </div>
        </div>
      </div>
    </main>
  )
}
