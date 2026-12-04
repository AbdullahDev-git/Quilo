/**
 * Removes ONLY rows marked is_sample='true'. Real data is never touched.
 */
import { getDb, initDatabase } from "../config/database"
import { wipeAllSampleData, ensureGlobalInfra } from "./seed-demo"

async function main() {
  await initDatabase()
  const db = getDb()

  const counts = await wipeAllSampleData(db)
  // Keep global infra present (rule definitions / platform config are not sample rows)
  await ensureGlobalInfra(db)

  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  console.log("========================================")
  console.log("  Sample data removed (is_sample='true')")
  console.log("========================================")
  for (const [table, n] of Object.entries(counts)) {
    if (n > 0) console.log(`  ${table.padEnd(20)} ${n}`)
  }
  console.log("----------------------------------------")
  console.log(`  Total rows removed: ${total}`)
  console.log("  Rows belonging to real (non-demo) accounts were not touched.")
  console.log("========================================\n")
  process.exit(0)
}

main().catch((err) => {
  console.error("Reset failed:", err)
  process.exit(1)
})
