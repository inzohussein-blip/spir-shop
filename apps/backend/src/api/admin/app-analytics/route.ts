import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { loadAnalyticsOrders, lowStock } from "../../../lib/admin-analytics"
import { computeAnalytics, periodOf } from "../../../lib/analytics"

/** Stock at or under this many pieces shows in "running out" (env LOW_STOCK_THRESHOLD). */
const threshold = () => Math.max(0, Number(process.env.LOW_STOCK_THRESHOLD ?? 5) || 0)

/**
 * GET /admin/app-analytics?days=30 - the dashboard of the selected store
 * (x-tenant-id): totals with the change against the previous period, sales
 * per day, orders per status, best sellers and customers, provinces, latest
 * orders, and products running out of stock.
 */
export const GET = async (req: AuthenticatedMedusaRequest, res: MedusaResponse) => {
  const period = periodOf(Number(req.query.days ?? 30))
  const [orders, low] = await Promise.all([loadAnalyticsOrders(req, period), lowStock(req, threshold())])
  res.json({ ...computeAnalytics(orders, period), low_stock: low, low_stock_threshold: threshold() })
}
