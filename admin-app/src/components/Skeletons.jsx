import React from 'react';

/** Basic shimmering primitive */
export function Skeleton({ className = '', ...rest }) {
  return <div aria-hidden="true" className={`skeleton ${className}`} {...rest} />;
}

/** App boot skeleton (Gemini sidebar + content shell) */
export function AppShellSkeleton() {
  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#000000] text-white">
      {/* Desktop Sidebar Skeleton */}
      <aside className="hidden md:flex w-[260px] h-screen sticky top-0 shrink-0 flex-col bg-[#18191B] px-3 py-4">
        <div className="flex items-center justify-between px-1.5 mb-5">
          <div className="flex items-center gap-2.5">
            <Skeleton className="w-7 h-7 rounded-full" />
            <Skeleton className="h-4 w-28 rounded-full" />
          </div>
          <Skeleton className="w-8 h-8 rounded-full" />
        </div>

        <div className="space-y-1.5 flex-1">
          {[116, 86, 102, 118, 92].map((w, i) => (
            <div key={i} className="h-10 px-2.5 flex items-center gap-3">
              <Skeleton className="w-5 h-5 rounded-md shrink-0" />
              <Skeleton className="h-3.5 rounded-full" style={{ width: w }} />
            </div>
          ))}
          <div className="pt-5 pb-1 px-2.5">
            <Skeleton className="h-2.5 w-16 rounded-full" />
          </div>
          {[96, 72].map((w, i) => (
            <div key={i} className="h-10 px-2.5 flex items-center gap-3">
              <Skeleton className="w-5 h-5 rounded-md shrink-0" />
              <Skeleton className="h-3.5 rounded-full" style={{ width: w }} />
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between px-1.5 pt-3">
          <div className="flex items-center gap-2.5">
            <Skeleton className="w-8 h-8 rounded-full shrink-0" />
            <div className="space-y-1.5">
              <Skeleton className="h-3 w-24 rounded-full" />
              <Skeleton className="h-2.5 w-16 rounded-full" />
            </div>
          </div>
          <Skeleton className="w-8 h-8 rounded-full shrink-0" />
        </div>
      </aside>

      {/* Main Content Area Skeleton */}
      <main className="flex-1 p-4 md:p-8 max-w-7xl mx-auto w-full space-y-6">
        <div className="flex items-center gap-3">
          <Skeleton className="w-8 h-8 rounded-xl" />
          <Skeleton className="h-7 w-56 rounded-full" />
        </div>
        <SubjectsSkeleton count={3} />
      </main>
    </div>
  );
}

/** DashboardPage skeleton */
export function DashboardSkeleton() {
  return (
    <div className="space-y-6 pb-24" aria-busy="true">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-7 w-72 max-w-[75vw] rounded-full" />
          <Skeleton className="h-3 w-52 rounded-full" />
        </div>
        <Skeleton className="h-8 w-28 rounded-full" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <Skeleton className="w-10 h-10 rounded-2xl" />
              <Skeleton className="h-5 w-12 rounded-full" />
            </div>
            <Skeleton className="h-7 w-24 rounded-full" />
            <Skeleton className="h-3 w-32 rounded-full" />
          </div>
        ))}
      </div>

      <div className="card p-6 space-y-4">
        <Skeleton className="h-5 w-48 rounded-full" />
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="p-4 rounded-[22px] border border-white/5 flex items-center justify-between gap-4">
              <div className="space-y-2 flex-1">
                <Skeleton className="h-4 w-3/4 rounded-full" />
                <Skeleton className="h-3 w-1/3 rounded-full" />
              </div>
              <Skeleton className="h-7 w-16 rounded-full shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** SubjectBuilder cards skeleton */
export function SubjectsSkeleton({ count = 3 }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" aria-busy="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="card p-5 space-y-4 flex flex-col justify-between">
          <Skeleton className="w-12 h-12 rounded-2xl" />
          <div className="space-y-2">
            <Skeleton className="h-5 w-36 rounded-full" />
            <Skeleton className="h-3 w-48 rounded-full" />
          </div>
          <div className="pt-3 border-t border-white/5 flex items-center justify-between">
            <Skeleton className="h-3.5 w-28 rounded-full" />
            <Skeleton className="w-4 h-4 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** CourseBuilder grid skeleton */
export function CoursesSkeleton({ count = 3 }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" aria-busy="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="card overflow-hidden flex flex-col justify-between">
          <div className="relative w-full aspect-[16/9]">
            <Skeleton className="w-full h-full" />
          </div>
          <div className="p-4 space-y-3">
            <Skeleton className="h-5 w-3/4 rounded-full" />
            <Skeleton className="h-3.5 w-24 rounded-full" />
            <div className="pt-2.5 border-t border-white/5 flex items-center justify-between">
              <Skeleton className="h-3.5 w-24 rounded-full" />
              <Skeleton className="w-4 h-4 rounded-full" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** LessonBuilder cards skeleton */
export function LessonsSkeleton({ count = 4 }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-busy="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="card p-4 space-y-4">
          <div className="flex gap-4">
            <Skeleton className="w-28 aspect-video rounded-xl shrink-0" />
            <div className="flex-1 min-w-0 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex gap-1.5">
                  <Skeleton className="h-4 w-8 rounded-full" />
                  <Skeleton className="h-4 w-12 rounded-full" />
                </div>
                <div className="flex gap-1">
                  <Skeleton className="w-7 h-7 rounded-full" />
                  <Skeleton className="w-7 h-7 rounded-full" />
                </div>
              </div>
              <Skeleton className="h-4 w-4/5 rounded-full" />
              <Skeleton className="h-3 w-20 rounded-full" />
            </div>
          </div>
          <div className="pt-3 border-t border-white/5 flex items-center justify-between gap-2">
            <div className="flex gap-2 flex-wrap">
              <Skeleton className="h-7 w-24 rounded-full" />
              <Skeleton className="h-7 w-24 rounded-full" />
              <Skeleton className="h-7 w-24 rounded-full" />
            </div>
            <Skeleton className="w-8 h-8 rounded-full shrink-0" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** QuizBuilder existing questions skeleton */
export function QuizQuestionsSkeleton({ count = 3 }) {
  return (
    <div className="space-y-3" aria-busy="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Skeleton className="h-5 w-10 rounded-full" />
              <Skeleton className="h-3 w-12 rounded-full" />
            </div>
            <Skeleton className="w-7 h-7 rounded-full" />
          </div>
          <Skeleton className="h-4 w-11/12 rounded-full" />
          <div className="space-y-1.5 pt-1">
            {[0, 1, 2, 3].map((j) => (
              <Skeleton key={j} className="h-8 w-full rounded-xl" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** TestsPage full dashboard skeleton */
export function TestsSkeleton() {
  return (
    <div className="space-y-6 pb-24" aria-busy="true">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Skeleton className="w-6 h-6 rounded-lg" />
          <Skeleton className="h-7 w-52 rounded-full" />
        </div>
        <Skeleton className="h-10 w-40 rounded-full" />
      </div>

      <div className="flex items-center gap-2">
        {[92, 76, 108].map((w, i) => (
          <Skeleton key={i} className="h-8 rounded-full" style={{ width: w }} />
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[0, 1].map((i) => (
          <div key={i} className="card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <Skeleton className="h-5 w-32 rounded-full" />
              <Skeleton className="h-6 w-16 rounded-full" />
            </div>
            <Skeleton className="h-5 w-44 rounded-full" />
            <Skeleton className="h-3 w-3/4 rounded-full" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[0, 1].map((i) => (
          <div key={i} className="card p-5 space-y-4">
            <div className="space-y-2.5">
              <div className="flex justify-between">
                <Skeleton className="h-5 w-20 rounded-full" />
                <Skeleton className="h-4 w-8 rounded-full" />
              </div>
              <Skeleton className="h-5 w-3/4 rounded-full" />
              <div className="flex gap-2">
                <Skeleton className="h-6 w-28 rounded-xl" />
                <Skeleton className="h-6 w-20 rounded-xl" />
                <Skeleton className="h-6 w-24 rounded-xl" />
              </div>
            </div>
            <div className="pt-2 border-t border-white/5 flex items-center gap-2">
              <Skeleton className="h-10 flex-1 rounded-full" />
              <Skeleton className="w-9 h-9 rounded-full" />
              <Skeleton className="w-9 h-9 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** PromoGenerator list skeleton */
export function PromoListSkeleton({ count = 4 }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3" aria-busy="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="card p-4 space-y-3">
          <div className="flex items-start justify-between">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Skeleton className="h-5 w-28 rounded-full" />
                <Skeleton className="w-7 h-7 rounded-full" />
              </div>
              <Skeleton className="h-5 w-24 rounded-full" />
            </div>
            <div className="space-y-1.5 flex flex-col items-end">
              <Skeleton className="h-3.5 w-14 rounded-full" />
              <Skeleton className="h-2.5 w-10 rounded-full" />
            </div>
          </div>
          <Skeleton className="h-1.5 w-full rounded-full" />
        </div>
      ))}
    </div>
  );
}

/** UserList table rows skeleton */
export function UsersTableSkeleton({ rows = 5 }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, i) => (
        <tr key={i}>
          <td className="px-6 py-4">
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-36 rounded-full" />
              <Skeleton className="h-3 w-20 rounded-full" />
            </div>
          </td>
          <td className="px-6 py-4">
            <Skeleton className="h-6 w-16 rounded-full" />
          </td>
          <td className="px-6 py-4">
            <Skeleton className="h-4 w-14 rounded-full" />
          </td>
          <td className="px-6 py-4">
            <Skeleton className="h-4 w-14 rounded-full" />
          </td>
          <td className="px-6 py-4">
            <Skeleton className="h-5 w-16 rounded-full" />
          </td>
          <td className="px-6 py-4">
            <div className="flex items-center justify-end gap-2">
              <Skeleton className="h-7 w-16 rounded-full" />
              <Skeleton className="h-7 w-16 rounded-full" />
              <Skeleton className="h-7 w-16 rounded-full" />
            </div>
          </td>
        </tr>
      ))}
    </>
  );
}

/** GroupsPage cards skeleton */
export function GroupsSkeleton({ count = 3 }) {
  return (
    <div className="space-y-4" aria-busy="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="card p-4 sm:p-5 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-3 flex-1">
              <Skeleton className="w-11 h-11 rounded-2xl shrink-0" />
              <div className="space-y-2 flex-1">
                <Skeleton className="h-4 w-48 rounded-full" />
                <div className="flex gap-3">
                  <Skeleton className="h-3 w-20 rounded-full" />
                  <Skeleton className="h-3 w-28 rounded-full" />
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Skeleton className="h-8 w-36 rounded-full" />
              <Skeleton className="h-8 w-24 rounded-full" />
              <Skeleton className="w-8 h-8 rounded-full" />
            </div>
          </div>
          <Skeleton className="h-8 w-full rounded-xl" />
        </div>
      ))}
    </div>
  );
}

/** TeacherManager cards skeleton */
export function TeachersSkeleton({ count = 4 }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-busy="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="card p-5 space-y-4">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <Skeleton className="w-12 h-12 rounded-2xl shrink-0" />
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-36 rounded-full" />
                <Skeleton className="h-3 w-24 rounded-full" />
              </div>
            </div>
            <Skeleton className="w-8 h-8 rounded-full" />
          </div>
          <div className="pt-2 border-t border-white/5 flex items-center justify-between">
            <Skeleton className="h-6 w-24 rounded-full" />
            <div className="flex gap-1.5">
              <Skeleton className="h-5 w-12 rounded-full" />
              <Skeleton className="h-5 w-12 rounded-full" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** SupportSettings contact cards skeleton */
export function SupportSettingsSkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-5" aria-busy="true">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="card p-5 space-y-4">
          <div className="flex items-center gap-3">
            <Skeleton className="w-11 h-11 rounded-2xl shrink-0" />
            <div className="space-y-1.5 flex-1">
              <Skeleton className="h-4 w-32 rounded-full" />
              <Skeleton className="h-3 w-40 rounded-full" />
            </div>
          </div>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Skeleton className="h-3 w-36 rounded-full" />
              <Skeleton className="h-10 w-full rounded-full" />
            </div>
            <div className="space-y-1.5">
              <Skeleton className="h-3 w-28 rounded-full" />
              <Skeleton className="h-10 w-full rounded-full" />
            </div>
          </div>
          <Skeleton className="h-2.5 w-44 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/** VideoCheckpointStudio checkpoints skeleton */
export function CheckpointsSkeleton({ count = 2 }) {
  return (
    <div className="space-y-4" aria-busy="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="card p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/5">
            <Skeleton className="h-5 w-24 rounded-full" />
            <Skeleton className="w-8 h-8 rounded-full" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-10 w-full rounded-full" />
            <Skeleton className="h-10 w-full rounded-full" />
          </div>
          <Skeleton className="h-20 w-full rounded-[22px]" />
          <div className="space-y-2">
            {[0, 1, 2, 3].map((j) => (
              <Skeleton key={j} className="h-9 w-full rounded-full" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
