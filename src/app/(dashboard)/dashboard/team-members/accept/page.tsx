"use client"
import { fetchWithCsrf } from "@/lib/api"

import * as React from "react"
import { useSearchParams, useRouter } from "next/navigation"

export default function AcceptInvitePage() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const token = searchParams.get("invite") || searchParams.get("token")
  const [step, setStep] = React.useState<"loading" | "confirm" | "success" | "error">("loading")
  const [errorMsg, setErrorMsg] = React.useState("")
  const [inviteData, setInviteData] = React.useState<{ email: string; role: string; storeName?: string } | null>(null)
  const [submitting, setSubmitting] = React.useState(false)

  React.useEffect(() => {
    if (!token) {
      setStep("error")
      setErrorMsg("Invalid invite link. No token provided.")
      return
    }

    // Validate token format (basic check)
    if (token.length < 32) {
      setStep("error")
      setErrorMsg("Invalid invite token.")
      return
    }

    // In a real app, you might fetch invite details here
    // For now, we'll show the confirm step
    setStep("confirm")
  }, [token])

  const handleAccept = async () => {
    if (!token) return
    setSubmitting(true)
    try {
      const res = await fetchWithCsrf("/api/team-members/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      })
      const data = await res.json()
      if (res.ok) {
        setStep("success")
        setInviteData({ email: data.email, role: data.role })
      } else {
        setStep("error")
        setErrorMsg(data.error || "Failed to accept invite. It may have expired or already been used.")
      }
    } catch (err) {
      setStep("error")
      setErrorMsg("Network error. Please try again.")
    } finally {
      setSubmitting(false)
    }
  }

  if (step === "loading") {
    return (
      <div className="min-h-screen bg-[#f8f9ff] flex items-center justify-center p-4">
        <div className="bg-card rounded-xl border border-border p-8 text-center max-w-md">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4" />
          <p className="text-body-md text-on-surface-variant">Verifying invitation...</p>
        </div>
      </div>
    )
  }

  if (step === "error") {
    return (
      <div className="min-h-screen bg-[#f8f9ff] flex items-center justify-center p-4">
        <div className="bg-card rounded-xl border border-border p-8 text-center max-w-md">
          <span className="material-symbols-outlined text-[48px] text-destructive">error</span>
          <h2 className="text-[20px] font-semibold text-foreground mt-4 mb-2">Invalid Invitation</h2>
          <p className="text-body-md text-on-surface-variant mb-6">{errorMsg}</p>
          <button
            onClick={() => router.push("/login")}
            className="px-5 py-2.5 bg-primary text-primary-foreground rounded-lg text-body-md font-bold shadow-md hover:opacity-90 transition-all"
          >
            Go to Login
          </button>
        </div>
      </div>
    )
  }

  if (step === "success") {
    return (
      <div className="min-h-screen bg-[#f8f9ff] flex items-center justify-center p-4">
        <div className="bg-card rounded-xl border border-border p-8 text-center max-w-md">
          <span className="material-symbols-outlined text-[48px] text-[#006b5f]">check_circle</span>
          <h2 className="text-[20px] font-semibold text-foreground mt-4 mb-2">Welcome to Quilo!</h2>
          <p className="text-body-md text-on-surface-variant mb-2">You've joined as <strong>{inviteData?.email}</strong> with role <strong>{inviteData?.role}</strong>.</p>
          <p className="text-body-sm text-muted-foreground mb-6">You can now access the dashboard.</p>
          <button
            onClick={() => router.push("/dashboard")}
            className="px-5 py-2.5 bg-primary text-primary-foreground rounded-lg text-body-md font-bold shadow-md hover:opacity-90 transition-all"
          >
            Go to Dashboard
          </button>
        </div>
      </div>
    )
  }

  // Confirm step
  return (
    <div className="min-h-screen bg-[#f8f9ff] flex items-center justify-center p-4">
      <div className="bg-card rounded-xl border border-border p-8 max-w-md w-full">
        <div className="text-center mb-6">
          <div className="w-16 h-16 bg-[#e2dfff] rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="material-symbols-outlined text-primary text-[32px]">group_add</span>
          </div>
          <h1 className="text-[24px] font-semibold text-foreground mb-1">Team Invitation</h1>
          <p className="text-body-md text-on-surface-variant">You've been invited to join a Quilo workspace.</p>
        </div>

        <div className="bg-surface-container-low rounded-lg p-4 mb-6">
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Email</span>
              <span className="font-medium text-foreground">{inviteData?.email || "Loading..."}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Role</span>
              <span className="font-medium text-foreground capitalize">{inviteData?.role || "member"}</span>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <button
            onClick={handleAccept}
            disabled={submitting}
            className="w-full py-2.5 bg-primary text-primary-foreground rounded-lg text-body-md font-bold shadow-md hover:opacity-90 transition-all disabled:opacity-50"
          >
            {submitting ? "Accepting..." : "Accept Invitation"}
          </button>
          <button
            onClick={() => router.push("/login")}
            className="w-full py-2.5 border border-border text-foreground rounded-lg text-body-md font-medium hover:bg-surface-container-low transition-all"
          >
            Decline
          </button>
        </div>
      </div>
    </div>
  )
}