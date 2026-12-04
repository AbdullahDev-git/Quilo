"use client"
import { fetchWithCsrf } from "@/lib/api"

import * as React from "react"
import { formatMoney } from "@/lib/currency"

interface ApprovalItem {
  id: string
  orderId: string
  customerName: string
  customerEmail: string
  item: string
  amount: string
  reason: string
  risk: string
  riskBg: string
  riskReasons?: string[]
  status: string
  date: string
  returnStatus: string
}

function lineItemsText(raw: unknown): string {
  const items: unknown[] = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
    ? (() => { try { return JSON.parse(raw) } catch { return [] } })()
    : []
  return items.map((i: any) => i?.title).filter(Boolean).join(", ") || "N/A"
}

function riskBadge(riskLevel: string) {
  const level = riskLevel || "low"
  const riskBg = level === "high"
    ? "bg-[#ffdad6] text-[#93000a] dark:bg-[#ffdad6]/20 dark:text-[#ffdad6]"
    : level === "medium"
    ? "bg-[#ffdbcc] text-[#7a3003] dark:bg-[#ffdbcc]/20 dark:text-[#ffdbcc]"
    : "bg-[#62fae3] text-[#007165] dark:bg-[#62fae3]/20 dark:text-[#62fae3]"
  return { risk: level.charAt(0).toUpperCase() + level.slice(1), riskBg }
}

export default function ApprovalQueuePage() {
  const [items, setItems] = React.useState<ApprovalItem[]>([])
  const [loading, setLoading] = React.useState(true)
  const [filter, setFilter] = React.useState<"all" | "fraud" | "pending">("all")

  const fetchApprovals = async () => {
    try {
      const res = await fetchWithCsrf(`/api/approvals?filter=${filter}`)
      if (res.ok) {
        const data = await res.json()
        const allItems: ApprovalItem[] = [
          ...(data.pending || []).map((o: any) => {
            const badge = riskBadge(o.riskLevel)
            return {
              id: o.id,
              orderId: o.orderNumber || o.orderId,
              customerName: o.customerName || o.customerEmail || "Unknown",
              customerEmail: o.customerEmail || "",
              item: lineItemsText(o.lineItems),
              amount: formatMoney(o.totalAmount, { currency: o.currency }),
              reason: o.returnReason || o.reason || "N/A",
              risk: badge.risk,
              riskBg: badge.riskBg,
              riskReasons: o.riskReasons,
              status: "Pending",
              date: new Date(o.createdAt).toLocaleDateString(),
              returnStatus: o.returnStatus,
            }
          }),
          ...(data.flagged || []).map((o: any) => {
            const badge = riskBadge(o.riskLevel)
            return {
              id: o.id,
              orderId: o.orderNumber || o.orderId,
              customerName: o.customerName || o.customerEmail || "Unknown",
              customerEmail: o.customerEmail || "",
              item: lineItemsText(o.lineItems),
              amount: formatMoney(o.totalAmount, { currency: o.currency }),
              reason: o.returnReason || o.reason || "Multiple returns from same IP",
              risk: badge.risk,
              riskBg: badge.riskBg,
              riskReasons: o.riskReasons,
              status: "Flagged",
              date: new Date(o.createdAt).toLocaleDateString(),
              returnStatus: o.returnStatus,
            }
          }),
        ]
        setItems(allItems)
      }
    } catch (err) {
      console.error("Failed to fetch approvals:", err)
    } finally {
      setLoading(false)
    }
  }

  React.useEffect(() => {
    fetchApprovals()
  }, [filter])

  const approve = async (id: string) => {
    const res = await fetchWithCsrf(`/api/approvals/${id}/approve`, { method: "POST" })
    if (res.ok) fetchApprovals()
  }

  const reject = async (id: string) => {
    const res = await fetchWithCsrf(`/api/approvals/${id}/reject`, { method: "POST" })
    if (res.ok) fetchApprovals()
  }

  const statusIcons: Record<string, string> = {
    Pending: "hourglass_empty",
    Flagged: "report",
  }

  const riskIcons: Record<string, string> = {
    Low: "security",
    Medium: "warning",
    High: "report_problem",
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    )
  }

  return (
    <>
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
        <div>
          <h1 className="text-[32px] font-semibold text-foreground mb-1 tracking-tight">Approval Queue</h1>
          <p className="text-body-md text-on-surface-variant">Review and manage pending return requests requiring manual verification.</p>
        </div>
        <div className="flex bg-surface-container-low p-1 rounded-xl">
          <button
            onClick={() => setFilter("all")}
            className={`px-5 py-2 text-[12px] font-bold rounded-lg transition-all ${
              filter === "all" ? "bg-card text-primary shadow-sm" : "text-on-surface-variant hover:text-primary"
            }`}
          >
            All
          </button>
          <button
            onClick={() => setFilter("fraud")}
            className={`px-5 py-2 text-[12px] font-medium rounded-lg transition-colors ${
              filter === "fraud" ? "bg-card text-destructive shadow-sm" : "text-on-surface-variant hover:text-destructive"
            }`}
          >
            Fraud Risk
          </button>
          <button
            onClick={() => setFilter("pending")}
            className={`px-5 py-2 text-[12px] font-medium rounded-lg transition-colors ${
              filter === "pending" ? "bg-card text-primary shadow-sm" : "text-on-surface-variant hover:text-primary"
            }`}
          >
            Pending
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <span className="material-symbols-outlined text-[48px]">check_circle</span>
          <p className="text-body-md mt-2">No items in the approval queue.</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {items.map((item) => (
            <div key={item.id} className="bg-card rounded-xl border border-border shadow-sm hover:shadow-md transition-shadow p-6">
              <div className="flex items-start justify-between">
                <div className="flex items-start gap-4 flex-1">
                  <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center mt-0.5">
                    <span className="material-symbols-outlined text-primary">{statusIcons[item.status] || "assignment"}</span>
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-[13px] font-bold text-primary">{item.orderId}</span>
                      <span className={`px-2 py-0.5 text-[11px] font-bold uppercase tracking-tight rounded-full ${item.riskBg} flex items-center gap-1`}>
                        <span className="material-symbols-outlined text-[14px]">{riskIcons[item.risk]}</span>
                        {item.risk} Risk
                      </span>
                    </div>
                    {item.riskReasons && item.riskReasons.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {item.riskReasons.slice(0, 3).map((reason, i) => (
                          <span key={i} className="text-[10px] text-muted-foreground bg-muted px-2 py-0.5 rounded">
                            {reason}
                          </span>
                        ))}
                        {item.riskReasons.length > 3 && (
                          <span className="text-[10px] text-muted-foreground">+{item.riskReasons.length - 3} more</span>
                        )}
                      </div>
                    )}
                    <div className="mt-2 grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div>
                        <p className="text-body-sm text-muted-foreground">Customer</p>
                        <p className="text-body-md font-medium text-foreground">{item.customerName}</p>
                      </div>
                      <div>
                        <p className="text-body-sm text-muted-foreground">Item</p>
                        <p className="text-body-md font-medium text-foreground">{item.item}</p>
                      </div>
                      <div>
                        <p className="text-body-sm text-muted-foreground">Amount</p>
                        <p className="text-body-md font-medium text-foreground">{item.amount}</p>
                      </div>
                      <div>
                        <p className="text-body-sm text-muted-foreground">Reason</p>
                        <p className="text-body-md text-on-surface-variant">{item.reason}</p>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button onClick={() => approve(item.id)} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-[12px] font-bold hover:opacity-90 transition-all">
                    Approve
                  </button>
                  <button onClick={() => reject(item.id)} className="px-4 py-2 border border-border text-on-surface-variant rounded-lg text-[12px] font-medium hover:bg-surface-container-low transition-all">
                    Reject
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
