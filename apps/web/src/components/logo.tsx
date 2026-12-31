import { cn } from "cn"

export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" aria-hidden className={cn("size-4", className)}>
      <path fill="currentColor" d="M0 10h4v8H0zM6 4h4v20H6zM12 0h4v28h-4zM18 7h4v14h-4zM24 11h4v6h-4z" />
    </svg>
  )
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-mono text-base font-bold tracking-tight", className)}>
      <Mark />
      TinyASR
    </span>
  )
}
