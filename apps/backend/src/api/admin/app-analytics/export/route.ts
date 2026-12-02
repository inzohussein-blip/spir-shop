import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { loadAnalyticsOrders } from "../../../../lib/admin-analytics"
import { baghdadDay, ordersCsv, periodOf } from "../../../../lib/analytics"

/** GET /admin/app-analytics/export?days=30 - the period's orders as a CSV file that opens in Excel. */
export const GET = async (req: AuthenticatedMedusaRequest, res: MedusaResponse) => {
  const period = periodOf(Number(req.query.days ?? 30))
  const orders = (await loadAnalyticsOrders(req, period)).filter((o) => new Date(o.created_at) >= period.from)
  res.setHeader("Content-Type", "text/csv; charset=utf-8")
  res.setHeader("Content-Disposition", `attachment; filename="orders-${baghdadDay(period.from)}-${baghdadDay(period.to)}.csv"`)
  res.send(ordersCsv(orders))
}
