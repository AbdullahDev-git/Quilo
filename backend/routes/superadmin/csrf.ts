import { Router } from "express"
import { authenticateSuperadmin, SuperadminAuthRequest } from "../../middleware/superadmin-auth"
import { generateSuperadminCsrfToken } from "../../middleware/csrf"

const router = Router()

// Get CSRF token for the current authenticated superadmin session
router.get("/csrf-token", authenticateSuperadmin, async (req: SuperadminAuthRequest, res) => {
  const sessionId = req.cookies?.superadmin_session || ""
  const token = await generateSuperadminCsrfToken(sessionId)
  res.json({ csrfToken: token })
})

export default router