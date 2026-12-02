import type { MedusaRequest } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { ADMIN_ORDER_FIELDS, AdminOrderRecord, serializeOrder } from "./admin-orders"
import { AnalyticsOrder, OrderStatus, Period } from "./analytics"
import { tenantFromAdminRequest } from "./tenant"

/** Orders of the selected store since the start of the previous period, shaped for the statistics. */
export async function loadAnalyticsOrders(req: MedusaRequest, period: Period): Promise<AnalyticsOrder[]> {
  const tenant = await tenantFromAdminRequest(req)
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({
    entity: "order",
    fields: ADMIN_ORDER_FIELDS,
    filters: { sales_channel_id: tenant.sales_channel_id, created_at: { $gte: period.previousFrom } },
    pagination: { take: 10000, skip: 0, order: { created_at: "DESC" } },
  })
  return (data as unknown as AdminOrderRecord[]).map((raw) => {
    const o = serializeOrder(raw)
    const a = (raw.shipping_address ?? {}) as Record<string, string | null>
    const items = ((raw.items ?? []) as unknown as ({ product_id?: string | null; product_title?: string | null; title: string; thumbnail?: string | null; quantity: number; unit_price: number } | null)[]).filter(Boolean)
    return {
      id: raw.id,
      display_id: raw.display_id,
      created_at: new Date(raw.created_at).toISOString(),
      total: Number(raw.total ?? 0),
      status: o.current as OrderStatus,
      customer: { name: [a.first_name, a.last_name].filter(Boolean).join(" "), phone: a.phone ?? "" },
      province: a.province ?? "",
      items: items.map((i) => ({
        product_id: i!.product_id ?? null,
        title: i!.product_title ?? i!.title,
        thumbnail: i!.thumbnail ?? null,
        quantity: Number(i!.quantity),
        unit_price: Number(i!.unit_price),
      })),
    }
  })
}

/** Variants of the selected store whose available stock is at or under the threshold, lowest first. */
export async function lowStock(req: MedusaRequest, threshold: number) {
  const tenant = await tenantFromAdminRequest(req)
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data: channels } = await query.graph({ entity: "sales_channel", fields: ["id", "products_link.product_id"], filters: { id: tenant.sales_channel_id } })
  const productIds = ((channels[0]?.products_link ?? []) as { product_id: string }[]).map((l) => l.product_id)
  if (!productIds.length) return []
  const { data } = await query.graph({
    entity: "product_variant",
    fields: ["id", "title", "sku", "product.id", "product.title", "product.thumbnail", "inventory_items.inventory.location_levels.available_quantity"],
    filters: { product_id: productIds, manage_inventory: true },
    pagination: { take: 5000, skip: 0 },
  })
  type V = { id: string; title: string; sku?: string | null; product?: { id: string; title: string; thumbnail?: string | null }; inventory_items?: { inventory?: { location_levels?: { available_quantity?: number }[] } }[] }
  return (data as unknown as V[])
    .map((v) => ({
      variant_id: v.id,
      product_id: v.product?.id ?? "",
      title: v.product?.title ?? "",
      variant: v.title,
      sku: v.sku ?? null,
      thumbnail: v.product?.thumbnail ?? null,
      available: (v.inventory_items ?? []).reduce(
        (n, ii) => n + (ii.inventory?.location_levels ?? []).reduce((m, l) => m + Number(l.available_quantity ?? 0), 0),
        0
      ),
    }))
    .filter((v) => v.available <= threshold)
    .sort((a, b) => a.available - b.available)
    .slice(0, 20)
}
