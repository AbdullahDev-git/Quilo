"use client"
import { fetchWithCsrf } from "@/lib/api"

import * as React from "react"
import { useTheme } from "@/components/theme-provider"
import { toast } from "@/components/toast"
import { formatMoney } from "@/lib/currency"

const tabs = ["Profile", "Preferences", "Integrations", "Spend Caps", "Billing", "Team Members"]

interface Integration {
  id: string
  name: string
  type: string
  connected: boolean
  config: Record<string, any> | null
}

interface SpendCap {
  storeId: string
  storeName: string
  limit: string
  used: string
  percentage: number
}

interface TeamMember {
  id: string
  email: string
  name: string | null
  role: string
  status: string
  invitedAt: string
  joinedAt: string | null
}

interface Subscription {
  plan: string
  status: string
  isPaid: boolean
  seats: { used: number; limit: number; plan: string }
  lemonSqueezyId?: string
  currentPeriodEnd?: string
}

const PLAN_DISPLAY: Record<string, { label: string; price: string }> = {
  free: { label: "Free", price: "$0" },
  starter: { label: "Starter", price: "$29" },
  pro: { label: "Pro", price: "$79" },
  enterprise: { label: "Enterprise", price: "$199" },
}

export default function SettingsPage() {
  const { theme, toggleTheme } = useTheme()
  const [tab, setTab] = React.useState("Profile")
  const [emailNotif, setEmailNotif] = React.useState(true)
  const [errorReports, setErrorReports] = React.useState(true)
  const [integrations, setIntegrations] = React.useState<Integration[]>([])
  const [spendCaps, setSpendCaps] = React.useState<SpendCap[]>([])
  const [teamMembers, setTeamMembers] = React.useState<TeamMember[]>([])
  const [subscription, setSubscription] = React.useState<Subscription | null>(null)
  const [inviteEmail, setInviteEmail] = React.useState("")
  const [inviteRole, setInviteRole] = React.useState("member")
  const [inviteMsg, setInviteMsg] = React.useState<{ type: "success" | "error"; text: string } | null>(null)
  const [loading, setLoading] = React.useState<Record<string, boolean>>({})
  const [profile, setProfile] = React.useState({ name: "", email: "", phone: "", timezone: "" })
  const [saving, setSaving] = React.useState<Record<string, boolean>>({})

  const fetchIntegrations = async () => {
    setLoading(prev => ({ ...prev, integrations: true }))
    try {
      const res = await fetchWithCsrf("/api/integrations")
      if (res.ok) {
        const data = await res.json()
        // API rows carry `status: "connected" | "disconnected"` — map to the UI's `connected` flag
        setIntegrations((Array.isArray(data) ? data : []).map((r: Record<string, any>) => ({
          id: r.id, name: r.name, type: r.type,
          connected: r.status === "connected", config: r.config ?? null,
        })))
      }
    } catch (err) {
      console.error("Failed to fetch integrations:", err)
    } finally {
      setLoading(prev => ({ ...prev, integrations: false }))
    }
  }

  const fetchSpendCaps = async () => {
    setLoading(prev => ({ ...prev, spendCaps: true }))
    try {
      const res = await fetchWithCsrf("/api/spend-caps")
      if (res.ok) {
        const data = await res.json()
        setSpendCaps(data)
      }
    } catch (err) {
      console.error("Failed to fetch spend caps:", err)
    } finally {
      setLoading(prev => ({ ...prev, spendCaps: false }))
    }
  }

  const fetchTeamMembers = async () => {
    setLoading(prev => ({ ...prev, teamMembers: true }))
    try {
      const res = await fetchWithCsrf("/api/team-members")
      if (res.ok) {
        const data = await res.json()
        setTeamMembers(data)
      }
    } catch (err) {
      console.error("Failed to fetch team members:", err)
    } finally {
      setLoading(prev => ({ ...prev, teamMembers: false }))
    }
  }

  const fetchSubscription = async () => {
    try {
      const res = await fetchWithCsrf("/api/billing/subscription")
      if (res.ok) {
        setSubscription(await res.json())
      }
    } catch (err) {
      console.error("Failed to fetch subscription:", err)
    }
  }

  const fetchProfile = async () => {
    try {
      const res = await fetchWithCsrf("/api/users/me")
      if (res.ok) {
        const data = await res.json()
        setProfile({ name: data.user?.name || "", email: data.user?.email || "", phone: data.user?.phone || "", timezone: data.user?.timezone || "" })
      }
    } catch (err) {
      console.error("Failed to fetch profile:", err)
    }
  }

  React.useEffect(() => {
    fetchProfile()
    fetchIntegrations()
    fetchSpendCaps()
    fetchTeamMembers()
    fetchSubscription()
  }, [])

  const handleIntegrationConnect = async (type: string) => {
    setIntegrations(prev => prev.map(i => i.type === type ? { ...i, connected: true } : i))
    toast(`${type.charAt(0).toUpperCase() + type.slice(1)} connected successfully`, "success")
    try {
      await fetchWithCsrf(`/api/integrations/${type}/connect`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ config: {} }) })
    } catch {}
  }

  const handleIntegrationDisconnect = async (type: string) => {
    setIntegrations(prev => prev.map(i => i.type === type ? { ...i, connected: false } : i))
    toast(`${type.charAt(0).toUpperCase() + type.slice(1)} disconnected`, "info")
    try {
      await fetchWithCsrf(`/api/integrations/${type}`, { method: "DELETE" })
    } catch {}
  }

  const handleSpendCapUpdate = async (storeId: string, limit: number) => {
    setSaving(prev => ({ ...prev, [storeId]: true }))
    try {
      const res = await fetchWithCsrf(`/api/spend-caps/${storeId}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ limit }) })
      if (res.ok) fetchSpendCaps()
    } catch (err) {
      console.error("Failed to update spend cap:", err)
    } finally {
      setSaving(prev => ({ ...prev, [storeId]: false }))
    }
  }

  const handleInviteMember = async () => {
    if (!inviteEmail.trim()) {
      setInviteMsg({ type: "error", text: "Please enter an email address." })
      return
    }
    setSaving(prev => ({ ...prev, invite: true }))
    setInviteMsg(null)
    try {
      const res = await fetchWithCsrf("/api/team-members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: inviteEmail.trim(), role: inviteRole }),
      })
      const data = await res.json()
      if (res.ok) {
        setInviteMsg({ type: "success", text: data.emailSent ? "Invitation sent successfully!" : "Member invited (email delivery disabled)." })
        setInviteEmail("")
        setInviteRole("member")
        fetchTeamMembers()
        fetchSubscription()
      } else if (data.code === "UPGRADE_REQUIRED") {
        setInviteMsg({ type: "error", text: "Team members require a paid plan. Please upgrade to continue." })
      } else if (data.code === "SEAT_LIMIT_REACHED") {
        setInviteMsg({ type: "error", text: data.error || "Seat limit reached. Please upgrade your plan." })
      } else {
        setInviteMsg({ type: "error", text: data.error || "Failed to invite member." })
      }
    } catch (err) {
      setInviteMsg({ type: "error", text: "Network error. Please try again." })
    } finally {
      setSaving(prev => ({ ...prev, invite: false }))
    }
  }

  const handleUpdateMemberRole = async (id: string, role: string) => {
    setSaving(prev => ({ ...prev, [id]: true }))
    try {
      const res = await fetchWithCsrf(`/api/team-members/${id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role }) })
      if (res.ok) fetchTeamMembers()
    } catch (err) {
      console.error("Failed to update member:", err)
    } finally {
      setSaving(prev => ({ ...prev, [id]: false }))
    }
  }

  const handleRemoveMember = async (id: string) => {
    if (!confirm("Remove this team member?")) return
    setSaving(prev => ({ ...prev, [id]: true }))
    try {
      const res = await fetchWithCsrf(`/api/team-members/${id}`, { method: "DELETE" })
      if (res.ok) fetchTeamMembers()
    } catch (err) {
      console.error("Failed to remove member:", err)
    } finally {
      setSaving(prev => ({ ...prev, [id]: false }))
    }
  }

  const handleUpgradePlan = async (variantId: number) => {
    setSaving(prev => ({ ...prev, upgrade: true }))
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
        alert(data.error || "Failed to create checkout")
      }
    } catch (err) {
      console.error("Upgrade failed:", err)
      alert("Failed to upgrade plan")
    } finally {
      setSaving(prev => ({ ...prev, upgrade: false }))
    }
  }

  const handleChangePayment = async () => {
    alert("Payment method change would redirect to Lemon Squeezy billing portal")
  }

  const handleCancelSubscription = async () => {
    if (!subscription?.lemonSqueezyId) return
    if (!confirm("Cancel your subscription? You'll lose access at the end of the billing period.")) return
    setSaving(prev => ({ ...prev, cancel: true }))
    try {
      const res = await fetchWithCsrf("/api/billing/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscriptionId: subscription.lemonSqueezyId }),
      })
      const data = await res.json()
      if (res.ok) {
        alert("Subscription cancelled")
        fetchSubscription()
      } else {
        alert(data.error || "Failed to cancel subscription")
      }
    } catch (err) {
      console.error("Cancel failed:", err)
      alert("Failed to cancel subscription")
    } finally {
      setSaving(prev => ({ ...prev, cancel: false }))
    }
  }

  const handleChangeAvatar = async () => {
    alert("Avatar upload not implemented yet")
  }

  const handleSaveProfile = async () => {
    setSaving(prev => ({ ...prev, profile: true }))
    toast("Profile saved successfully", "success")
    setTimeout(() => setSaving(prev => ({ ...prev, profile: false })), 500)
    try {
      await fetchWithCsrf("/api/users/me", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(profile) })
    } catch {}
  }

  const handleToggleNotif = (label: string, value: boolean, setter: (v: boolean) => void) => {
    setter(!value)
    toast(`${label} ${!value ? "enabled" : "disabled"}`, "success")
  }

  const toggleSwitch = (val: boolean, set: (v: boolean) => void) => (
    <button onClick={() => set(!val)} className={`relative w-11 h-6 rounded-full transition-colors ${val ? "bg-primary" : "bg-muted"}`}>
      <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-card rounded-full shadow-sm transition-transform ${val ? "translate-x-5" : ""}`} />
    </button>
  )

  return (
    <>
      <div className="mb-8">
        <h2 className="text-[32px] font-semibold text-foreground tracking-tight">Settings</h2>
        <p className="text-body-md text-on-surface-variant">Manage your account, integrations, and billing.</p>
      </div>

      <div className="flex gap-2 bg-surface-container-low p-1 rounded-xl w-fit mb-8 flex-wrap">
        {tabs.map(t => (
          <button key={t} onClick={() => setTab(t)} className={`px-5 py-2 text-[12px] font-bold rounded-lg transition-all ${tab === t ? "bg-card text-primary shadow-sm" : "text-on-surface-variant hover:text-primary"}`}>{t}</button>
        ))}
      </div>

      <div className="space-y-6">
        {/* Profile */}
        {tab === "Profile" && (
          <div className="bg-card p-6 rounded-xl border border-border shadow-sm">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 bg-primary-fixed rounded-lg">
                <span className="material-symbols-outlined text-primary">person</span>
              </div>
              <h3 className="font-semibold text-foreground">Profile</h3>
            </div>
            <div className="flex items-center gap-4 mb-6">
              <div className="w-16 h-16 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-bold text-xl">{profile.name?.charAt(0).toUpperCase() || "A"}</div>
              <div>
                <p className="font-semibold text-foreground">{profile.name || "User"}</p>
                <p className="text-body-sm text-muted-foreground">{profile.email}</p>
                <button onClick={handleChangeAvatar} className="text-body-sm font-medium text-primary mt-1">Change avatar</button>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-[12px] tracking-[0.05em] font-medium text-on-surface-variant mb-1.5 block">Full Name</label>
                <input value={profile.name} onChange={e => setProfile(p => ({ ...p, name: e.target.value }))} className="w-full px-4 py-2.5 bg-surface-container-low border border-border rounded-lg text-body-md text-foreground focus:outline-none focus:ring-2 focus:ring-[#1f108e]/20 dark:focus:ring-[#818cf8]/30" />
              </div>
              <div>
                <label className="text-[12px] tracking-[0.05em] font-medium text-on-surface-variant mb-1.5 block">Email</label>
                <input value={profile.email} onChange={e => setProfile(p => ({ ...p, email: e.target.value }))} className="w-full px-4 py-2.5 bg-surface-container-low border border-border rounded-lg text-body-md text-foreground focus:outline-none focus:ring-2 focus:ring-[#1f108e]/20 dark:focus:ring-[#818cf8]/30" />
              </div>
              <div>
                <label className="text-[12px] tracking-[0.05em] font-medium text-on-surface-variant mb-1.5 block">Phone</label>
                <input value={profile.phone} onChange={e => setProfile(p => ({ ...p, phone: e.target.value }))} className="w-full px-4 py-2.5 bg-surface-container-low border border-border rounded-lg text-body-md text-foreground focus:outline-none focus:ring-2 focus:ring-[#1f108e]/20 dark:focus:ring-[#818cf8]/30" placeholder="+1 (555) 123-4567" />
              </div>
              <div>
                <label className="text-[12px] tracking-[0.05em] font-medium text-on-surface-variant mb-1.5 block">Timezone</label>
                <select value={profile.timezone} onChange={e => setProfile(p => ({ ...p, timezone: e.target.value }))} className="w-full px-4 py-2.5 bg-surface-container-low border border-border rounded-lg text-body-md text-foreground focus:outline-none focus:ring-2 focus:ring-[#1f108e]/20 dark:focus:ring-[#818cf8]/30">
                  <option value="">Select timezone</option>
                  <option value="America/New_York">Eastern Time (UTC-5)</option>
                  <option value="America/Chicago">Central Time (UTC-6)</option>
                  <option value="America/Denver">Mountain Time (UTC-7)</option>
                  <option value="America/Los_Angeles">Pacific Time (UTC-8)</option>
                  <option value="Europe/London">London (UTC+0)</option>
                  <option value="Europe/Paris">Paris (UTC+1)</option>
                  <option value="Asia/Dubai">Dubai (UTC+4)</option>
                  <option value="Asia/Karachi">Karachi (PKT, UTC+5)</option>
                  <option value="Asia/Tokyo">Tokyo (UTC+9)</option>
                </select>
              </div>
            </div>
            <button onClick={handleSaveProfile} disabled={saving.profile} className="mt-4 px-5 py-2.5 bg-primary text-primary-foreground rounded-lg text-body-md font-bold shadow-md hover:opacity-90 transition-all disabled:opacity-50">
              {saving.profile ? "Saving..." : "Save Changes"}
            </button>
          </div>
        )}

        {/* Preferences */}
        {tab === "Preferences" && (
          <div className="bg-card p-6 rounded-xl border border-border shadow-sm">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 bg-[#62fae3]/30 dark:bg-[#62fae3]/15 rounded-lg">
                <span className="material-symbols-outlined text-[#006b5f] dark:text-[#62fae3]">tune</span>
              </div>
              <h3 className="font-semibold text-foreground">Preferences</h3>
            </div>
            <div className="space-y-4">
              {([
                { label: "Dark Mode", desc: "Toggle dark mode theme", value: theme === "dark", isTheme: true },
                { label: "Email Notifications", desc: "Receive email alerts for rule triggers", value: emailNotif, isTheme: false },
                { label: "Error Reports", desc: "Send error reports to Sentry", value: errorReports, isTheme: false },
              ] as const).map((item) => (
                <div key={item.label} className="flex items-center justify-between py-3 border-b border-border/50 last:border-0">
                  <div>
                    <p className="text-body-md font-medium text-foreground">{item.label}</p>
                    <p className="text-body-sm text-muted-foreground">{item.desc}</p>
                  </div>
                  <button
                    onClick={() => {
                      if (item.isTheme) {
                        toggleTheme()
                      } else if (item.label === "Email Notifications") {
                        handleToggleNotif(item.label, emailNotif, setEmailNotif)
                      } else {
                        handleToggleNotif(item.label, errorReports, setErrorReports)
                      }
                    }}
                    className={`relative w-11 h-6 rounded-full transition-colors ${item.value ? "bg-primary" : "bg-muted"}`}
                  >
                    <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-card rounded-full shadow-sm transition-transform ${item.value ? "translate-x-5" : ""}`} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Integrations */}
        {tab === "Integrations" && (
          <div className="grid gap-4">
            {loading.integrations ? (
              <div className="flex items-center justify-center py-20">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
              </div>
            ) : integrations.length === 0 ? (
              <div className="bg-card rounded-xl border border-border shadow-sm p-10 text-center">
                <div className="w-14 h-14 mx-auto rounded-full bg-primary-fixed flex items-center justify-center mb-4">
                  <span className="material-symbols-outlined text-primary text-[28px]">plumbing</span>
                </div>
                <p className="font-semibold text-foreground">No integrations yet</p>
                <p className="text-body-sm text-muted-foreground mt-1 mb-5 max-w-sm mx-auto">
                  Connect Slack, ShipStation and more to route return alerts and labels into your existing workflow.
                </p>
                <button
                  onClick={fetchIntegrations}
                  className="h-10 px-5 rounded-full bg-primary text-primary-foreground text-body-sm font-bold hover:bg-primary/90"
                >
                  Refresh
                </button>
              </div>
            ) : (
              integrations.map(int => (
                <div key={int.type} className="bg-card p-6 rounded-xl border border-border shadow-sm flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-lg bg-primary-fixed flex items-center justify-center">
                      <span className="material-symbols-outlined text-primary text-[24px]">{int.type === "shopify" ? "storefront" : int.type === "stripe" ? "credit_card" : int.type === "slack" ? "forum" : int.type === "shipstation" ? "local_shipping" : "support_agent"}</span>
                    </div>
                    <div>
                      <p className="font-semibold text-foreground">{int.name}</p>
                      <p className="text-body-sm text-muted-foreground">{int.type === "shopify" ? "Sync orders and products" : int.type === "stripe" ? "Process refunds and payments" : int.type === "slack" ? "Return alerts to your channel" : int.type === "shipstation" ? "Auto-generate return labels" : "Sync tickets with return requests"}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`text-[11px] font-bold px-3 py-0.5 rounded-full ${int.connected ? "bg-[#62fae3] text-[#007165] dark:bg-[#62fae3]/20 dark:text-[#62fae3]" : "bg-surface-container-low text-muted-foreground"}`}>
                      {int.connected ? "Connected" : "Not connected"}
                    </span>
                    <button
                      onClick={int.connected ? () => handleIntegrationDisconnect(int.type) : () => handleIntegrationConnect(int.type)}
                      disabled={saving[int.type]}
                      className={`px-4 py-2 rounded-lg text-body-sm font-bold shadow-sm transition-all ${int.connected ? "border border-border hover:bg-surface-container-low" : "bg-primary text-primary-foreground hover:opacity-90"} disabled:opacity-50`}
                    >
                      {saving[int.type] ? "..." : int.connected ? "Disconnect" : "Connect"}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Spend Caps */}
        {tab === "Spend Caps" && (
          <div className="bg-card p-6 rounded-xl border border-border shadow-sm">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 bg-[#ffdbcc] dark:bg-[#ffdbcc]/20 rounded-lg">
                <span className="material-symbols-outlined text-[#752c00] dark:text-[#ffdbcc]">account_balance_wallet</span>
              </div>
              <div>
                <h3 className="font-semibold text-foreground">Spend Caps</h3>
                <p className="text-body-sm text-muted-foreground">Set monthly auto-refund limits per store.</p>
              </div>
            </div>
            {spendCaps.length === 0 && loading.spendCaps ? (
              <div className="flex items-center justify-center py-20">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
              </div>
            ) : spendCaps.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">
                <span className="material-symbols-outlined text-[48px]">account_balance_wallet</span>
                <p className="text-body-md mt-2">No stores connected</p>
                <p className="text-body-sm mt-1">Connect a store to set spend caps</p>
              </div>
            ) : (
              <div className="space-y-4">
                {spendCaps.map(s => (
                  <div key={s.storeId} className="border border-border/50 rounded-lg p-4">
                    <div className="flex justify-between mb-2">
                      <p className="font-medium text-foreground text-body-md">{s.storeName}</p>
                      <p className="text-body-sm text-muted-foreground">{formatMoney(s.used)} / {formatMoney(s.limit)}</p>
                    </div>
                    <div className="h-2 bg-surface-container-low rounded-full overflow-hidden">
                      <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${s.percentage}%` }} />
                    </div>
                    <div className="flex items-center justify-between mt-2">
                      <span className="text-body-sm text-muted-foreground">{s.percentage}% of monthly cap used</span>
                      <button
                        onClick={() => {
                          const newLimit = prompt(`Enter new monthly limit for ${s.storeName}:`, s.limit)
                          if (newLimit) handleSpendCapUpdate(s.storeId, parseFloat(newLimit))
                        }}
                        disabled={saving[s.storeId]}
                        className="text-body-sm font-medium text-primary hover:underline disabled:opacity-50"
                      >
                        {saving[s.storeId] ? "Saving..." : "Edit cap"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Billing */}
        {tab === "Billing" && (
          <div className="bg-card p-6 rounded-xl border border-border shadow-sm">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 bg-primary-fixed rounded-lg">
                <span className="material-symbols-outlined text-primary">credit_card</span>
              </div>
              <div>
                <h3 className="font-semibold text-foreground">Billing & Plan</h3>
                {(() => {
                  const display = PLAN_DISPLAY[subscription?.plan || "free"] || PLAN_DISPLAY.free
                  return <p className="text-body-sm text-muted-foreground">You are on the {display.label} plan — {display.price}/mo.</p>
                })()}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3 mb-6">
              {[{ plan: "Starter", price: "$29", users: "2 users", feature: "500 returns/mo", variantId: 1 }, { plan: "Pro", price: "$79", users: "10 users", feature: "Unlimited returns", variantId: 2 }, { plan: "Enterprise", price: "$199", users: "Unlimited", feature: "Custom rules", variantId: 3 }].map(p => {
                const current = subscription?.plan === p.plan.toLowerCase()
                return (
                <div key={p.plan} className={`border rounded-xl p-4 text-center ${current ? "border-[#1f108e] dark:border-[#818cf8] bg-primary-fixed/30" : "border-border"}`}>
                  <p className="font-semibold text-foreground">{p.plan}</p>
                  <p className="text-[28px] font-bold text-primary">{p.price}<span className="text-body-md text-muted-foreground">/mo</span></p>
                  <p className="text-body-sm text-muted-foreground">{p.users}</p>
                  <p className="text-body-sm text-muted-foreground mb-3">{p.feature}</p>
                  {current ? <span className="inline-block px-3 py-1 text-[11px] font-bold bg-primary text-primary-foreground rounded-full">Current</span> : <button onClick={() => handleUpgradePlan(p.variantId)} disabled={saving.upgrade} className="text-body-sm font-medium text-primary disabled:opacity-50">{saving.upgrade ? "Upgrading..." : "Upgrade"}</button>}
                </div>
                )
              })}
            </div>
            <div className="border-t border-border/50 pt-4">
              <p className="font-medium text-foreground mb-2">Payment Method</p>
              <div className="flex items-center justify-between bg-surface-container-low rounded-lg px-4 py-3">
                <div className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-primary">credit_card</span>
                  <span className="text-body-md">Billing is managed securely by Lemon Squeezy</span>
                </div>
                <button onClick={handleChangePayment} className="text-body-sm font-medium text-primary">Manage</button>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between text-body-sm text-muted-foreground">
              <span>
                {subscription?.currentPeriodEnd
                  ? `Next billing date: ${new Date(subscription.currentPeriodEnd).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
                  : "No active subscription"}
              </span>
              <button onClick={handleCancelSubscription} disabled={saving.cancel} className="font-medium text-destructive disabled:opacity-50">{saving.cancel ? "Cancelling..." : "Cancel Subscription"}</button>
            </div>
          </div>
        )}

        {/* Team Members */}
        {tab === "Team Members" && (
          <div className="bg-card p-6 rounded-xl border border-border shadow-sm">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-[#62fae3]/30 dark:bg-[#62fae3]/15 rounded-lg">
                  <span className="material-symbols-outlined text-[#006b5f] dark:text-[#62fae3]">group</span>
                </div>
                <div>
                  <h3 className="font-semibold text-foreground">Team Members</h3>
                  <p className="text-body-sm text-muted-foreground">Manage who has access to your Quilo workspace.</p>
                </div>
              </div>
              {subscription?.isPaid && (
                <div className="text-right">
                  <p className="text-[12px] font-bold text-foreground">{subscription.seats.used}/{subscription.seats.limit} seats</p>
                  <p className="text-[11px] text-muted-foreground capitalize">{subscription.plan} plan</p>
                </div>
              )}
            </div>

            {/* Plan Gate: Free plan → Upgrade CTA */}
            {subscription && !subscription.isPaid && (
              <div className="mb-6 p-5 rounded-xl border border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30">
                <div className="flex items-start gap-3">
                  <span className="material-symbols-outlined text-amber-600 dark:text-amber-400 text-[22px] mt-0.5">workspace_premium</span>
                  <div>
                    <p className="font-semibold text-amber-800 dark:text-amber-200 text-body-md">Team members require a paid plan</p>
                    <p className="text-body-sm text-amber-700 dark:text-amber-300 mt-1">
                      Upgrade to Starter or Pro to invite teammates and share your workspace.
                    </p>
                    <a
                      href="/dashboard/billing"
                      className="inline-flex items-center gap-1 mt-3 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[12px] font-bold transition-colors"
                    >
                      <span className="material-symbols-outlined text-[16px]">upgrade</span>
                      Upgrade Plan
                    </a>
                  </div>
                </div>
              </div>
            )}

            {/* Invite Form: visible only on paid plan */}
            {subscription?.isPaid && (
              <div className="mb-6 p-4 rounded-xl bg-surface-container-low border border-border">
                <p className="text-[12px] font-bold text-foreground mb-3">Invite a team member</p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="email"
                    value={inviteEmail}
                    onChange={e => setInviteEmail(e.target.value)}
                    placeholder="teammate@company.com"
                    className="flex-1 px-3 py-2 bg-card border border-border rounded-lg text-body-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[#1f108e]/20"
                  />
                  <select
                    value={inviteRole}
                    onChange={e => setInviteRole(e.target.value)}
                    className="px-3 py-2 bg-card border border-border rounded-lg text-body-sm text-foreground outline-none"
                  >
                    <option value="admin">Admin</option>
                    <option value="manager">Manager</option>
                    <option value="member">Member</option>
                  </select>
                  <button
                    onClick={handleInviteMember}
                    disabled={saving.invite}
                    className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-[12px] font-bold hover:opacity-90 transition-all disabled:opacity-50"
                  >
                    {saving.invite ? "Sending..." : "Send Invite"}
                  </button>
                </div>
                {inviteMsg && (
                  <p className={`text-body-sm mt-2 ${inviteMsg.type === "success" ? "text-green-600 dark:text-green-400" : "text-destructive"}`}>
                    {inviteMsg.text}
                  </p>
                )}
              </div>
            )}

            {/* Members List */}
            {teamMembers.length === 0 && loading.teamMembers ? (
              <div className="flex items-center justify-center py-20">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
              </div>
            ) : teamMembers.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">
                <span className="material-symbols-outlined text-[48px]">group</span>
                <p className="text-body-md mt-2">No team members yet</p>
                <p className="text-body-sm mt-1">
                  {subscription?.isPaid ? "Invite your first team member above" : "Upgrade your plan to add team members"}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {teamMembers.map(m => (
                  <div key={m.id} className="flex items-center justify-between py-3 border-b border-border/50 last:border-0">
                    <div className="flex items-center gap-3">
                      <div className={`w-9 h-9 rounded-full bg-primary flex items-center justify-center text-[11px] font-bold text-white`}>{m.name?.charAt(0).toUpperCase() || m.email.charAt(0).toUpperCase()}</div>
                      <div>
                        <p className="font-medium text-foreground text-body-md">{m.name || "Pending"}</p>
                        <p className="text-body-sm text-muted-foreground">{m.email}</p>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${m.status === "active" ? "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400" : "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400"}`}>
                        {m.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <select
                        value={m.role}
                        onChange={e => handleUpdateMemberRole(m.id, e.target.value)}
                        disabled={saving[m.id]}
                        className="text-[12px] bg-surface-container-low border border-border rounded-lg px-3 py-1.5 outline-none text-foreground"
                      >
                        <option value="admin">Admin</option>
                        <option value="manager">Manager</option>
                        <option value="member">Member</option>
                      </select>
                      <button
                        onClick={() => handleRemoveMember(m.id)}
                        disabled={saving[m.id]}
                        className="p-1.5 rounded-lg hover:bg-[#ffdad6] dark:hover:bg-[#93000a]/30 transition-all disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-[20px] text-destructive">remove_circle</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </>
  )
}