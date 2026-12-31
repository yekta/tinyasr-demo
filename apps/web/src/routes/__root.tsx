import { Outlet, createRootRoute } from "@tanstack/react-router"

import { Page, PageTitle } from "@/components/page"
import { LinkButton } from "@/components/ui/button"

export const Route = createRootRoute({
  component: Outlet,
  notFoundComponent: () => (
    <Page>
      <div className="space-y-4">
        <PageTitle title="Page not found" description="There's nothing at this address." />
        <LinkButton to="/" variant="outline">
          Go Home
        </LinkButton>
      </div>
    </Page>
  ),
})
