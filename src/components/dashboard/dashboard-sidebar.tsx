"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Clapperboard, Coins, PanelLeftClose, PanelLeftOpen } from "lucide-react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { UserProfile } from "@/components/dashboard/user-profile"
import { navSections } from "@/lib/navigation"
import { currentUser } from "@/lib/mock-data"

interface DashboardSidebarProps {
  collapsed?: boolean
  onToggleCollapse?: () => void
  onNavigate?: () => void
}

function isItemActive(pathname: string, href: string) {
  if (href === "/dashboard") {
    return pathname === "/dashboard"
  }

  return pathname === href || pathname.startsWith(`${href}/`)
}

function SidebarCredits({ collapsed }: { collapsed: boolean }) {
  if (collapsed) {
    return (
      <Link
        href="/dashboard/usage"
        title="450 available credits"
        className="flex flex-col items-center gap-1 rounded-lg border border-indigo-100 bg-indigo-50/70 p-2 text-indigo-700 transition-colors hover:bg-indigo-100"
      >
        <Coins className="size-4" />
        <span className="text-[10px] font-semibold">450</span>
      </Link>
    )
  }

  return (
    <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3">
      <div className="flex items-center justify-between text-xs font-medium text-indigo-900">
        <span>Available credits</span>
        <span className="font-semibold">450</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-indigo-100">
        <div className="h-full w-3/4 rounded-full bg-indigo-600" />
      </div>
      <div className="mt-2 flex items-center justify-between text-[11px] text-indigo-700/80">
        <span>{currentUser.plan}</span>
        <Link
          href="/dashboard/usage"
          className="font-medium text-indigo-700 transition-colors hover:text-indigo-900"
        >
          Manage
        </Link>
      </div>
    </div>
  )
}

export function DashboardSidebar({
  collapsed = false,
  onToggleCollapse,
  onNavigate,
}: DashboardSidebarProps) {
  const pathname = usePathname()
  const canCollapse = Boolean(onToggleCollapse)

  return (
    <div className="flex h-full flex-col bg-white">
      <div
        className={cn(
          "flex h-16 shrink-0 items-center border-b border-border/80",
          collapsed ? "justify-center px-2" : "justify-between gap-2 px-4"
        )}
      >
        <Link
          href="/dashboard"
          onClick={onNavigate}
          className="flex min-w-0 items-center gap-2.5"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm shadow-indigo-600/30">
            <Clapperboard className="size-[18px]" />
          </span>
          {!collapsed ? (
            <span className="flex min-w-0 flex-col leading-none">
              <span className="truncate text-[15px] font-semibold tracking-tight text-foreground">
                MotionFlow AI
              </span>
              <span className="mt-1 text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                AI Studio
              </span>
            </span>
          ) : null}
        </Link>
        {!collapsed && canCollapse ? (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onToggleCollapse}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="text-muted-foreground"
          >
            <PanelLeftClose className="size-4" />
          </Button>
        ) : null}
      </div>

      {collapsed && canCollapse ? (
        <div className="shrink-0 border-b border-border/80 p-2">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="w-full text-muted-foreground"
          >
            <PanelLeftOpen className="size-4" />
          </Button>
        </div>
      ) : null}

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5 no-scrollbar">
        {navSections.map((section) => (
          <div key={section.label}>
            {!collapsed ? (
              <p className="mb-2 px-2 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground/80 uppercase">
                {section.label}
              </p>
            ) : null}
            <ul className="space-y-1">
              {section.items.map((item) => {
                const active = isItemActive(pathname, item.href)
                const Icon = item.icon

                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      title={collapsed ? item.title : undefined}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group flex items-center gap-3 rounded-lg text-sm font-medium transition-colors",
                        collapsed ? "justify-center px-0 py-2.5" : "px-2.5 py-2",
                        active
                          ? "bg-indigo-50 text-indigo-700"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      )}
                    >
                      <Icon
                        className={cn(
                          "size-[18px] shrink-0 transition-colors",
                          active
                            ? "text-indigo-600"
                            : "text-muted-foreground/90 group-hover:text-foreground"
                        )}
                      />
                      {!collapsed ? (
                        <>
                          <span className="truncate">{item.title}</span>
                          {active ? (
                            <span className="ml-auto size-1.5 shrink-0 rounded-full bg-indigo-600" />
                          ) : null}
                        </>
                      ) : null}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div
        className={cn(
          "shrink-0 border-t border-border/80",
          collapsed ? "space-y-2 p-2" : "space-y-3 p-3"
        )}
      >
        <SidebarCredits collapsed={collapsed} />
        <UserProfile collapsed={collapsed} />
      </div>
    </div>
  )
}
