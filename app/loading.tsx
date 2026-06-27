function SkeletonBlock({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-[#dfe5d8] ${className}`} />;
}

export default function Loading() {
  return (
    <div className="min-h-screen bg-[#f5f7f1]">
      <header className="border-b border-[#d8ded1] bg-white">
        <div className="mx-auto max-w-7xl px-6 py-7">
          <SkeletonBlock className="h-4 w-36" />
          <SkeletonBlock className="mt-4 h-10 w-72" />
        </div>
      </header>
      <main className="mx-auto flex max-w-7xl flex-col gap-6 px-6 py-8">
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <SkeletonBlock key={index} className="h-40" />
          ))}
        </section>
        <SkeletonBlock className="h-80" />
        <section className="grid gap-6 xl:grid-cols-2">
          <SkeletonBlock className="h-80" />
          <SkeletonBlock className="h-80" />
        </section>
      </main>
    </div>
  );
}
