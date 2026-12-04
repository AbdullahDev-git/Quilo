"use client"
import { fetchWithCsrf } from "@/lib/api"
import { toast } from "@/components/toast"

import * as React from "react"

interface Plan {
  id: string
  name: string
  price: number
  interval: string
  features: string[]
  popular?: boolean
  variantId: number
}

interface Subscription {
  plan: string
  status: string
  isPaid: boolean
  currentPeriodEnd?: string
  lemonSqueezyId?: string
  seats?: { used: number; limit: number; plan: string }
}

export default function BillingPage() {
  const [subscription, setSubscription] = React.useState<Subscription | null>(null)
  const [plans, setPlans] = React.useState<Plan[]>([])
  const [loading, setLoading] = React.useState(true)
  const [processing, setProcessing] = React.useState<string | null>(null)

  React.useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    try {
      const [subRes, plansRes] = await Promise.all([
        fetchWithCsrf("/api/billing/subscription"),
        fetchWithCsrf("/api/billing/products"),
      ])

      if (subRes.ok) {
        const subData = await subRes.json()
        setSubscription(subData)
      }

      if (plansRes.ok) {
        const plansData = await plansRes.json()
        // Lemon Squeezy returns products with variants
        const formattedPlans: Plan[] = []
        if (plansData.data) {
          for (const product of plansData.data) {
            if (product.attributes?.status === "active") {
              for (const variant of product.attributes?.variants || []) {
                if (variant.attributes?.status === "active") {
                  formattedPlans.push({
                    id: `${product.id}-${variant.id}`,
                    name: product.attributes?.name || "Plan",
                    price: variant.attributes?.price || 0,
                    interval: variant.attributes?.interval || "month",
                    features: product.attributes?.description ? [product.attributes.description] : [],
                    popular: product.attributes?.name?.toLowerCase().includes("pro"),
                    variantId: variant.id,
                  })
                }
              }
            }
          }
        }
        setPlans(formattedPlans)
      }
    } catch (err) {
      console.error("Failed to fetch billing data:", err)
    } finally {
      setLoading(false)
    }
  }

  const handleSubscribe = async (variantId: number) => {
    setProcessing("subscribe")
    try {
      const res = await fetchWithCsrf("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ variantId }),
      })
      const data = await res.json()
      if (res.ok && data.url) {
        window.location.href = data.url
      } else {
        toast(data.error || "Failed to create checkout", "error")
      }
    } catch (err) {
      console.error("Checkout failed:", err)
      toast("Failed to create checkout", "error")
    } finally {
      setProcessing(null)
    }
  }

  const handleCancel = async () => {
    if (!subscription?.lemonSqueezyId) return
    if (!confirm("Cancel your subscription? You'll lose access at the end of the billing period.")) return

    setProcessing("cancel")
    try {
      const res = await fetchWithCsrf("/api/billing/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscriptionId: subscription.lemonSqueezyId }),
      })
      const data = await res.json()
      if (res.ok) {
        toast("Subscription cancelled")
        fetchData()
      } else {
        toast(data.error || "Failed to cancel subscription", "error")
      }
    } catch (err) {
      console.error("Cancel failed:", err)
      toast("Failed to cancel subscription", "error")
    } finally {
      setProcessing(null)
    }
  }

  const formatPrice = (price: number) => {
    return `$${(price / 100).toFixed(0)}`
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    )
  }

  const currentPlan = subscription?.plan || "Free"
  const isPaid = subscription?.isPaid || false
  const nextBilling = subscription?.currentPeriodEnd ? new Date(subscription.currentPeriodEnd).toLocaleDateString() : "N/A"

  return (
    <>
      <div className="mb-8">
        <h2 className="text-[32px] font-semibold text-foreground tracking-tight">Billing</h2>
        <p className="text-body-md text-on-surface-variant">Manage your subscription and payment methods.</p>
      </div>

      <div className="bg-card p-6 rounded-xl border border-border shadow-sm mb-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-[#e2dfff] rounded-lg">
              <span className="material-symbols-outlined text-primary">credit_card</span>
            </div>
            <div>
              <p className="font-semibold text-foreground">{currentPlan} Plan</p>
              <p className="text-body-sm text-muted-foreground">
                {isPaid ? `$${subscription?.plan?.toLowerCase().includes("pro") ? "79" : "29"}/month · Next billing: ${nextBilling}` : "Free plan"}
              </p>
            </div>
          </div>
          {isPaid && subscription?.status !== "cancelled" && (
            <button
              onClick={handleCancel}
              disabled={processing === "cancel"}
              className="px-5 py-2 border border-destructive text-destructive rounded-lg text-body-sm font-medium hover:bg-[#ffdad6] transition-all"
            >
              {processing === "cancel" ? "Cancelling..." : "Cancel Subscription"}
            </button>
          )}
        </div>
      </div>

      {plans.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <span className="material-symbols-outlined text-[48px]">credit_card</span>
          <p className="text-body-md mt-2">Unable to load plans</p>
          <p className="text-body-sm mt-1">Lemon Squeezy not configured or no active products</p>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-3">
          {plans.map((plan) => (
            <div key={plan.id} className={`bg-card rounded-xl border shadow-sm p-6 ${plan.popular ? "border-[#1f108e] ring-1 ring-[#1f108e]" : "border-border"}`}>
              {plan.popular && (
                <span className="inline-block px-3 py-0.5 bg-[#1f108e] text-white text-[11px] font-bold uppercase tracking-tight rounded-full mb-4">
                  Most Popular
                </span>
              )}
              <h3 className="text-[18px] font-semibold text-foreground">{plan.name}</h3>
              <div className="flex items-baseline gap-1 mt-2 mb-6">
                <span className="text-[32px] font-bold text-foreground">{formatPrice(plan.price)}</span>
                <span className="text-body-md text-muted-foreground">/{plan.interval}</span>
              </div>
              <div className="border-t border-border/50 pt-4 space-y-3 mb-6">
                {plan.features.map((f) => (
                  <div key={f} className="flex items-center gap-2 text-body-sm">
                    <span className="material-symbols-outlined text-[18px] text-secondary">check</span>
                    {f}
                  </div>
                ))}
              </div>
              <button
                onClick={() => handleSubscribe(plan.variantId)}
                disabled={processing === `subscribe-${plan.variantId}` || (isPaid && subscription?.plan === plan.name)}
                className={`w-full py-2.5 rounded-lg text-body-md font-bold transition-all ${
                  plan.popular
                    ? "bg-[#1f108e] text-white shadow-md hover:opacity-90 disabled:opacity-50"
                    : "border border-border text-foreground hover:bg-surface-container-low disabled:opacity-50"
                }`}>
                {processing === `subscribe-${plan.variantId}`
                  ? "Redirecting..."
                  : isPaid && subscription?.plan === plan.name
                  ? "Current Plan"
                  : "Subscribe"}
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
