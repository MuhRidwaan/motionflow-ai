"use client"

import { useRouter } from "next/navigation"
import {
  ChevronsUpDown,
  CreditCard,
  Gauge,
  LogOut,
  Settings2,
  User,
} from "lucide-react"
import { cn } from "cn"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { currentUser } from "@/lib/mock-data"

interface UserProfileProps {
  collapsed?: boolean
  variant?: "sidebar" | "header"
}

function UserMenuItems() {
  const router = useRouter()

  return (
    <>
      <DropdownMenuLabel className="normal-case">
        <span className="block text-sm font-semibold text-foreground">
          {currentUser.name}
        </span>
        <span className="block text-xs font-normal text-muted-foreground">
          {currentUser.email}
        </span>
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={() => router.push("/dashboard/settings")}>
        <User />
        Profile
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => router.push("/dashboard/subscription")}>
        <CreditCard />
        Billing &amp; plan
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => router.push("/dashboard/usage")}>
        <Gauge />
        Usage &amp; credits
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => router.push("/dashboard/settings")}>
        <Settings2 />
        Account settings
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={() => router.push("/")}>
        <LogOut />
        Log out
      </DropdownMenuItem>
    </>
  )
}

function UserProfile({ collapsed = false, variant = "sidebar" }: UserProfileProps) {
  const isHeader = variant === "header"

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Open user menu"
        className={cn(
          "flex w-full items-center gap-3 rounded-lg text-left outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/25",
          isHeader ? "w-auto rounded-full p-0 hover:bg-transparent" : "p-2",
          collapsed && !isHeader && "justify-center p-1.5"
        )}
      >
        <Avatar className={cn("size-9", isHeader && "size-8")}>
          <AvatarFallback className="bg-indigo-600 text-[11px] font-semibold text-white">
            {currentUser.initials}
          </AvatarFallback>
        </Avatar>
        {!isHeader && !collapsed ? (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-foreground">
                {currentUser.name}
              </span>
              <span className="block truncate text-[11px] text-muted-foreground">
                {currentUser.plan}
              </span>
            </span>
            <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
          </>
        ) : null}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className="w-64"
        side={isHeader ? "bottom" : "top"}
        align={isHeader ? "end" : "start"}
      >
        <UserMenuItems />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export { UserProfile }
