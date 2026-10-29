import { Router } from "express"
import { authenticate, AuthRequest } from "../middleware/auth"
import { generateCsrfToken } from "../middleware/csrf"

const router = Router()

// Get CSRF token for the current authenticated session
router.get("/csrf-token", authenticate, async (req: AuthRequest, res) => {
  const sessionId = req.cookies?.session || ""
  const token = await generateCsrfToken(sessionId)
  res.json({ csrfToken: token })
})

export default router