"use client"

import * as React from "react"
import Link from "next/link"
import { toast } from "sonner"
import { fetchWithCsrf } from "@/lib/api"
import { formatMoney } from "@/lib/currency"

interface Store {
  id: string
  name: string
  domain: string
  status: string
}

interface OrderItem {
  id: number
  title: string
  quantity: number
  price: string
  sku: string
}

interface Order {
  id: string
  orderId: string
  orderNumber: string | null
  customerEmail: string | null
  customerName: string | null
  totalAmount: string
  currency: string
  status: string
  financialStatus: string | null
  returnReason: string | null
  returnStatus: string | null
  isFraud: string
  storeId: string | null
  lineItems: OrderItem[] | string | null
  createdAt: string
}

type StatusFilter = "all" | "pending" | "approved" | "flagged" | "rejected" | "refunded"

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All return statuses" },
  { value: "pending", label: "Pending review" },
  { value: "approved", label: "Approved" },
  { value: "flagged", label: "Flagged" },
  { value: "rejected", label: "Denied" },
  { value: "refunded", label: "Refunded" },
]

function isApproved(status: string | null) {
  const s = (status || "").toLowerCase()
  return s === "approved" || s === "auto_approved"
}

function statusBadge(status: string | null) {
  const s = (status || "pending").toLowerCase()
  if (s === "approved" || s === "auto_approved") {
    return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-[#62fae3]/25 text-[#006b5f]">Approved</span>
  }
  if (s === "flagged") {
    return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-[#ffdbcc] text-[#752c00]">Flagged</span>
  }
  if (s === "rejected" || s === "denied") {
    return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-[#ffdad6] text-[#93000a]">Denied</span>
  }
  return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-[#e5eeff] text-[#1f108e]">Pending</span>
}

function formatAge(value: string) {
  if (!value) return "—"
  const then = new Date(value).getTime()
  if (Number.isNaN(then)) return "—"
  const diff = Math.max(0, Date.now() - then)
  const minutes = Math.floor(diff / 60000)
  if (minutes < 60) return `${Math.max(1, minutes)}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d ago`
  const months = Math.floor(days / 30)
  return `${months}mo ago`
}

export default function ReturnsHubPage() {
  const [orders, setOrders] = React.useState<Order[]>([])
  const [stores, setStores] = React.useState<Store[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [search, setSearch] = React.useState("")
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("all")
  const [storeFilter, setStoreFilter] = React.useState("all")
  const [portalStoreId, setPortalStoreId] = React.useState("")
  const [origin, setOrigin] = React.useState("")
  const [updatingId, setUpdatingId] = React.useState<string | null>(null)
  const [copied, setCopied] = React.useState(false)

  const load = React.useCallback(async () => {
    setError(null)
    try {
      const [ordersRes, storesRes] = await Promise.all([
        fetchWithCsrf("/api/orders"),
        fetchWithCsrf("/api/stores"),
      ])
      if (!ordersRes.ok || !storesRes.ok) {
        throw new Error("Could not load returns data")
      }
      const [ordersData, storesData] = await Promise.all([ordersRes.json(), storesRes.json()])
      setOrders(Array.isArray(ordersData) ? ordersData : [])
      const storeList: Store[] = Array.isArray(storesData) ? storesData : []
      setStores(storeList)
      setPortalStoreId((current) => {
        if (current && storeList.some((s) => s.id === current)) return current
        const active = storeList.find((s) => s.status === "active")
        return active?.id || storeList[0]?.id || ""
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load returns data")
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    load()
  }, [load])

  React.useEffect(() => {
    setOrigin(window.location.origin)
  }, [])

  const returns = React.useMemo(() => orders.filter((o) => Boolean(o.returnReason)), [orders])

  const storeName = React.useCallback(
    (id: string | null) => stores.find((s) => s.id === id)?.name || "—",
    [stores]
  )

  const counts = React.useMemo(() => {
    return {
      pending: returns.filter((o) => (o.returnStatus || "pending").toLowerCase() === "pending").length,
      approved: returns.filter((o) => isApproved(o.returnStatus)).length,
      flagged: returns.filter((o) => (o.returnStatus || "").toLowerCase() === "flagged").length,
      refunded: returns.filter((o) => ["refunded", "partially_refunded"].includes((o.status || "").toLowerCase())).length,
    }
  }, [returns])

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    return returns.filter((o) => {
      if (storeFilter !== "all" && o.storeId !== storeFilter) return false
      const status = (o.returnStatus || "pending").toLowerCase()
      if (statusFilter === "pending" && status !== "pending") return false
      if (statusFilter === "approved" && !isApproved(o.returnStatus)) return false
      if (statusFilter === "flagged" && status !== "flagged") return false
      if (statusFilter === "rejected" && !["rejected", "denied"].includes(status)) return false
      if (statusFilter === "refunded" && !["refunded", "partially_refunded"].includes((o.status || "").toLowerCase())) return false
      if (!q) return true
      const haystack = [
        o.orderNumber,
        o.orderId,
        o.customerName,
        o.customerEmail,
        o.returnReason,
        storeName(o.storeId),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [returns, search, statusFilter, storeFilter, storeName])

  const portalStore = stores.find((s) => s.id === portalStoreId)
  const portalUrl = portalStoreId ? `${origin}/returns/${portalStoreId}` : ""

  const copyPortalLink = async () => {
    if (!portalUrl) return
    try {
      await navigator.clipboard.writeText(portalUrl)
      setCopied(true)
      toast.success("Portal link copied")
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error("Could not copy the link")
    }
  }

  const updateReturn = async (order: Order, action: "approve" | "deny" | "flag") => {
    setUpdatingId(order.id)
    const body =
      action === "approve"
        ? { returnStatus: "approved", status: "refunded" }
        : action === "deny"
        ? { returnStatus: "rejected" }
        : { returnStatus: "flagged" }

    try {
      const res = await fetchWithCsrf(`/api/orders/${order.id}/status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Could not update the return")
      setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, ...data } : o)))
      toast.success(
        action === "approve" ? "Return approved" : action === "deny" ? "Return denied" : "Return flagged"
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update the return")
    } finally {
      setUpdatingId(null)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="text-center py-16">
        <span className="material-symbols-outlined text-[48px] text-muted-foreground">error</span>
        <p className="text-body-md font-medium mt-2">Could not load Returns Hub</p>
        <p className="text-body-sm text-muted-foreground mt-1">{error}</p>
        <button
          onClick={() => {
            setLoading(true)
            load()
          }}
          className="mt-4 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-[12px] font-bold hover:opacity-90"
        >
          Try again
        </button>
      </div>
    )
  }

  return (
    <>
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-3 mb-2">
        <div>
          <h2 className="text-[32px] font-semibold text-foreground tracking-tight">Returns Hub</h2>
          <p className="text-body-md text-on-surface-variant">
            Review every return request, share the customer portal, and decide in one place.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => {
              setLoading(true)
              load()
            }}
            className="flex items-center gap-2 px-4 py-2 border border-border rounded-lg text-body-md font-medium bg-card shadow-sm hover:bg-surface-container-low transition-all"
          >
            <span className="material-symbols-outlined text-[20px]">refresh</span>
            Refresh
          </button>
          <Link
            href="/onboarding"
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-body-md font-bold shadow-md hover:opacity-90 transition-all"
          >
            <span className="material-symbols-outlined text-[20px]">add_business</span>
            Connect store
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Pending review", value: counts.pending, icon: "pending_actions", bg: "bg-[#e5eeff]", color: "text-[#1f108e]" },
          { label: "Approved", value: counts.approved, icon: "check_circle", bg: "bg-[#62fae3]/25", color: "text-[#006b5f]" },
          { label: "Flagged", value: counts.flagged, icon: "flag", bg: "bg-[#ffdbcc]", color: "text-[#752c00]" },
          { label: "Refunded", value: counts.refunded, icon: "payments", bg: "bg-[#e2dfff]", color: "text-[#1f108e]" },
        ].map((tile) => (
          <div key={tile.label} className="bg-card p-5 rounded-xl border border-border shadow-sm">
            <div className={`w-9 h-9 rounded-lg ${tile.bg} ${tile.color} flex items-center justify-center mb-3`}>
              <span className="material-symbols-outlined text-[20px]">{tile.icon}</span>
            </div>
            <p className="text-[24px] font-semibold text-foreground leading-none">{tile.value}</p>
            <p className="text-[12px] text-on-surface-variant mt-1.5">{tile.label}</p>
          </div>
        ))}
      </div>

      <div className="bg-gradient-to-r from-[#1f108e] to-[#3730a3] rounded-xl p-6 text-white shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center gap-5">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1">
              <span className="material-symbols-outlined text-[20px]">qr_code_2</span>
              <h3 className="text-[16px] font-semibold">Customer return portal</h3>
            </div>
            <p className="text-[12px] text-white/70 max-w-lg">
              Share this link with customers. Every submission is scored by your active rules and appears here instantly.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 lg:items-center w-full lg:w-auto">
            <select
              value={portalStoreId}
              onChange={(e) => setPortalStoreId(e.target.value)}
              className="px-3 py-2.5 rounded-lg bg-white/10 border border-white/20 text-white text-[12px] font-medium focus:outline-none focus:ring-2 focus:ring-white/40 min-w-[180px]"
            >
              {stores.length === 0 && <option value="">No stores yet</option>}
              {stores.map((store) => (
                <option key={store.id} value={store.id} className="text-foreground">
                  {store.name}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-2 flex-1">
              <input
                readOnly
                value={portalUrl || "Connect a store to get a portal link"}
                className="flex-1 px-3 py-2.5 rounded-lg bg-white/10 border border-white/20 text-[12px] text-white/90 truncate focus:outline-none"
              />
              <button
                onClick={copyPortalLink}
                disabled={!portalUrl}
                title="Copy portal link"
                className="p-2.5 rounded-lg bg-white/15 hover:bg-white/25 transition-colors disabled:opacity-40"
              >
                <span className="material-symbols-outlined text-[18px]">{copied ? "check" : "content_copy"}</span>
              </button>
              <a
                href={portalUrl || "#"}
                target="_blank"
                rel="noreferrer"
                aria-disabled={!portalUrl}
                onClick={(e) => {
                  if (!portalUrl) e.preventDefault()
                }}
                title="Open portal"
                className={`p-2.5 rounded-lg bg-white text-[#1f108e] hover:bg-white/90 transition-colors ${portalUrl ? "" : "opacity-40 pointer-events-none"}`}
              >
                <span className="material-symbols-outlined text-[18px]">open_in_new</span>
              </a>
            </div>
          </div>
        </div>
        {portalStore && (
          <p className="text-[11px] text-white/60 mt-3">
            {portalStore.name} · {portalStore.domain} · {portalStore.status === "active" ? "Live" : "Inactive"}
          </p>
        )}
      </div>

      <div className="bg-card rounded-xl border border-border shadow-sm">
        <div className="p-4 border-b border-border/60 flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-muted-foreground text-[20px]">search</span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order, customer, or reason..."
              className="w-full pl-10 pr-4 py-2.5 bg-surface-container-low border border-border rounded-lg text-body-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="px-3 py-2.5 bg-surface-container-low border border-border rounded-lg text-body-md text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            value={storeFilter}
            onChange={(e) => setStoreFilter(e.target.value)}
            className="px-3 py-2.5 bg-surface-container-low border border-border rounded-lg text-body-md text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            <option value="all">All stores</option>
            {stores.map((store) => (
              <option key={store.id} value={store.id}>
                {store.name}
              </option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="text-center py-14 px-6">
            <span className="material-symbols-outlined text-[44px] text-muted-foreground">assignment_return</span>
            <p className="text-body-md font-medium text-foreground mt-2">No return requests match these filters</p>
            <p className="text-body-sm text-muted-foreground mt-1">
              {returns.length === 0
                ? "New portal submissions will appear here automatically."
                : "Try clearing the search or choosing another status."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[900px]">
              <thead className="bg-surface-container-low border-b border-border">
                <tr>
                  {["Customer", "Order", "Store", "Reason", "Status", "Amount", "Age", "Actions"].map((header) => (
                    <th key={header} className="px-5 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider whitespace-nowrap">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filtered.map((order) => {
                  const busy = updatingId === order.id
                  const approved = isApproved(order.returnStatus)
                  const denied = ["rejected", "denied"].includes((order.returnStatus || "").toLowerCase())
                  const flagged = (order.returnStatus || "").toLowerCase() === "flagged"
                  return (
                    <tr key={order.id} className="hover:bg-surface-container-low/60 transition-colors">
                      <td className="px-5 py-4">
                        <p className="text-[13px] font-semibold text-foreground">{order.customerName || "Customer"}</p>
                        <p className="text-[11px] text-muted-foreground truncate max-w-[180px]">{order.customerEmail || "—"}</p>
                      </td>
                      <td className="px-5 py-4 text-[13px] font-semibold text-foreground whitespace-nowrap">
                        {order.orderNumber || order.orderId}
                      </td>
                      <td className="px-5 py-4 text-[12px] text-on-surface-variant whitespace-nowrap">{storeName(order.storeId)}</td>
                      <td className="px-5 py-4">
                        <p className="text-[12px] text-foreground max-w-[260px] line-clamp-2" title={order.returnReason || ""}>
                          {order.returnReason}
                        </p>
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">{statusBadge(order.returnStatus)}</td>
                      <td className="px-5 py-4 text-[13px] font-semibold text-foreground whitespace-nowrap">
                        {formatMoney(order.totalAmount, { currency: order.currency })}
                      </td>
                      <td className="px-5 py-4 text-[12px] text-muted-foreground whitespace-nowrap">{formatAge(order.createdAt)}</td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => updateReturn(order, "approve")}
                            disabled={busy || approved}
                            title="Approve return"
                            className="p-1.5 rounded-md text-[#006b5f] hover:bg-[#62fae3]/25 disabled:opacity-30 transition-colors"
                          >
                            <span className="material-symbols-outlined text-[19px]">check_circle</span>
                          </button>
                          <button
                            onClick={() => updateReturn(order, "deny")}
                            disabled={busy || denied}
                            title="Deny return"
                            className="p-1.5 rounded-md text-[#93000a] hover:bg-[#ffdad6]/60 disabled:opacity-30 transition-colors"
                          >
                            <span className="material-symbols-outlined text-[19px]">cancel</span>
                          </button>
                          <button
                            onClick={() => updateReturn(order, "flag")}
                            disabled={busy || flagged}
                            title="Flag for review"
                            className="p-1.5 rounded-md text-[#752c00] hover:bg-[#ffdbcc]/60 disabled:opacity-30 transition-colors"
                          >
                            <span className="material-symbols-outlined text-[19px]">flag</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="px-5 py-3 border-t border-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span>
            Showing {filtered.length} of {returns.length} return requests
          </span>
          <span>Approve · Deny · Flag update the order instantly</span>
        </div>
      </div>
    </>
  )
}
