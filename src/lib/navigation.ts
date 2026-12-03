import type { LucideIcon } from "lucide-react"
import {
  CircleQuestionMark,
  Clapperboard,
  CreditCard,
  FolderKanban,
  Gauge,
  Images,
  LayoutDashboard,
  LayoutTemplate,
  Mic2,
  Music2,
  Settings2,
  Users,
} from "lucide-react"

export interface NavItem {
  title: string
  href: string
  icon: LucideIcon
}

export interface NavSection {
  label: string
  items: NavItem[]
}

export const navSections: NavSection[] = [
  {
    label: "Main",
    items: [
      { title: "Overview", href: "/dashboard", icon: LayoutDashboard },
      { title: "My Projects", href: "/dashboard/projects", icon: FolderKanban },
      { title: "Create Video", href: "/dashboard/create", icon: Clapperboard },
      { title: "Templates", href: "/dashboard/templates", icon: LayoutTemplate },
      { title: "Assets Library", href: "/dashboard/assets", icon: Images },
    ],
  },
  {
    label: "Workspace",
    items: [
      { title: "Characters", href: "/dashboard/characters", icon: Users },
      { title: "Voice Studio", href: "/dashboard/voice", icon: Mic2 },
      { title: "Music Library", href: "/dashboard/music", icon: Music2 },
    ],
  },
  {
    label: "Settings",
    items: [
      {
        title: "Subscription",
        href: "/dashboard/subscription",
        icon: CreditCard,
      },
      { title: "Usage & Credits", href: "/dashboard/usage", icon: Gauge },
      { title: "Settings", href: "/dashboard/settings", icon: Settings2 },
      {
        title: "Help Center",
        href: "/dashboard/help",
        icon: CircleQuestionMark,
      },
    ],
  },
]

export const routeLabels: Record<string, string> = {
  dashboard: "Dashboard",
  projects: "My Projects",
  scenes: "Scenes",
  media: "Media",
  create: "Create Video",
  templates: "Templates",
  assets: "Assets Library",
  characters: "Characters",
  voice: "Voice Studio",
  music: "Music Library",
  subscription: "Subscription",
  usage: "Usage & Credits",
  settings: "Settings",
  help: "Help Center",
}

export interface NotificationItem {
  id: string
  title: string
  description: string
  time: string
  icon: LucideIcon
  tone: "indigo" | "emerald" | "amber"
}

export const notifications: NotificationItem[] = [
  {
    id: "render-complete",
    title: "Your video is ready",
    description: "Why Is The Sky Blue? finished rendering.",
    time: "2m ago",
    icon: Clapperboard,
    tone: "emerald",
  },
  {
    id: "render-started",
    title: "Rendering started",
    description: "5 Amazing Facts About Space is being rendered.",
    time: "12m ago",
    icon: Gauge,
    tone: "amber",
  },
  {
    id: "credits",
    title: "Credits refreshed",
    description: "450 credits are available in your Pro plan.",
    time: "1d ago",
    icon: CreditCard,
    tone: "indigo",
  },
]
