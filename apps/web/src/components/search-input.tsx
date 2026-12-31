import { MagnifyingGlassIcon, XIcon } from "@phosphor-icons/react"
import { cn } from "cn"
import { useRef } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export function SearchInput({ value, onChange, placeholder = "Search", className }: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const hasValue = value !== ""
  const clear = () => {
    onChange("")
    input.current?.focus()
  }
  return (
    <div className={cn("relative w-full", className)}>
      <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={input}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || !hasValue) return
          event.preventDefault()
          clear()
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        className="pr-10 pl-8"
      />
      <div className="pointer-events-none absolute inset-y-0 right-0 flex w-9 overflow-hidden">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Clear search"
          data-has-value={hasValue || undefined}
          disabled={!hasValue}
          onClick={clear}
          className="pointer-events-auto translate-x-full text-muted-foreground data-has-value:translate-x-0"
        >
          <XIcon />
        </Button>
      </div>
    </div>
  )
}
