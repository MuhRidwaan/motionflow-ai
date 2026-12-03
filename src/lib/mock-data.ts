import type { LucideIcon } from "lucide-react"
import {
  BookOpen,
  Brain,
  Clapperboard,
  CloudSun,
  Coins,
  Cpu,
  FolderKanban,
  GraduationCap,
  Laugh,
  LoaderCircle,
  Palette,
  Presentation,
  Rocket,
  Smartphone,
  Sparkles,
} from "lucide-react"

export interface CurrentUser {
  name: string
  email: string
  plan: string
  initials: string
}

export const currentUser: CurrentUser = {
  name: "Alex Creator",
  email: "alex@motionflow.ai",
  plan: "Pro plan",
  initials: "AC",
}

export type StatAccent = "indigo" | "violet" | "amber" | "emerald"

export interface StatItem {
  id: string
  label: string
  value: number
  icon: LucideIcon
  accent: StatAccent
  metaValue: string
  metaLabel: string
  progress?: number
  sparkline?: number[]
}

export const stats: StatItem[] = [
  {
    id: "projects",
    label: "Total Projects",
    value: 24,
    icon: FolderKanban,
    accent: "indigo",
    metaValue: "+4",
    metaLabel: "vs. last month",
    sparkline: [8, 11, 10, 14, 13, 18, 24],
  },
  {
    id: "videos",
    label: "Videos Generated",
    value: 18,
    icon: Clapperboard,
    accent: "violet",
    metaValue: "+6",
    metaLabel: "this week",
    sparkline: [4, 6, 5, 9, 11, 10, 18],
  },
  {
    id: "rendering",
    label: "Rendering Jobs",
    value: 2,
    icon: LoaderCircle,
    accent: "amber",
    metaValue: "1",
    metaLabel: "queued · 1 rendering",
    progress: 65,
  },
  {
    id: "credits",
    label: "Available Credits",
    value: 450,
    icon: Coins,
    accent: "emerald",
    metaValue: "75%",
    metaLabel: "of 600 plan credits",
    progress: 75,
  },
]

export type ActionAccent = "indigo" | "violet" | "sky" | "amber"

export interface QuickAction {
  id: string
  title: string
  description: string
  href: string
  icon: LucideIcon
  accent: ActionAccent
}

export const quickActions: QuickAction[] = [
  {
    id: "animation",
    title: "Create Animation",
    description: "Turn a prompt into a polished motion scene.",
    href: "/dashboard/create?type=animation",
    icon: Sparkles,
    accent: "indigo",
  },
  {
    id: "story",
    title: "Generate Story",
    description: "Draft a script and storyboard from one idea.",
    href: "/dashboard/create?type=story",
    icon: BookOpen,
    accent: "violet",
  },
  {
    id: "explainer",
    title: "Create Explainer Video",
    description: "Explain complex topics with clear visuals.",
    href: "/dashboard/create?type=explainer",
    icon: Presentation,
    accent: "sky",
  },
  {
    id: "shorts",
    title: "Generate Shorts",
    description: "Cut bite-sized vertical clips in seconds.",
    href: "/dashboard/create?type=shorts",
    icon: Smartphone,
    accent: "amber",
  },
]

export type ProjectStatus = "completed" | "processing" | "draft"

export interface Project {
  id: string
  title: string
  duration: string
  updatedAt: string
  status: ProjectStatus
  icon: LucideIcon
  gradient: string
}

export const projects: Project[] = [
  {
    id: "sky-blue",
    title: "Why Is The Sky Blue?",
    duration: "01:24",
    updatedAt: "2 hours ago",
    status: "completed",
    icon: CloudSun,
    gradient: "from-sky-400 to-blue-600",
  },
  {
    id: "space-facts",
    title: "5 Amazing Facts About Space",
    duration: "00:58",
    updatedAt: "Yesterday",
    status: "processing",
    icon: Rocket,
    gradient: "from-violet-500 to-indigo-600",
  },
  {
    id: "ai-history",
    title: "The History of Artificial Intelligence",
    duration: "03:12",
    updatedAt: "3 days ago",
    status: "completed",
    icon: Cpu,
    gradient: "from-slate-600 to-slate-900",
  },
  {
    id: "human-brain",
    title: "How Does The Human Brain Work?",
    duration: "02:05",
    updatedAt: "Last week",
    status: "draft",
    icon: Brain,
    gradient: "from-rose-400 to-pink-600",
  },
]

export interface Template {
  id: string
  title: string
  category: string
  duration: string
  uses: string
  icon: LucideIcon
  gradient: string
}

export const templates: Template[] = [
  {
    id: "educational",
    title: "Educational Animation",
    category: "Education",
    duration: "1:30 min",
    uses: "2.4k uses",
    icon: GraduationCap,
    gradient: "from-blue-500 to-cyan-500",
  },
  {
    id: "storytelling",
    title: "Storytelling",
    category: "Narrative",
    duration: "2:00 min",
    uses: "1.8k uses",
    icon: BookOpen,
    gradient: "from-violet-500 to-fuchsia-500",
  },
  {
    id: "minimalist",
    title: "Minimalist Explainer",
    category: "Explainer",
    duration: "1:00 min",
    uses: "3.1k uses",
    icon: Palette,
    gradient: "from-slate-600 to-slate-900",
  },
  {
    id: "cartoon",
    title: "Cartoon Animation",
    category: "Cartoon",
    duration: "0:45 min",
    uses: "1.2k uses",
    icon: Laugh,
    gradient: "from-amber-400 to-orange-500",
  },
]
