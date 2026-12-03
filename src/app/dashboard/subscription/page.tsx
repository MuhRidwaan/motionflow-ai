import type { Metadata } from "next"
import { CreditCard } from "lucide-react"

import { PagePlaceholder } from "@/components/dashboard/page-placeholder"

export const metadata: Metadata = {
  title: "Subscription",
}

export default function SubscriptionPage() {
  return (
    <PagePlaceholder
      title="Subscription"
      description="Review your plan, manage billing details, and unlock more rendering capacity."
      icon={CreditCard}
    />
  )
}
