"use client"

import type * as React from "react"
import { Drawer } from "@base-ui/react/drawer"
import { X } from "lucide-react"

import { cn } from "cn"

interface SheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children: React.ReactNode
  className?: string
}

function Sheet({
  open,
  onOpenChange,
  title,
  description = "Main navigation",
  children,
  className,
}: SheetProps) {
  return (
    <Drawer.Root
      open={open}
      onOpenChange={onOpenChange}
      swipeDirection="left"
    >
      <Drawer.Portal>
        <Drawer.Backdrop className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-[2px] transition-opacity duration-300 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Drawer.Viewport className="fixed inset-0 z-50 flex">
          <Drawer.Popup
            className={cn(
              "relative flex h-full w-[280px] max-w-[85vw] flex-col bg-white shadow-2xl shadow-slate-950/15 outline-none transition-transform duration-300 ease-out data-[ending-style]:-translate-x-full data-[starting-style]:-translate-x-full",
              className
            )}
          >
            <Drawer.Title className="sr-only">{title}</Drawer.Title>
            <Drawer.Description className="sr-only">
              {description}
            </Drawer.Description>
            <Drawer.Close
              aria-label="Close navigation"
              className="absolute top-4 right-3 z-10 flex size-8 items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/30"
            >
              <X className="size-4" />
            </Drawer.Close>
            <Drawer.Content className="flex h-full flex-col overflow-y-auto">
              {children}
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  )
}

export { Sheet }
