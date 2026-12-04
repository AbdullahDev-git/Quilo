"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { useAuth } from "@/lib/auth-context"
import { fetchWithCsrf } from "@/lib/api"

interface Store {
  id: string
  name: string
  domain: string
  platform: string
  status: string
  createdAt?: string
}

const platformMeta: Record<string, { label: string; icon: string; bg: string; color: string }> = {
  shopify: { label: "Shopify", icon: "storefront", bg: "bg-[#e2dfff]", color: "text-[#1f108e]" },
  woocommerce: { label: "WooCommerce", icon: "shopping_cart", bg: "bg-[#62fae3]/30", color: "text-[#006b5f]" },
  custom: { label: "Custom", icon: "language", bg: "bg-[#e5eeff]", color: "text-[#1f108e]" },
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() || "")
    .join("")
}

function statusMeta(status: string) {
  if (status === "active") {
    return { label: "Connected", className: "bg-[#62fae3]/25 text-[#006b5f]" }
  }
  if (status === "error") {
    return { label: "Reconnect required", className: "bg-[#ffdbcc] text-[#752c00]" }
  }
  return { label: status || "Pending", className: "bg-[#e5eeff] text-[#1f108e]" }
}

export default function SelectStorePage() {
  const router = useRouter()
  const { user, logout } = useAuth()
  const [stores, setStores] = React.useState<Store[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [connectingId, setConnectingId] = React.useState<string | null>(null)
  const [seeding, setSeeding] = React.useState(false)
  const [from, setFrom] = React.useState<string | null>(null)

  React.useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("from")
    if (requested && requested.startsWith("/") && !requested.startsWith("//") && !requested.startsWith("/login") && !requested.startsWith("/select-store")) {
      setFrom(requested)
    }
  }, [])

  const dashboardHref = from || "/dashboard"

  const loadStores = React.useCallback(async () => {
    setError(null)
    try {
      const res = await fetch("/api/stores", { cache: "no-store", credentials: "include" })
      if (res.status === 401) {
        router.replace("/login?from=/select-store")
        return
      }
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        throw new Error(data?.error || "Could not load your stores")
      }
      setStores(Array.isArray(data) ? data : [])
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your stores")
    } finally {
      setLoading(false)
    }
  }, [router])

  React.useEffect(() => {
    loadStores()
  }, [loadStores])

  const handleConnect = async (store: Store) => {
    setConnectingId(store.id)
    try {
      const res = await fetchWithCsrf(`/api/stores/${store.id}/connect`, { method: "POST" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data?.error || "Could not connect this store")
      }
      if (typeof window !== "undefined") {
        window.localStorage.setItem("quilo:active-store", store.id)
      }
      toast.success(`${store.name} connected`)
      router.push(dashboardHref)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not connect this store")
      setConnectingId(null)
    }
  }

  const handleLoadSampleData = async () => {
    setSeeding(true)
    try {
      const res = await fetchWithCsrf("/api/demo/seed", { method: "POST" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data?.error || "Could not load sample data")
      }
      toast.success("Sample stores loaded")
      setLoading(true)
      await loadStores()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load sample data")
    } finally {
      setSeeding(false)
    }
  }

  const handleLogout = async () => {
    await logout()
    router.push("/login")
  }

  return (
    <div className="min-h-screen bg-[#f8f9ff] py-10 px-4">
      <main className="w-full max-w-[760px] mx-auto">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-[#1f108e] rounded-xl flex items-center justify-center shadow-lg">
              <span className="material-symbols-outlined text-white text-[26px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                rocket_launch
              </span>
            </div>
            <div>
              <h1 className="text-[24px] font-black text-[#0b1c30] leading-tight tracking-tight">Quilo</h1>
              <p className="text-[10px] text-muted-foreground tracking-widest uppercase">Select a store</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 px-3 py-2 text-[12px] font-semibold text-muted-foreground hover:text-[#1f108e] hover:bg-[#e5eeff] rounded-lg transition-all"
          >
            <span className="material-symbols-outlined text-[18px]">logout</span>
            Sign out
          </button>
        </div>

        <section className="bg-white border border-[#c8c4d5] rounded-xl p-6 sm:p-8 shadow-sm">
          <header className="mb-6">
            <h2 className="text-[22px] font-semibold text-[#0b1c30] tracking-tight">Choose a store to continue</h2>
            <p className="text-body-md text-on-surface-variant mt-1">
              {user?.email ? (
                <>
                  Stores linked to <span className="font-semibold text-[#0b1c30]">{user.email}</span>
                </>
              ) : (
                "Stores linked to your account"
              )}
            </p>
          </header>

          {loading && (
            <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#1f108e]" />
              <p className="text-body-sm">Loading your stores...</p>
            </div>
          )}

          {!loading && error && (
            <div className="text-center py-12">
              <span className="material-symbols-outlined text-[44px] text-muted-foreground">error</span>
              <p className="text-body-md font-medium text-[#0b1c30] mt-2">Could not load your stores</p>
              <p className="text-body-sm text-muted-foreground mt-1">{error}</p>
              <button
                onClick={() => {
                  setLoading(true)
                  loadStores()
                }}
                className="mt-4 px-4 py-2 rounded-lg bg-[#1f108e] text-white text-[12px] font-bold hover:opacity-90 transition-all"
              >
                Try again
              </button>
            </div>
          )}

          {!loading && !error && stores.length === 0 && (
            <div className="text-center py-12 border-2 border-dashed border-[#c8c4d5] rounded-xl">
              <div className="w-14 h-14 mx-auto rounded-full bg-[#e5eeff] flex items-center justify-center mb-3">
                <span className="material-symbols-outlined text-[28px] text-[#1f108e]">storefront</span>
              </div>
              <p className="text-body-md font-semibold text-[#0b1c30]">No stores linked to this email yet</p>
              <p className="text-body-sm text-muted-foreground mt-1 max-w-sm mx-auto">
                Connect your first store to start automating returns, or load sample data to explore the demo.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mt-5">
                <Link
                  href="/onboarding"
                  className="px-4 py-2.5 rounded-lg bg-[#1f108e] text-white text-[12px] font-bold hover:opacity-90 transition-all active:scale-[0.98]"
                >
                  Connect a store
                </Link>
                <button
                  onClick={handleLoadSampleData}
                  disabled={seeding}
                  className="px-4 py-2.5 rounded-lg border border-[#c8c4d5] text-[#0b1c30] text-[12px] font-bold hover:bg-[#f8f9ff] transition-all disabled:opacity-50"
                >
                  {seeding ? "Loading..." : "Load sample data"}
                </button>
              </div>
            </div>
          )}

          {!loading && !error && stores.length > 0 && (
            <ul className="space-y-3">
              {stores.map((store) => {
                const platform = platformMeta[store.platform] || platformMeta.custom
                const status = statusMeta(store.status)
                const isConnecting = connectingId === store.id
                return (
                  <li
                    key={store.id}
                    className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-xl border border-[#c8c4d5] bg-white hover:border-[#1f108e]/40 hover:shadow-sm transition-all"
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className={`w-12 h-12 rounded-xl ${platform.bg} ${platform.color} flex items-center justify-center shrink-0`}>
                        <span className="text-[16px] font-black">{initials(store.name) || "S"}</span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[15px] font-semibold text-[#0b1c30] truncate">{store.name}</p>
                        <p className="text-[12px] text-muted-foreground truncate">{store.domain}</p>
                        <div className="flex items-center gap-2 mt-1.5">
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                            <span className="material-symbols-outlined text-[13px]">{platform.icon}</span>
                            {platform.label}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${status.className}`}>{status.label}</span>
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => handleConnect(store)}
                      disabled={connectingId !== null}
                      className="w-full sm:w-auto shrink-0 px-6 py-2.5 rounded-lg bg-[#1f108e] text-white text-[12px] font-bold shadow-md hover:opacity-90 transition-all active:scale-[0.98] disabled:opacity-50"
                    >
                      {isConnecting ? "Connecting..." : "Connect"}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}

          {!loading && !error && stores.length > 0 && (
            <div className="mt-5 flex justify-center">
              <Link
                href={dashboardHref}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-[12px] font-semibold text-muted-foreground hover:text-[#1f108e] hover:bg-[#e5eeff] rounded-lg transition-all"
              >
                Continue to dashboard without changing store
                <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
              </Link>
            </div>
          )}
        </section>

        <p className="text-center text-body-sm text-muted-foreground mt-6">
          Wrong account?{" "}
          <button onClick={handleLogout} className="text-[#1f108e] font-semibold hover:underline">
            Sign in with a different email
          </button>
        </p>
      </main>
    </div>
  )
}
