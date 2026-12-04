/**
 * Idempotent demo sample-data seeder.
 *
 * All seeded rows are marked is_sample='true' so they can be removed with
 * `npm run seed:reset` without touching real data. Re-running this script
 * wipes previous sample data first, then re-inserts a consistent dataset
 * through the same Drizzle tables the app uses.
 */
import bcrypt from "bcryptjs"
import { eq, and, inArray } from "drizzle-orm"
import { getDb, initDatabase } from "../config/database"

type SeedDb = ReturnType<typeof getDb>
import * as s from "../models/schema"
import { recordRefund } from "../services/spend-caps"

export const DEMO_EMAIL = "demo@quilo.app"
export const DEMO_PASSWORD = "DemoPass123!"
export const SUPERADMIN_EMAIL = "admin@quilo.io"
export const SUPERADMIN_PASSWORD = "SuperAdmin123!"

const NOW = () => new Date().toISOString()
const daysAgo = (d: number, hour = 12) => {
  const t = new Date()
  t.setDate(t.getDate() - d)
  t.setHours(hour, (d * 7) % 60, 0, 0)
  return t.toISOString()
}
const daysAhead = (d: number) => {
  const t = new Date()
  t.setDate(t.getDate() + d)
  return t.toISOString()
}

// ---------------------------------------------------------------------------
// Global infra (rule definitions + platform config) — not sample data
// ---------------------------------------------------------------------------

const RULE_DEFINITIONS = [
  { name: "auto_refund", displayName: "Auto Refund", description: "Automatically refund orders based on conditions", category: "Refunds", requiredPlan: "free" },
  { name: "email_notification", displayName: "Email Notification", description: "Send email notifications on events", category: "Notifications", requiredPlan: "free" },
  { name: "order_tagging", displayName: "Order Tagging", description: "Auto-tag orders based on conditions", category: "Organization", requiredPlan: "free" },
  { name: "webhook", displayName: "Webhook", description: "Send data to external URLs", category: "Integrations", requiredPlan: "starter" },
  { name: "slack_notification", displayName: "Slack Notification", description: "Send alerts to Slack channels", category: "Notifications", requiredPlan: "starter" },
  { name: "conditional_logic", displayName: "Conditional Logic", description: "Advanced if/then/else conditions", category: "Logic", requiredPlan: "starter" },
  { name: "ai_refund_analysis", displayName: "AI Refund Analysis", description: "Use AI to analyze refund patterns", category: "AI", requiredPlan: "pro" },
  { name: "ai_rule_suggestion", displayName: "AI Rule Suggestions", description: "AI-powered rule recommendations", category: "AI", requiredPlan: "pro" },
  { name: "custom_conditions", displayName: "Custom Conditions", description: "Build complex custom condition sets", category: "Logic", requiredPlan: "pro" },
  { name: "batch_operations", displayName: "Batch Operations", description: "Process multiple orders at once", category: "Operations", requiredPlan: "pro" },
  { name: "api_access", displayName: "API Access", description: "Full API access for custom integrations", category: "Integrations", requiredPlan: "enterprise" },
  { name: "custom_webhooks", displayName: "Custom Webhooks", description: "Advanced webhook configurations", category: "Integrations", requiredPlan: "enterprise" },
]

const PLATFORM_CONFIG = [
  { key: "platform_name", value: "Quilo", category: "platform", label: "Platform Name", type: "text", description: "Name of the platform" },
  { key: "platform_url", value: "https://quilo.app", category: "platform", label: "Platform URL", type: "text", description: "Main platform URL" },
  { key: "support_email", value: "support@quilo.app", category: "platform", label: "Support Email", type: "text", description: "Support contact email" },
  { key: "maintenance_mode", value: "false", category: "platform", label: "Maintenance Mode", type: "boolean", description: "Enable maintenance mode" },
  { key: "session_timeout", value: "24", category: "security", label: "Session Timeout", type: "number", description: "Session timeout in hours" },
  { key: "max_login_attempts", value: "5", category: "security", label: "Max Login Attempts", type: "number", description: "Maximum login attempts before lockout" },
  { key: "require_2fa", value: "true", category: "security", label: "Require 2FA", type: "boolean", description: "Require two-factor authentication for admins" },
  { key: "smtp_host", value: "smtp.gmail.com", category: "smtp", label: "SMTP Host", type: "text", description: "SMTP server host" },
  { key: "smtp_port", value: "587", category: "smtp", label: "SMTP Port", type: "number", description: "SMTP server port" },
  { key: "smtp_from", value: "noreply@quilo.app", category: "smtp", label: "From Email", type: "text", description: "Sender email address" },
  { key: "lemonsqueezy_api_key", value: null, category: "api_keys", label: "Lemon Squeezy API Key", type: "password", description: "Lemon Squeezy API key for billing" },
  { key: "gemini_api_key", value: null, category: "api_keys", label: "Gemini API Key", type: "password", description: "Google Gemini API key for AI features" },
  { key: "free_plan_seats", value: "1", category: "plans", label: "Free Plan Seats", type: "number", description: "Seats included in Free plan" },
  { key: "starter_plan_seats", value: "3", category: "plans", label: "Starter Plan Seats", type: "number", description: "Seats included in Starter plan" },
  { key: "pro_plan_seats", value: "5", category: "plans", label: "Pro Plan Seats", type: "number", description: "Seats included in Pro plan" },
  { key: "enterprise_plan_seats", value: "999", category: "plans", label: "Enterprise Plan Seats", type: "number", description: "Seats included in Enterprise plan" },
]

export async function ensureGlobalInfra(db: SeedDb) {
  for (const r of RULE_DEFINITIONS) {
    await db.insert(s.ruleDefinitions).values(r).onConflictDoNothing()
  }
  for (const c of PLATFORM_CONFIG) {
    await db.insert(s.platformConfig).values(c).onConflictDoNothing()
  }
}

// ---------------------------------------------------------------------------
// Wipe (FK-safe) — only is_sample='true' rows
// ---------------------------------------------------------------------------

export async function wipeUserSampleData(db: SeedDb, userId: string) {
  const t = "true"
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const owned = (table: any) => and(eq(table.isSample, t), eq(table.userId, userId))
  await db.delete(s.actionLogs).where(owned(s.actionLogs)).catch(() => {})
  await db.delete(s.auditLogs).where(owned(s.auditLogs)).catch(() => {})
  await db.delete(s.orders).where(owned(s.orders)).catch(() => {})
  await db.delete(s.rules).where(owned(s.rules)).catch(() => {})
  await db.delete(s.spendCaps).where(owned(s.spendCaps)).catch(() => {})
  await db.delete(s.integrations).where(owned(s.integrations)).catch(() => {})
  await db.delete(s.teamMembers).where(owned(s.teamMembers)).catch(() => {})
  await db.delete(s.subscriptions).where(owned(s.subscriptions)).catch(() => {})
  await db.delete(s.stores).where(owned(s.stores)).catch(() => {})
  await db.delete(s.supportTickets).where(owned(s.supportTickets)).catch(() => {})
}

export async function wipeAllSampleData(db: SeedDb) {
  const t = "true"
  const counts: Record<string, number> = {}
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const delBy = async (name: string, table: any, cond: any) => {
    const rows = await db.delete(table).where(cond).returning?.({ id: table.id })
    counts[name] = (counts[name] ?? 0) + (rows?.length ?? 0)
  }
  // Rows the app itself created (logins, approvals, webhooks) for demo accounts
  // are not is_sample-marked, so they are removed by ownership instead of flag —
  // otherwise they block the users/stores delete with a foreign key error.
  const sampleUserIds = (
    await db.select({ id: s.users.id }).from(s.users).where(eq(s.users.isSample, t))
  ).map((u) => u.id)
  const sampleStoreIds = (
    await db.select({ id: s.stores.id }).from(s.stores).where(eq(s.stores.isSample, t))
  ).map((x) => x.id)

  if (sampleStoreIds.length > 0) {
    const sessionIds = (
      await db
        .select({ id: s.chatSessions.id })
        .from(s.chatSessions)
        .where(inArray(s.chatSessions.storeId, sampleStoreIds))
    ).map((c) => c.id)
    if (sessionIds.length > 0) {
      await delBy("chat_messages", s.chatMessages, inArray(s.chatMessages.sessionId, sessionIds))
    }
    await delBy("chat_sessions", s.chatSessions, inArray(s.chatSessions.storeId, sampleStoreIds))
    await delBy("webhooks", s.webhooks, inArray(s.webhooks.storeId, sampleStoreIds))
  }
  if (sampleUserIds.length > 0) {
    await delBy("action_logs", s.actionLogs, inArray(s.actionLogs.userId, sampleUserIds))
    await delBy("audit_logs", s.auditLogs, inArray(s.auditLogs.userId, sampleUserIds))
    await delBy("orders", s.orders, inArray(s.orders.userId, sampleUserIds))
    await delBy("rules", s.rules, inArray(s.rules.userId, sampleUserIds))
    await delBy("spend_caps", s.spendCaps, inArray(s.spendCaps.userId, sampleUserIds))
    await delBy("integrations", s.integrations, inArray(s.integrations.userId, sampleUserIds))
    await delBy("team_members", s.teamMembers, inArray(s.teamMembers.userId, sampleUserIds))
    await delBy("subscriptions", s.subscriptions, inArray(s.subscriptions.userId, sampleUserIds))
    await delBy("support_tickets", s.supportTickets, inArray(s.supportTickets.userId, sampleUserIds))
    await delBy("stores", s.stores, inArray(s.stores.userId, sampleUserIds))
  }

  await delBy("action_logs", s.actionLogs, eq(s.actionLogs.isSample, t))
  await delBy("audit_logs", s.auditLogs, eq(s.auditLogs.isSample, t))
  await delBy("orders", s.orders, eq(s.orders.isSample, t))
  await delBy("rules", s.rules, eq(s.rules.isSample, t))
  await delBy("spend_caps", s.spendCaps, eq(s.spendCaps.isSample, t))
  await delBy("integrations", s.integrations, eq(s.integrations.isSample, t))
  await delBy("team_members", s.teamMembers, eq(s.teamMembers.isSample, t))
  await delBy("subscriptions", s.subscriptions, eq(s.subscriptions.isSample, t))
  await delBy("stores", s.stores, eq(s.stores.isSample, t))
  await delBy("support_tickets", s.supportTickets, eq(s.supportTickets.isSample, t))
  await delBy("announcements", s.announcements, eq(s.announcements.isSample, t))
  await delBy("users", s.users, eq(s.users.isSample, t))

  const sampleAdminIds = (
    await db.select({ id: s.admins.id }).from(s.admins).where(eq(s.admins.isSample, t))
  ).map((a) => a.id)
  if (sampleAdminIds.length > 0) {
    await delBy("admin_audit_logs", s.adminAuditLogs, inArray(s.adminAuditLogs.adminId, sampleAdminIds))
    await delBy("admin_sessions", s.adminSessions, inArray(s.adminSessions.adminId, sampleAdminIds))
  }
  await delBy("admin_audit_logs", s.adminAuditLogs, eq(s.adminAuditLogs.isSample, t))
  await db.delete(s.admins).where(eq(s.admins.isSample, t)).catch(() => {})
  return counts
}

// ---------------------------------------------------------------------------
// Product catalog & order plan for the demo merchant
// ---------------------------------------------------------------------------

const CATALOG = {
  kurti: { title: "Lawn Kurti — Emerald Green", sku: "LK-EMR", price: 4500 },
  jacket: { title: "Denim Jacket — Classic Blue", sku: "DJ-CLB", price: 8900 },
  suit: { title: "Cotton Shalwar Kameez — Ivory", sku: "CS-IVY", price: 6500 },
  pumps: { title: "Leather Pumps — Nude", sku: "LP-NUD", price: 5200 },
  dupatta: { title: "Silk Dupatta — Maroon", sku: "SD-MRN", price: 2200 },
  hoodie: { title: "Hooded Sweatshirt — Charcoal", sku: "HS-CHR", price: 4800 },
  dinner: { title: "Ceramic Dinner Set — 16pc", sku: "CD-16P", price: 12500 },
  bedsheets: { title: "Bedsheet Set — King, Floral", sku: "BS-FLR", price: 3900 },
  table: { title: "Walnut Coffee Table", sku: "WC-TBL", price: 24000 },
  cushions: { title: "Cotton Cushion Covers — Pack of 5", sku: "CC-P5", price: 1800 },
  shawl: { title: "Pashmina Shawl — Charcoal", sku: "PS-CHR", price: 7500 },
  frock: { title: "Kids Frock — Rainbow Tulle", sku: "KF-RBT", price: 3200 },
  scrunchie: { title: "Hair Scrunchie Set — Pastel 8pc", sku: "HS-PAS", price: 950 },
  clips: { title: "French Hair Clips — Steel 12pc", sku: "FH-STL", price: 450 },
}

type CatalogKey = keyof typeof CATALOG

interface OrderSpec {
  daysAgo: number
  customerName: string
  customerEmail: string
  store: "shopify" | "woo"
  items: [CatalogKey, number][]
  orderStatus: string
  financialStatus: string
  returnReason?: string
  returnStatus?: string
  isFraud?: boolean
  outcome?: "refund" | "partial_refund" | "exchange" | "store_credit" | "flagged" | "denied"
  ruleNum?: number
  partialAmount?: number
}

// 30 orders over the last 90 days — mix of statuses, 2-4 line items, real reasons
const ORDER_PLAN: OrderSpec[] = [
  // Older history (no returns / resolved long ago)
  { daysAgo: 88, customerName: "Bilal Khan", customerEmail: "bilal.khan@gmail.com", store: "shopify", items: [["suit", 1], ["dupatta", 1]], orderStatus: "completed", financialStatus: "paid" },
  { daysAgo: 84, customerName: "Zara Malik", customerEmail: "zara.malik@gmail.com", store: "woo", items: [["dinner", 1], ["cushions", 2]], orderStatus: "completed", financialStatus: "paid" },
  { daysAgo: 80, customerName: "Hassan Sheikh", customerEmail: "hassan.sheikh@outlook.com", store: "shopify", items: [["jacket", 1], ["hoodie", 1]], orderStatus: "refunded", financialStatus: "refunded", returnReason: "Item arrived damaged — zipper broken on delivery", returnStatus: "rejected", outcome: "denied", ruleNum: 1 },
  { daysAgo: 76, customerName: "Aisha Tariq", customerEmail: "aisha.tariq@gmail.com", store: "woo", items: [["bedsheets", 2], ["cushions", 2]], orderStatus: "completed", financialStatus: "paid" },
  { daysAgo: 72, customerName: "Zara Malik", customerEmail: "zara.malik@gmail.com", store: "woo", items: [["table", 1]], orderStatus: "flagged", financialStatus: "paid", returnReason: "Not as described — wood finish differs from listing photos", returnStatus: "flagged", isFraud: true, outcome: "flagged", ruleNum: 5 },
  { daysAgo: 63, customerName: "Mariam Javed", customerEmail: "mariam.javed@gmail.com", store: "shopify", items: [["pumps", 1], ["dupatta", 1]], orderStatus: "refunded", financialStatus: "refunded", returnReason: "Wrong size — need one size larger", returnStatus: "auto_approved", outcome: "exchange", ruleNum: 2 },
  { daysAgo: 58, customerName: "Farhan Qureshi", customerEmail: "farhan.q@gmail.com", store: "woo", items: [["cushions", 3], ["frock", 1]], orderStatus: "refunded", financialStatus: "refunded", returnReason: "Item arrived damaged — packaging crushed, cushion torn", returnStatus: "auto_approved", outcome: "refund", ruleNum: 1 },
  { daysAgo: 54, customerName: "Nadia Shah", customerEmail: "nadia.shah@gmail.com", store: "shopify", items: [["shawl", 2]], orderStatus: "refunded", financialStatus: "refunded", returnReason: "Not as described — fabric quality much thinner than advertised", returnStatus: "auto_approved", outcome: "refund", ruleNum: 8 },

  // Mid history
  { daysAgo: 48, customerName: "Imran Baig", customerEmail: "imran.baig@gmail.com", store: "shopify", items: [["table", 1], ["cushions", 2]], orderStatus: "flagged", financialStatus: "paid", returnReason: "Item arrived damaged — leg cracked during shipping", returnStatus: "flagged", isFraud: true, outcome: "flagged", ruleNum: 3 },
  { daysAgo: 44, customerName: "Hina Aslam", customerEmail: "hina.aslam@gmail.com", store: "woo", items: [["kurti", 2], ["dupatta", 1]], orderStatus: "refunded", financialStatus: "refunded", returnReason: "Changed my mind — colour does not match my wardrobe", returnStatus: "auto_approved", outcome: "store_credit", ruleNum: 7 },
  { daysAgo: 41, customerName: "Kashif Mehmood", customerEmail: "kashif.m@gmail.com", store: "shopify", items: [["jacket", 1], ["shawl", 1]], orderStatus: "completed", financialStatus: "paid" },
  { daysAgo: 37, customerName: "Rabia Noor", customerEmail: "rabia.noor@gmail.com", store: "shopify", items: [["frock", 2], ["kurti", 1]], orderStatus: "refunded", financialStatus: "refunded", returnReason: "Wrong size — frock too small for daughter", returnStatus: "auto_approved", outcome: "exchange", ruleNum: 2 },
  { daysAgo: 34, customerName: "Tahir Mehmood", customerEmail: "tahir.m@gmail.com", store: "woo", items: [["dinner", 1], ["cushions", 1]], orderStatus: "refunded", financialStatus: "partially_refunded", returnReason: "Item arrived damaged — 3 plates chipped", returnStatus: "auto_approved", outcome: "partial_refund", partialAmount: 3500, ruleNum: 1 },
  { daysAgo: 31, customerName: "Bilal Khan", customerEmail: "bilal.khan@gmail.com", store: "shopify", items: [["cushions", 2]], orderStatus: "refunded", financialStatus: "refunded", returnReason: "Changed my mind — bought a matching set elsewhere", returnStatus: "rejected", outcome: "denied", ruleNum: 7 },

  // Last 30 days — repeat returners + pending queue + recent refunds
  { daysAgo: 28, customerName: "Fatima Noor", customerEmail: "fatima.noor@gmail.com", store: "shopify", items: [["kurti", 2], ["dupatta", 1]], orderStatus: "refunded", financialStatus: "refunded", returnReason: "Wrong size — kurti too tight across shoulders", returnStatus: "approved", outcome: "exchange", ruleNum: 2 },
  { daysAgo: 26, customerName: "Ahmed Raza", customerEmail: "ahmed.raza@hotmail.com", store: "shopify", items: [["hoodie", 2], ["cushions", 1]], orderStatus: "refunded", financialStatus: "refunded", returnReason: "Item arrived damaged — hood drawstring snapped", returnStatus: "approved", outcome: "refund", ruleNum: 1 },
  { daysAgo: 24, customerName: "Sana Iqbal", customerEmail: "sana.iqbal@yahoo.com", store: "woo", items: [["pumps", 1], ["shawl", 1]], orderStatus: "refunded", financialStatus: "refunded", returnReason: "Not as described — heel colour is bronze, not nude as shown", returnStatus: "approved", outcome: "refund", ruleNum: 8 },
  { daysAgo: 22, customerName: "Fatima Noor", customerEmail: "fatima.noor@gmail.com", store: "shopify", items: [["dupatta", 3], ["clips", 2]], orderStatus: "refunded", financialStatus: "refunded", returnReason: "Changed my mind — ordered too many for an event", returnStatus: "approved", outcome: "store_credit", ruleNum: 7 },
  { daysAgo: 20, customerName: "Ahmed Raza", customerEmail: "ahmed.raza@hotmail.com", store: "shopify", items: [["jacket", 1], ["hoodie", 1]], orderStatus: "pending", financialStatus: "paid", returnReason: "Wrong size — sleeves too short", returnStatus: "pending" },
  { daysAgo: 18, customerName: "Sana Iqbal", customerEmail: "sana.iqbal@yahoo.com", store: "woo", items: [["bedsheets", 1], ["cushions", 2]], orderStatus: "pending", financialStatus: "paid", returnReason: "Not as described — print looks nothing like the website photo", returnStatus: "pending" },
  { daysAgo: 16, customerName: "Fatima Noor", customerEmail: "fatima.noor@gmail.com", store: "shopify", items: [["suit", 1], ["dupatta", 1]], orderStatus: "refunded", financialStatus: "refunded", returnReason: "Item arrived damaged — stain on sleeve", returnStatus: "approved", outcome: "refund", ruleNum: 1 },
  { daysAgo: 15, customerName: "Nadia Shah", customerEmail: "nadia.shah@gmail.com", store: "shopify", items: [["dinner", 1], ["cushions", 1]], orderStatus: "pending", financialStatus: "paid", returnReason: "Changed my mind — found a better set on sale", returnStatus: "pending" },
  { daysAgo: 12, customerName: "Ahmed Raza", customerEmail: "ahmed.raza@hotmail.com", store: "shopify", items: [["shawl", 1], ["hoodie", 1]], orderStatus: "flagged", financialStatus: "paid", returnReason: "Item arrived damaged — loose threads along the border", returnStatus: "flagged", isFraud: true, outcome: "flagged", ruleNum: 4 },
  { daysAgo: 10, customerName: "Sana Iqbal", customerEmail: "sana.iqbal@yahoo.com", store: "woo", items: [["frock", 1], ["kurti", 1]], orderStatus: "pending", financialStatus: "paid", returnReason: "Wrong size — frock runs small", returnStatus: "pending" },
  { daysAgo: 8, customerName: "Fatima Noor", customerEmail: "fatima.noor@gmail.com", store: "shopify", items: [["pumps", 1], ["clips", 1]], orderStatus: "refunded", financialStatus: "refunded", returnReason: "Not as described — leather smells of chemicals, not genuine as listed", returnStatus: "approved", outcome: "refund", partialAmount: 5200, ruleNum: 8 },
  { daysAgo: 6, customerName: "Mariam Javed", customerEmail: "mariam.javed@gmail.com", store: "shopify", items: [["table", 1], ["cushions", 4]], orderStatus: "pending", financialStatus: "paid", returnReason: "Item arrived damaged — scratch across the tabletop", returnStatus: "pending" },
  { daysAgo: 4, customerName: "Hina Aslam", customerEmail: "hina.aslam@gmail.com", store: "woo", items: [["hoodie", 3], ["clips", 2]], orderStatus: "pending", financialStatus: "paid", returnReason: "Wrong size — need XL instead of L", returnStatus: "pending" },
  { daysAgo: 2, customerName: "Kashif Mehmood", customerEmail: "kashif.m@gmail.com", store: "shopify", items: [["suit", 1], ["dupatta", 1], ["shawl", 1]], orderStatus: "pending", financialStatus: "paid", returnReason: "Changed my mind — event got cancelled", returnStatus: "pending" },
  { daysAgo: 3, customerName: "Usman Ali", customerEmail: "usman.ali@gmail.com", store: "shopify", items: [["scrunchie", 1], ["clips", 1]], orderStatus: "refunded", financialStatus: "refunded", returnReason: "Changed my mind — gifts no longer needed", returnStatus: "auto_approved", outcome: "refund", ruleNum: 6 },
  { daysAgo: 1, customerName: "Fatima Noor", customerEmail: "fatima.noor@gmail.com", store: "shopify", items: [["kurti", 2], ["pumps", 1], ["suit", 1]], orderStatus: "pending", financialStatus: "paid", returnReason: "Item arrived damaged — seams undone on two kurtis", returnStatus: "pending" },
]

// ---------------------------------------------------------------------------
// The 8 IF / AND / THEN rules (distinct priorities)
// ---------------------------------------------------------------------------

interface RuleSeed {
  num: number
  name: string
  description: string
  conditions: { field: string; operator: string; value: unknown }[]
  actions: { type: string; config?: Record<string, unknown> }[]
  priority: number
}

const RULES_SEED: RuleSeed[] = [
  {
    num: 1,
    name: "Damaged & Under 20 Days → Auto-refund",
    description: "IF return reason contains damaged AND order age is less than 20 days THEN auto-refund the customer",
    conditions: [
      { field: "reason", operator: "contains", value: "damaged" },
      { field: "order_age_days", operator: "less_than", value: 20 },
    ],
    actions: [{ type: "Auto-refund", config: { notifyCustomer: true } }],
    priority: 1,
  },
  {
    num: 2,
    name: "Wrong Size & In Stock → Exchange + 10% Off",
    description: "IF return reason contains size AND item is in stock THEN offer an exchange with 10% off the replacement",
    conditions: [
      { field: "reason", operator: "contains", value: "size" },
      { field: "in_stock", operator: "equals", value: true },
    ],
    actions: [{ type: "Offer exchange", config: { discountPercent: 10, windowDays: 30 } }],
    priority: 2,
  },
  {
    num: 3,
    name: "High-Value Order → Manual Review",
    description: "IF order total is above the high-value threshold (Rs. 5,000) THEN flag for manual review",
    conditions: [{ field: "order_total", operator: "greater_than", value: 5000 }],
    actions: [{ type: "Flag for manual review", config: { threshold: 5000 } }],
    priority: 3,
  },
  {
    num: 4,
    name: "Repeat Returner (3+ in 30 Days) → Manual Review",
    description: "IF customer has 3 or more returns in the last 30 days THEN flag for manual review",
    conditions: [{ field: "return_count_30d", operator: "greater_than_or_equal", value: 3 }],
    actions: [{ type: "Flag for manual review", config: { windowDays: 30, minReturns: 3 } }],
    priority: 4,
  },
  {
    num: 5,
    name: "Order Older Than 60 Days → Manual Review",
    description: "IF order age is more than 60 days THEN flag for manual review (chargeback window risk)",
    conditions: [{ field: "order_age_days", operator: "greater_than", value: 60 }],
    actions: [{ type: "Flag for manual review", config: { reason: "chargeback_window" } }],
    priority: 5,
  },
  {
    num: 6,
    name: "Low-Value Item → Refund & Keep",
    description: "IF order total is under Rs. 1,500 (return shipping would cost more than the item) THEN auto-refund and let the customer keep the item",
    conditions: [{ field: "order_total", operator: "less_than", value: 1500 }],
    actions: [{ type: "Auto-refund", config: { keepItem: true, skipReturnShipping: true } }],
    priority: 6,
  },
  {
    num: 7,
    name: "Changed Mind & In Stock → Store Credit",
    description: "IF return reason contains changed AND item is in stock THEN offer store credit instead of a refund",
    conditions: [
      { field: "reason", operator: "contains", value: "changed" },
      { field: "in_stock", operator: "equals", value: true },
    ],
    actions: [{ type: "Create discount", config: { creditType: "store_credit", validityDays: 90 } }],
    priority: 7,
  },
  {
    num: 8,
    name: "Not As Described + Proof → Auto-refund",
    description: "IF return reason contains described AND customer supplied proof (receipt/photo reference) THEN auto-refund",
    conditions: [
      { field: "reason", operator: "contains", value: "described" },
      { field: "has_receipt", operator: "equals", value: true },
    ],
    actions: [{ type: "Auto-refund", config: { requireEvidence: true } }],
    priority: 8,
  },
]

// ---------------------------------------------------------------------------
// Account-scoped seeder (used by CLI and POST /api/demo/seed)
// ---------------------------------------------------------------------------

function totalOf(items: [CatalogKey, number][]): number {
  return items.reduce((sum, [k, q]) => sum + CATALOG[k].price * q, 0)
}

function lineItemsOf(items: [CatalogKey, number][]) {
  return items.map(([k, q], i) => ({
    id: i + 1,
    title: CATALOG[k].title,
    sku: CATALOG[k].sku,
    quantity: q,
    price: CATALOG[k].price,
  }))
}

export async function seedAccountSampleData(db: SeedDb, userId: string) {
  const now = NOW()

  // --- Subscription (Pro) ---
  await db.insert(s.subscriptions).values({
    userId,
    lemonSqueezyId: `sample-ls-${userId.slice(0, 8)}`,
    plan: "pro",
    status: "active",
    currentPeriodStart: daysAgo(12),
    currentPeriodEnd: daysAhead(18),
    isSample: "true",
    createdAt: daysAgo(12),
    updatedAt: now,
  })

  // --- Team members (Owner, Admin, Member) ---
  await db.insert(s.teamMembers).values([
    {
      userId, email: DEMO_EMAIL, name: "Ayesha Malik", role: "owner", status: "active",
      joinedAt: daysAgo(90), invitedAt: daysAgo(90), isSample: "true", createdAt: daysAgo(90), updatedAt: now,
    },
    {
      userId, email: "bilal@kapda-clothing.pk", name: "Bilal Ahmed", role: "admin", status: "active",
      joinedAt: daysAgo(60), invitedAt: daysAgo(62), isSample: "true", createdAt: daysAgo(62), updatedAt: now,
    },
    {
      userId, email: "sara@kapda-clothing.pk", name: "Sara Khan", role: "member", status: "active",
      joinedAt: daysAgo(40), invitedAt: daysAgo(42), isSample: "true", createdAt: daysAgo(42), updatedAt: now,
    },
  ])

  // --- Stores: 2 active (Shopify + WooCommerce) + 1 error ---
  const shopifyStoreId = crypto.randomUUID()
  const wooStoreId = crypto.randomUUID()
  const errorStoreId = crypto.randomUUID()
  await db.insert(s.stores).values([
    {
      id: shopifyStoreId, userId, name: "Kapda Clothing", domain: "kapda-clothing.myshopify.com",
      platform: "shopify", accessToken: "sample_token_kapda_not_real", shopifyStoreId: "sample-shop-101",
      status: "active", isSample: "true", createdAt: daysAgo(90), updatedAt: now,
    },
    {
      id: wooStoreId, userId, name: "Noor Home Goods", domain: "noorhome.pk",
      platform: "woocommerce", accessToken: "sample_token_noor_not_real",
      status: "active", isSample: "true", createdAt: daysAgo(75), updatedAt: now,
    },
    {
      id: errorStoreId, userId, name: "Test Boutique (Legacy)", domain: "test-boutique.example.com",
      platform: "shopify", accessToken: "sample_token_broken_not_real",
      status: "error", isSample: "true", createdAt: daysAgo(70), updatedAt: now,
    },
  ])

  // --- Integrations (for the Settings tab) ---
  await db.insert(s.integrations).values([
    {
      userId, name: "Slack", type: "slack", config: { workspace: "kapda-team.slack.com", channel: "#returns" },
      status: "connected", lastSyncAt: daysAgo(1), isSample: "true", createdAt: daysAgo(60), updatedAt: now,
    },
    {
      userId, name: "ShipStation", type: "shipstation", config: {},
      status: "disconnected", isSample: "true", createdAt: daysAgo(60), updatedAt: now,
    },
  ])

  // --- Spend caps (current period, non-zero spent via the real service) ---
  const caps = [
    { storeId: shopifyStoreId, monthlyLimit: "50000" },
    { storeId: wooStoreId, monthlyLimit: "30000" },
    { storeId: errorStoreId, monthlyLimit: "25000" },
  ]
  for (const c of caps) {
    await db.insert(s.spendCaps).values({
      userId, storeId: c.storeId, monthlyLimit: c.monthlyLimit, currentSpent: "0",
      periodStart: now, isSample: "true", createdAt: daysAgo(70), updatedAt: now,
    })
  }

  // --- Webhooks (for the Webhooks screen) ---
  await db.insert(s.webhooks).values([
    {
      storeId: shopifyStoreId, topic: "orders/create", endpoint: "https://kapda-clothing.myshopify.com/webhooks/quilo/orders",
      status: "active", lastDeliveryAt: daysAgo(1), createdAt: daysAgo(90),
    },
    {
      storeId: shopifyStoreId, topic: "refunds/create", endpoint: "https://kapda-clothing.myshopify.com/webhooks/quilo/refunds",
      status: "active", lastDeliveryAt: daysAgo(2), createdAt: daysAgo(90),
    },
    {
      storeId: wooStoreId, topic: "order.updated", endpoint: "https://noorhome.pk/wp-json/quilo/v1/orders",
      status: "paused", lastDeliveryAt: daysAgo(9), createdAt: daysAgo(75),
    },
  ])

  // --- Chatbot conversations (for the Chat History tab) ---
  const chatSessionRows = [
    {
      id: crypto.randomUUID(), storeId: shopifyStoreId,
      customerEmail: "mariam.javed@gmail.com", customerName: "Mariam Javed",
      status: "active", intent: "return_request",
      context: { orderNumber: "#1026", reason: "Damaged item" },
      startedAt: daysAgo(1, 10), lastMessageAt: daysAgo(1, 11),
      messages: [
        { role: "customer", content: "Hi, my coffee table arrived with a deep scratch on the top.", intent: "return_request" },
        { role: "bot", content: "I'm sorry about that! I can see order #1026. Would you like a refund or a replacement?", intent: "return_request" },
        { role: "customer", content: "A refund please. It was a gift and I don't want another one.", intent: "return_request" },
        { role: "bot", content: "Done — your refund for Rs. 31,200 has been submitted. You'll get an email confirmation shortly.", intent: "refund_processed" },
      ],
    },
    {
      id: crypto.randomUUID(), storeId: shopifyStoreId,
      customerEmail: "usman.ali@gmail.com", customerName: "Usman Ali",
      status: "closed", intent: "order_status",
      context: { orderNumber: "#1029" },
      startedAt: daysAgo(4, 15), lastMessageAt: daysAgo(4, 16), endedAt: daysAgo(4, 16),
      messages: [
        { role: "customer", content: "Where is my order #1029?", intent: "order_status" },
        { role: "bot", content: "Order #1029 was delivered 3 days ago. Is there anything else I can help with?", intent: "order_status" },
        { role: "customer", content: "No, thanks!", intent: "general" },
      ],
    },
    {
      id: crypto.randomUUID(), storeId: wooStoreId,
      customerEmail: "sana.iqbal@yahoo.com", customerName: "Sana Iqbal",
      status: "closed", intent: "exchange_request",
      context: { orderNumber: "#1012" },
      startedAt: daysAgo(8, 12), lastMessageAt: daysAgo(8, 13), endedAt: daysAgo(8, 13),
      messages: [
        { role: "customer", content: "The bedsheet set is the wrong size. Can I exchange it?", intent: "exchange_request" },
        { role: "bot", content: "Of course. I've started an exchange for order #1012 — our team will email you a pickup label.", intent: "exchange_request" },
      ],
    },
  ]
  for (const session of chatSessionRows) {
    const { messages, ...sessionRow } = session
    await db.insert(s.chatSessions).values(sessionRow)
    await db.insert(s.chatMessages).values(
      messages.map((m) => ({
        sessionId: session.id,
        role: m.role,
        content: m.content,
        intent: m.intent,
        createdAt: session.startedAt,
      }))
    )
  }

  // --- Orders + action logs ---
  const storeIdOf = (k: "shopify" | "woo") => (k === "shopify" ? shopifyStoreId : wooStoreId)
  let orderCounter = 1001
  const actionLogRows: Record<string, unknown>[] = []
  const auditRows: Record<string, unknown>[] = []
  const refundAmountsByStore: Record<string, number> = {}

  for (const spec of ORDER_PLAN) {
    const orderId = crypto.randomUUID()
    const total = totalOf(spec.items)
    const createdAt = daysAgo(spec.daysAgo)
    const orderNumber = `#${orderCounter++}`
    const storeId = storeIdOf(spec.store)
    // Production rules engine logs `orderData.orderId || orderData.id` (the
    // external id, e.g. QML-1001) — action logs must match or timeline lookups fail.
    const externalOrderId = `QML-${orderNumber.slice(1)}`

    await db.insert(s.orders).values({
      id: orderId,
      userId,
      storeId,
      orderId: externalOrderId,
      orderNumber,
      customerEmail: spec.customerEmail,
      customerName: spec.customerName,
      totalAmount: String(total),
      currency: "PKR",
      status: spec.orderStatus,
      financialStatus: spec.financialStatus,
      fulfillmentStatus: spec.orderStatus === "pending" ? "unfulfilled" : "fulfilled",
      lineItems: lineItemsOf(spec.items),
      returnReason: spec.returnReason ?? null,
      returnStatus: spec.returnStatus ?? null,
      isFraud: spec.isFraud ? "true" : "false",
      isSample: "true",
      createdAt,
      updatedAt: createdAt,
    })

    if (spec.outcome && spec.ruleNum) {
      const rule = RULES_SEED.find((r) => r.num === spec.ruleNum)!
      const actionType = spec.outcome === "denied" ? "Auto-deny return" : rule.actions[0].type
      const status = spec.outcome === "denied" ? "success" : "success"
      const isRefund = actionType === "Auto-refund"
      const amount = spec.outcome === "partial_refund" ? (spec.partialAmount ?? total) : total
      if (isRefund && (spec.outcome === "refund" || spec.outcome === "partial_refund")) {
        refundAmountsByStore[storeId] = (refundAmountsByStore[storeId] || 0) + amount
      }
      actionLogRows.push({
        userId,
        storeId,
        orderId: externalOrderId,
        ruleId: null, // filled after rules are inserted
        ruleNum: spec.ruleNum,
        ruleName: rule.name,
        actionType,
        status,
        verified: "true",
        verificationData: {
          amount,
          currency: "PKR",
          outcome: spec.outcome,
          ...(spec.outcome === "exchange" ? { discountPercent: 10 } : {}),
          ...(spec.outcome === "store_credit" ? { creditType: "store_credit" } : {}),
          ...(spec.outcome === "partial_refund" ? { partial: true } : {}),
          ...(spec.outcome === "flagged" ? { queuedForReview: true } : {}),
          ...(spec.outcome === "denied" ? { denied: true } : {}),
        },
        isSample: "true",
        createdAt,
        updatedAt: createdAt,
      })

      const eventFor: Record<string, { event: string; description: string }> = {
        refund: { event: "order.refunded", description: `Auto-refund processed for order ${orderNumber} — Rule: ${rule.name}` },
        partial_refund: { event: "order.refunded", description: `Partial refund of Rs.${amount} processed for order ${orderNumber} — Rule: ${rule.name}` },
        exchange: { event: "return.approved", description: `Exchange offered for order ${orderNumber} with 10% off — Rule: ${rule.name}` },
        store_credit: { event: "return.approved", description: `Store credit issued for order ${orderNumber} — Rule: ${rule.name}` },
        flagged: { event: "order.flagged", description: `Order ${orderNumber} flagged for manual review — Rule: ${rule.name}` },
        denied: { event: "return.rejected", description: `Return denied for order ${orderNumber} — Rule: ${rule.name}` },
      }
      const a = eventFor[spec.outcome]
      auditRows.push({
        userId, storeId, event: a.event, description: a.description,
        metadata: { orderId, orderNumber, ruleId: rule.name, outcome: spec.outcome },
        ipAddress: "127.0.0.1", isSample: "true", createdAt, updatedAt: createdAt,
      })
    }
  }

  // --- The 8 rules (insert, then backfill action_log.ruleId + triggerCount) ---
  const ruleIdByNum = new Map<number, string>()
  for (const rule of RULES_SEED) {
    const ruleId = crypto.randomUUID()
    ruleIdByNum.set(rule.num, ruleId)
    const ruleLogs = actionLogRows.filter((l) => l.ruleNum === rule.num)
    const lastTriggered = ruleLogs.length
      ? ruleLogs.map((l) => l.createdAt).sort().at(-1)
      : null
    await db.insert(s.rules).values({
      id: ruleId,
      userId,
      storeId: null, // apply across all stores
      name: rule.name,
      description: rule.description,
      conditions: rule.conditions,
      actions: rule.actions,
      logic: "all",
      priority: rule.priority,
      status: "active",
      requiredPlan: "pro",
      triggerCount: ruleLogs.length,
      lastTriggeredAt: lastTriggered,
      isSample: "true",
      createdAt: daysAgo(89),
      updatedAt: lastTriggered ?? now,
    })
    auditRows.push({
      userId, event: "rule.created", description: `Rule created: ${rule.name}`,
      metadata: { ruleId, priority: rule.priority }, ipAddress: "127.0.0.1",
      isSample: "true", createdAt: daysAgo(89), updatedAt: daysAgo(89),
    })
  }
  for (const log of actionLogRows) {
    log.ruleId = ruleIdByNum.get(Number(log.ruleNum))
    delete log.ruleNum
  }
  if (actionLogRows.length) await db.insert(s.actionLogs).values(actionLogRows)

  // --- Spend-cap "spent so far" through the real recordRefund service ---
  for (const [storeId, amount] of Object.entries(refundAmountsByStore)) {
    await recordRefund(userId, storeId, amount)
  }

  // --- Extra audit/activity entries (store connections + approvals) ---
  auditRows.push(
    {
      userId, storeId: shopifyStoreId, event: "store.connected", description: "Store connected: Kapda Clothing (Shopify)",
      metadata: { platform: "shopify" }, ipAddress: "127.0.0.1", isSample: "true", createdAt: daysAgo(90), updatedAt: daysAgo(90),
    },
    {
      userId, storeId: wooStoreId, event: "store.connected", description: "Store connected: Noor Home Goods (WooCommerce)",
      metadata: { platform: "woocommerce" }, ipAddress: "127.0.0.1", isSample: "true", createdAt: daysAgo(75), updatedAt: daysAgo(75),
    },
  )

  // Human approvals on `approved` returns — derive order numbers from the plan
  // (numbers are assigned sequentially from #1001 in plan order) instead of
  // hardcoding references that drift when the plan changes.
  const approvedRefs = ORDER_PLAN.map((spec, idx) => ({ spec, number: `#${1001 + idx}` }))
    .filter((x) => x.spec.returnStatus === "approved")
    .slice(-2)
  const approvers = ["Ayesha Malik", "Bilal Ahmed"]
  approvedRefs.forEach((ref, k) => {
    auditRows.push({
      userId, event: "approval.processed",
      description: `Approved & processed refund for order ${ref.number} — approved by ${approvers[k % approvers.length]}`,
      metadata: { orderNumber: ref.number }, ipAddress: "127.0.0.1", isSample: "true",
      createdAt: daysAgo(Math.max(1, ref.spec.daysAgo - 1)), updatedAt: daysAgo(Math.max(1, ref.spec.daysAgo - 1)),
    })
  })
  if (auditRows.length) await db.insert(s.auditLogs).values(auditRows)

  return {
    orders: ORDER_PLAN.length,
    rules: RULES_SEED.length,
    actionLogs: actionLogRows.length,
    auditLogs: auditRows.length,
  }
}

// ---------------------------------------------------------------------------
// Platform-level sample data (superadmin views): merchants, tickets, etc.
// ---------------------------------------------------------------------------

const PLATFORM_MERCHANTS = [
  { name: "Laiba Farooq", email: "laiba@threadsbystudio.pk", plan: "starter", status: "active", stores: 1, orders: 3 },
  { name: "Danish Rehman", email: "danish@karachiCarpets.pk", plan: "starter", status: "active", stores: 1, orders: 2 },
  { name: "Mehak Shah", email: "mehak@petalboutique.pk", plan: "starter", status: "cancelled", stores: 1, orders: 1 },
  { name: "Owais Baig", email: "owais@baigelectronics.pk", plan: "starter", status: "active", stores: 1, orders: 2 },
  { name: "Sidra Kamal", email: "sidra@lumiere.pk", plan: "pro", status: "active", stores: 2, orders: 4 },
  { name: "Faisal Mehmood", email: "faisal@outdoorpakistan.pk", plan: "pro", status: "active", stores: 1, orders: 3 },
  { name: "Areeba Khan", email: "areeba@kidskorner.pk", plan: "pro", status: "active", stores: 2, orders: 3 },
  { name: "Hamza Yousaf", email: "hamza@techmarket.pk", plan: "enterprise", status: "active", stores: 3, orders: 5 },
  { name: "Noor ul Ain", email: "noor@ainjewellers.pk", plan: "enterprise", status: "active", stores: 2, orders: 4 },
  { name: "Zeeshan Butt", email: "zeeshan@sportswearhub.pk", plan: "enterprise", status: "past_due", stores: 2, orders: 3 },
  { name: "Rida Fatima", email: "rida@organicspa.pk", plan: "starter", status: "active", stores: 1, orders: 2 },
]

const PLATFORM_RETURN_REASONS = [
  "Item arrived damaged",
  "Wrong size ordered",
  "Not as described",
  "Changed my mind",
]

export async function seedPlatformSampleData(db: SeedDb, merchantPasswordHash: string) {
  const now = NOW()
  let storeCount = 0
  let orderCount = 0
  let ruleCount = 0
  const ticketUserIds: string[] = []

  let i = 0
  for (const m of PLATFORM_MERCHANTS) {
    i++
    const userId = crypto.randomUUID()
    ticketUserIds.push(userId)
    await db.insert(s.users).values({
      id: userId, email: m.email, name: m.name, passwordHash: merchantPasswordHash,
      isSample: "true", createdAt: daysAgo(30 + i * 3), updatedAt: now,
    })
    await db.insert(s.subscriptions).values({
      userId, lemonSqueezyId: `sample-ls-p${i}`,
      plan: m.plan,
      status: m.status,
      currentPeriodStart: daysAgo(15),
      currentPeriodEnd: daysAhead(15),
      isSample: "true", createdAt: daysAgo(30 + i * 3), updatedAt: now,
    })
    for (let st = 0; st < m.stores; st++) {
      storeCount++
      const storeId = crypto.randomUUID()
      const platform = st % 2 === 0 ? "shopify" : "woocommerce"
      const slug = m.email.split("@")[1].split(".")[0]
      await db.insert(s.stores).values({
        id: storeId, userId,
        name: `${slug} ${st === 0 ? "Main" : `Store ${st + 1}`}`,
        domain: st === 0 ? `${slug}.myshopify.com` : `${slug}-${st + 1}.example.com`,
        platform, accessToken: `sample_token_${slug}_${st}`,
        status: st === m.stores - 1 && m.status === "past_due" ? "error" : "active",
        isSample: "true", createdAt: daysAgo(28 + i), updatedAt: now,
      })
    let lastPltOrderId: string | null = null
    for (let o = 0; o < Math.ceil(m.orders / m.stores); o++) {
      orderCount++
      const storeId2 = storeId
      const days = 5 + ((i * 3 + o * 7) % 70)
      const hasReturn = o % 3 === 0
      const reason = PLATFORM_RETURN_REASONS[(i + o) % 4]
      const amount = 2000 + ((i * 1371 + o * 877) % 22000)
      lastPltOrderId = `PLT-${i}${st}${o}`
      await db.insert(s.orders).values({
        userId, storeId: storeId2,
        orderId: lastPltOrderId,
          orderNumber: `#${2000 + orderCount}`,
          customerEmail: `customer${orderCount}@example.com`,
          customerName: `Customer ${orderCount}`,
          totalAmount: String(amount), currency: "PKR",
          status: hasReturn ? (o % 2 === 0 ? "refunded" : "completed") : "completed",
          financialStatus: hasReturn && o % 2 === 0 ? "refunded" : "paid",
          fulfillmentStatus: "fulfilled",
          lineItems: [{ id: 1, title: `Sample Product ${orderCount}`, sku: `SP-${orderCount}`, quantity: 1, price: amount }],
          returnReason: hasReturn ? reason : null,
          returnStatus: hasReturn ? (o % 4 === 0 ? "auto_approved" : "approved") : null,
          isFraud: "false",
          isSample: "true", createdAt: daysAgo(days), updatedAt: now,
        })
      }
      // One rule for some stores — triggerCount derived from real action logs we insert here
      if (st === 0 && i % 2 === 0 && lastPltOrderId) {
        ruleCount++
        const ruleName = `Auto-approve small returns (Store ${st + 1})`
        const hits = (i % 5) + 1
        const ruleId = crypto.randomUUID()
        await db.insert(s.rules).values({
          id: ruleId,
          userId, storeId: null,
          name: ruleName,
          description: "IF order total less than 2000 THEN auto-refund",
          conditions: [{ field: "order_total", operator: "less_than", value: 2000 }],
          actions: [{ type: "Auto-refund", config: {} }],
          logic: "all", priority: 1, status: "active", requiredPlan: m.plan,
          triggerCount: hits,
          lastTriggeredAt: daysAgo(3),
          isSample: "true", createdAt: daysAgo(20), updatedAt: daysAgo(3 + i),
        })
        for (let h = 0; h < hits; h++) {
          await db.insert(s.actionLogs).values({
            userId, storeId, orderId: lastPltOrderId, ruleId, ruleName,
            actionType: "Auto-refund", status: "success", verified: "true",
            verificationData: { amount: 1900, currency: "PKR", outcome: "refund" },
            isSample: "true", createdAt: daysAgo(3 + h), updatedAt: daysAgo(3 + h),
          })
        }
      }
    }
  }

  // --- 5 support tickets ---
  const tickets = [
    { subject: "WooCommerce order sync stuck", message: "Sync has been spinning for 20 minutes on our WooCommerce store. Orders from last night are not appearing.", category: "integration", priority: "high", status: "open" },
    { subject: "Question about spend cap resets", message: "Do spend caps reset on the calendar month or on our billing anniversary?", category: "billing", priority: "normal", status: "open" },
    { subject: "Rule template suggestion: COD orders", message: "It would be great to have a template that auto-denies returns on cash-on-delivery orders older than 15 days.", category: "feature_request", priority: "low", status: "open" },
    { subject: "Refund email not reaching customer", message: "A customer says they never received the refund confirmation email. Order #2041, yesterday.", category: "general", priority: "high", status: "pending" },
    { subject: "How do I export analytics CSV?", message: "I cannot find the CSV export on the Analytics page for our monthly finance report.", category: "general", priority: "normal", status: "open" },
  ]
  for (let t = 0; t < tickets.length; t++) {
    const tk = tickets[t]
    await db.insert(s.supportTickets).values({
      userId: ticketUserIds[t % ticketUserIds.length],
      subject: tk.subject, message: tk.message, category: tk.category,
      priority: tk.priority, status: tk.status,
      adminResponse: t === 4 ? "Thanks for reaching out — CSV export is available via the Export button on the Analytics page header." : null,
      respondedAt: t === 4 ? daysAgo(1) : null,
      isSample: "true", createdAt: daysAgo(t * 2 + 1), updatedAt: daysAgo(t * 2 + 1),
    })
  }

  // --- Announcements ---
  await db.insert(s.announcements).values([
    {
      title: "Scheduled maintenance — Sunday 2 AM PKT",
      message: "Returns processing may be delayed for up to 30 minutes during database maintenance.",
      type: "maintenance", targetPlans: ["all"], status: "published", publishedAt: daysAgo(2),
      isSample: "true", createdAt: daysAgo(3), updatedAt: daysAgo(2),
    },
    {
      title: "New: AI rule suggestions",
      message: "Pro and Enterprise plans can now generate rule suggestions from their return history.",
      type: "info", targetPlans: ["pro", "enterprise"], status: "published", publishedAt: daysAgo(6),
      isSample: "true", createdAt: daysAgo(7), updatedAt: daysAgo(6),
    },
  ])

  // --- Feature flags ---
  for (const f of [
    { name: "ai_rule_suggestions", displayName: "AI Rule Suggestions", description: "Generate rules from return history using AI", enabled: "true", requiredPlan: "pro" },
    { name: "batch_refunds", displayName: "Batch Refunds", description: "Process multiple refunds in one action", enabled: "false", requiredPlan: "enterprise" },
    { name: "custom_webhooks", displayName: "Custom Webhooks", description: "Advanced webhook payloads and retries", enabled: "true", requiredPlan: "enterprise" },
  ]) {
    await db.insert(s.featureFlags).values({ ...f }).onConflictDoNothing()
  }

  return { merchants: PLATFORM_MERCHANTS.length, stores: storeCount, orders: orderCount, rules: ruleCount, tickets: tickets.length }
}

export async function seedSuperadmin(db: SeedDb) {
  const now = NOW()
  const existing = await db.select().from(s.admins).where(eq(s.admins.email, SUPERADMIN_EMAIL)).limit(1)
  let adminId: string
  if (existing.length > 0) {
    adminId = existing[0].id
    // The demo superadmin email always belongs to the seeder: reset the
    // password and TOTP flag so documented credentials always work,
    // mirroring the merchant demo account adopt-and-reset behavior.
    await db.update(s.admins).set({
      name: "Quilo Demo Admin",
      passwordHash: await bcrypt.hash(SUPERADMIN_PASSWORD, 10),
      totpEnabled: "false", isSample: "true", updatedAt: now,
    }).where(eq(s.admins.id, adminId))
  } else {
    adminId = crypto.randomUUID()
    await db.insert(s.admins).values({
      id: adminId, email: SUPERADMIN_EMAIL, name: "Quilo Demo Admin",
      passwordHash: await bcrypt.hash(SUPERADMIN_PASSWORD, 10),
      totpEnabled: "false", isSample: "true", createdAt: now, updatedAt: now,
    })
  }
  const events = [
    { event: "admin.login", description: "Superadmin logged in" },
    { event: "user.locked", description: "Locked merchant account after suspicious activity" },
    { event: "config.updated", description: "Updated platform configuration" },
    { event: "announcement.published", description: "Published maintenance announcement" },
    { event: "ticket.responded", description: "Responded to support ticket" },
  ]
  for (let e = 0; e < events.length; e++) {
    await db.insert(s.adminAuditLogs).values({
      adminId, event: events[e].event, description: events[e].description,
      ipAddress: "127.0.0.1", isSample: "true",
      createdAt: daysAgo(e + 1), 
    })
  }
  return { email: SUPERADMIN_EMAIL }
}

// ---------------------------------------------------------------------------
// CLI entry
// ---------------------------------------------------------------------------

async function main() {
  await initDatabase()
  const db = getDb()

  console.log("Ensuring global infrastructure (rule definitions, platform config)...")
  await ensureGlobalInfra(db)

  console.log("Wiping previous sample data (is_sample='true')...")
  const wiped = await wipeAllSampleData(db)
  console.log("Wiped:", JSON.stringify(wiped))

  console.log("Seeding demo merchant account...")
  // The designated demo email always belongs to the seeder: if it already
  // exists (e.g. created manually or by the old prototype), reset it fully.
  const existingDemo = await db.select().from(s.users).where(eq(s.users.email, DEMO_EMAIL)).limit(1)
  let demoUserId: string
  if (existingDemo[0]) {
    demoUserId = existingDemo[0].id
    console.log(`  Adopting existing ${DEMO_EMAIL} account and resetting its data...`)
    await db.delete(s.actionLogs).where(eq(s.actionLogs.userId, demoUserId)).catch(() => {})
    await db.delete(s.auditLogs).where(eq(s.auditLogs.userId, demoUserId)).catch(() => {})
    await db.delete(s.orders).where(eq(s.orders.userId, demoUserId)).catch(() => {})
    await db.delete(s.rules).where(eq(s.rules.userId, demoUserId)).catch(() => {})
    await db.delete(s.spendCaps).where(eq(s.spendCaps.userId, demoUserId)).catch(() => {})
    await db.delete(s.integrations).where(eq(s.integrations.userId, demoUserId)).catch(() => {})
    await db.delete(s.teamMembers).where(eq(s.teamMembers.userId, demoUserId)).catch(() => {})
    await db.delete(s.subscriptions).where(eq(s.subscriptions.userId, demoUserId)).catch(() => {})
    await db.delete(s.stores).where(eq(s.stores.userId, demoUserId)).catch(() => {})
    await db.delete(s.supportTickets).where(eq(s.supportTickets.userId, demoUserId)).catch(() => {})
  } else {
    demoUserId = crypto.randomUUID()
  }
  const demoHash = await bcrypt.hash(DEMO_PASSWORD, 12)
  await db
    .update(s.users)
    .set({ name: "Ayesha Malik", passwordHash: demoHash, timezone: "Asia/Karachi", isSample: "true", updatedAt: NOW() })
    .where(eq(s.users.id, demoUserId))
  if (existingDemo.length === 0) {
    await db.insert(s.users).values({
      id: demoUserId, email: DEMO_EMAIL, name: "Ayesha Malik",
      passwordHash: demoHash, timezone: "Asia/Karachi",
      isSample: "true", createdAt: daysAgo(90), updatedAt: NOW(),
    })
  }
  const accountSummary = await seedAccountSampleData(db, demoUserId)

  console.log("Seeding platform merchants + support data...")
  const merchantHash = await bcrypt.hash("SampleMerchant123!", 10)
  const platformSummary = await seedPlatformSampleData(db, merchantHash)

  console.log("Seeding superadmin...")
  await seedSuperadmin(db)

  console.log("\n========================================")
  console.log("  Sample data seeded successfully!")
  console.log("========================================")
  console.log(`  Merchant login : ${DEMO_EMAIL} / ${DEMO_PASSWORD}`)
  console.log(`  Superadmin     : ${SUPERADMIN_EMAIL} / ${SUPERADMIN_PASSWORD}`)
  console.log("----------------------------------------")
  console.log(`  Demo account  : ${accountSummary.orders} orders, ${accountSummary.rules} rules, ${accountSummary.actionLogs} action logs`)
  console.log(`  Platform      : ${platformSummary.merchants} merchants, ${platformSummary.stores} stores, ${platformSummary.orders} orders, ${platformSummary.rules} rules`)
  console.log(`  Support       : ${platformSummary.tickets} tickets`)
  console.log("----------------------------------------")
  console.log("  All seeded rows are marked is_sample='true'.")
  console.log("  Remove them with: npm run seed:reset")
  console.log("========================================\n")
  process.exit(0)
}

// Only run the CLI when executed directly (tsx backend/scripts/seed-demo.ts),
// not when imported as a library by POST /api/demo/seed.
const isDirectRun = Boolean(process.argv[1] && process.argv[1].includes("seed-demo"))
if (isDirectRun) {
  main().catch((err) => {
    console.error("Seed failed:", err)
    process.exit(1)
  })
}
