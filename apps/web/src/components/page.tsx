import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"

import { Wordmark } from "@/components/logo"

const headerLink =
  "flex items-center self-stretch px-4 md:px-6 has-hover:hover:bg-border active:bg-border data-[status=active]:text-foreground"
const footerLink = "has-hover:hover:text-foreground active:text-foreground"

/** Header, a centered column and the footer. */
export function Page({ nav, children }: { nav?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b border-dashed">
        <div className="mx-auto flex h-12 max-w-5xl items-center justify-between border-dashed lg:border-x">
          <Link to="/" className={headerLink}>
            <Wordmark />
          </Link>
          {nav}
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col border-dashed px-4 pt-4 pb-6 md:px-6 md:pt-6 md:pb-8 lg:border-x">
        {children}
      </main>
      <footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t border-dashed px-4 py-6 text-sm text-muted-foreground">
        <span>Unofficial demo. Audio never leaves your device.</span>
        <a href="https://huggingface.co/TelegramMessenger/TinyASR" target="_blank" rel="noreferrer" className={footerLink}>
          Models
        </a>
        <a href="https://github.com/yekta/tinyasr-demo" target="_blank" rel="noreferrer" className={footerLink}>
          Source
        </a>
      </footer>
    </div>
  )
}

export function LanguagesLink() {
  return (
    <Link
      to="/languages"
      className={`${headerLink} text-sm text-muted-foreground has-hover:hover:text-foreground active:text-foreground`}
    >
      Languages
    </Link>
  )
}

export function PageTitle({ title, description }: { title: string; description: ReactNode }) {
  return (
    <div className="space-y-1">
      <h1 className="font-heading text-xl font-medium tracking-tight">{title}</h1>
      <p className="max-w-2xl text-base text-muted-foreground">{description}</p>
    </div>
  )
}
