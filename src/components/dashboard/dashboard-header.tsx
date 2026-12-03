"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  Bell,
  ChevronRight,
  Menu,
  Plus,
  Search,
  X,
} from "lucide-react"
import { cn } from "cn"

import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { UserProfile } from "@/components/dashboard/user-profile"
import { notifications, routeLabels } from "@/lib/navigation"

interface DashboardHeaderProps {
  onOpenMobileNav: () => void
}

interface Breadcrumb {
  label: string
  href: string
}

function getBreadcrumbs(pathname: string): Breadcrumb[] {
  const segments = pathname.split("/").filter(Boolean)
  const pageSegments = segments.slice(1)
  const breadcrumbs: Breadcrumb[] = []

  pageSegments.forEach((segment, index) => {
    // Skip dynamic project IDs so the trail stays human readable.
    if (index > 0 && pageSegments[index - 1] === "projects") {
      return
    }

    const isSceneId = index > 0 && pageSegments[index - 1] === "scenes"

    breadcrumbs.push({
      label: isSceneId
        ? "Scene Editor"
        : (routeLabels[segment] ??
          segment
            .replace(/-/g, " ")
            .replace(/^\w/, (char) => char.toUpperCase())),
      href: `/${segments.slice(0, index + 2).join("/")}`,
    })
  })

  return breadcrumbs
}

const notificationToneStyles = {
  indigo: "bg-indigo-50 text-indigo-600",
  emerald: "bg-emerald-50 text-emerald-600",
  amber: "bg-amber-50 text-amber-600",
} as const

export function DashboardHeader({ onOpenMobileNav }: DashboardHeaderProps) {
  const pathname = usePathname()
  const router = useRouter()
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const breadcrumbs = getBreadcrumbs(pathname)

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null
      const isTyping =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable

      const isShortcut =
        ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") ||
        (event.key === "/" && !isTyping)

      if (isShortcut) {
        event.preventDefault()

        if (window.matchMedia("(min-width: 768px)").matches) {
          searchRef.current?.focus()
        } else {
          setMobileSearchOpen(true)
        }
      }

      if (event.key === "Escape") {
        setMobileSearchOpen(false)
      }
    }

    window.addEventListener("keydown", onKeyDown)

    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  return (
    <header className="sticky top-0 z-30 border-b border-border/80 bg-white/85 backdrop-blur-md">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
        <Button
          variant="ghost"
          size="icon"
          onClick={onOpenMobileNav}
          aria-label="Open navigation"
          className="shrink-0 text-muted-foreground lg:hidden"
        >
          <Menu className="size-5" />
        </Button>

        <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
          <ol className="flex items-center gap-1.5 text-sm">
            {breadcrumbs.length === 0 ? (
              <li aria-current="page" className="font-medium text-foreground">
                Overview
              </li>
            ) : (
              <>
                <li className="hidden items-center gap-1.5 sm:flex">
                  <Link
                    href="/dashboard"
                    className="text-muted-foreground transition-colors hover:text-foreground"
                  >
                    Dashboard
                  </Link>
                  <ChevronRight className="size-3.5 text-muted-foreground/60" />
                </li>
                {breadcrumbs.map((crumb, index) => {
                  const isCurrent = index === breadcrumbs.length - 1

                  return (
                    <li
                      key={crumb.href}
                      className="flex min-w-0 items-center gap-1.5"
                    >
                      {isCurrent ? (
                        <span
                          aria-current="page"
                          className="truncate font-medium text-foreground"
                        >
                          {crumb.label}
                        </span>
                      ) : (
                        <>
                          <Link
                            href={crumb.href}
                            className="truncate text-muted-foreground transition-colors hover:text-foreground"
                          >
                            {crumb.label}
                          </Link>
                          <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/60" />
                        </>
                      )}
                    </li>
                  )
                })}
              </>
            )}
          </ol>
        </nav>

        <div className="flex shrink-0 items-center gap-1.5">
          <div className="relative hidden md:block">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={searchRef}
              type="search"
              aria-label="Search"
              placeholder="Search projects, templates..."
              className="h-9 w-52 border-transparent bg-muted/60 pr-12 pl-8 shadow-none focus-visible:bg-background lg:w-72"
            />
            <kbd className="pointer-events-none absolute top-1/2 right-2 hidden -translate-y-1/2 rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground lg:block">
              ⌘K
            </kbd>
          </div>

          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileSearchOpen((open) => !open)}
            aria-label={mobileSearchOpen ? "Close search" : "Open search"}
            aria-expanded={mobileSearchOpen}
            className="text-muted-foreground md:hidden"
          >
            {mobileSearchOpen ? (
              <X className="size-5" />
            ) : (
              <Search className="size-5" />
            )}
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Notifications"
              className={cn(
                buttonVariants({ variant: "ghost", size: "icon" }),
                "relative text-muted-foreground"
              )}
            >
              <Bell className="size-[18px]" />
              <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-indigo-600 ring-2 ring-white" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80 p-0">
              <div className="flex items-center justify-between gap-3 border-b border-border/80 px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Notifications
                  </p>
                  <p className="text-xs text-muted-foreground">
                    3 new updates in your studio
                  </p>
                </div>
                <Badge variant="indigo">3 new</Badge>
              </div>
              <div className="p-1.5">
                {notifications.map((notification) => {
                  const Icon = notification.icon

                  return (
                    <DropdownMenuItem
                      key={notification.id}
                      className="items-start gap-3 py-2.5"
                      onClick={() => router.push("/dashboard/projects")}
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg",
                          notificationToneStyles[notification.tone]
                        )}
                      >
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-foreground">
                          {notification.title}
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                          {notification.description}
                        </span>
                        <span className="mt-1 block text-[11px] text-muted-foreground/80">
                          {notification.time}
                        </span>
                      </span>
                    </DropdownMenuItem>
                  )
                })}
              </div>
              <div className="border-t border-border/80 p-1.5">
                <DropdownMenuItem
                  className="justify-center text-xs font-medium text-indigo-600"
                  onClick={() => router.push("/dashboard/projects")}
                >
                  View all notifications
                </DropdownMenuItem>
              </div>
            </DropdownMenuContent>
          </DropdownMenu>

          <div className="mx-1 hidden h-6 w-px bg-border sm:block" />

          <Link
            href="/dashboard/create"
            aria-label="Create new video"
            className={cn(
              buttonVariants({ size: "lg" }),
              "gap-1.5 px-3 shadow-sm shadow-indigo-600/20 sm:px-3.5"
            )}
          >
            <Plus className="size-4" />
            <span className="hidden sm:inline">Create New Video</span>
          </Link>

          <div className="ml-1">
            <UserProfile variant="header" />
          </div>
        </div>
      </div>

      {mobileSearchOpen ? (
        <div className="border-t border-border/80 bg-white p-3 md:hidden">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              autoFocus
              aria-label="Search"
              placeholder="Search projects, templates..."
              className="h-10 bg-muted/40 pl-9"
            />
          </div>
        </div>
      ) : null}
    </header>
  )
}
