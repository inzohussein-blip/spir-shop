import type { Page } from "@playwright/test"

export const BACKEND = process.env.E2E_BACKEND_URL || "http://localhost:9000"
export const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || "admin@spir.test"
export const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || "Admin-12345"

/** Places a cash-on-delivery order through the store API, like the customer app. */
export async function placeOrder(handle: string) {
  const { publishable_key: pk } = await (await fetch(`${BACKEND}/mobile/config`)).json()
  const H = { "content-type": "application/json", "x-publishable-api-key": pk }
  const call = async (path: string, body?: unknown, method = body ? "POST" : "GET") => {
    const r = await fetch(BACKEND + path, { method, headers: H, body: body ? JSON.stringify(body) : undefined })
    const json = await r.json()
    if (!r.ok) throw new Error(`${path}: ${JSON.stringify(json)}`)
    return json
  }
  const { regions } = await call("/store/regions")
  const { products } = await call(`/store/products?handle=${handle}&region_id=${regions[0].id}&fields=*variants`)
  const { cart } = await call("/store/carts", { region_id: regions[0].id })
  await call(`/store/carts/${cart.id}/line-items`, { variant_id: products[0].variants[0].id, quantity: 1 })
  await call(`/store/carts/${cart.id}`, {
    email: "e2e@example.com",
    shipping_address: { first_name: "زبون", last_name: "تجربة", phone: "07701234567", address_1: "الكرادة", city: "بغداد", province: "بغداد", country_code: "iq" },
  })
  const { shipping_options } = await call(`/store/shipping-options?cart_id=${cart.id}`)
  await call(`/store/carts/${cart.id}/shipping-methods`, { option_id: shipping_options[0].id })
  const { payment_collection } = await call("/store/payment-collections", { cart_id: cart.id })
  await call(`/store/payment-collections/${payment_collection.id}/payment-sessions`, { provider_id: "pp_system_default" })
  const done = await call(`/store/carts/${cart.id}/complete`, {})
  return done.order as { id: string; display_id: number }
}

/** Logs into the manager app (web build opened with ?app=admin). */
export async function adminLogin(page: Page) {
  page.on("dialog", (d) => d.accept())
  await page.goto("/admin?app=admin")
  await page.fill('[data-testid="login-email"]', ADMIN_EMAIL)
  await page.fill('[data-testid="login-password"]', ADMIN_PASSWORD)
  await page.click('[data-testid="login-submit"]')
  await page.waitForSelector('[data-testid="today-orders"]', { timeout: 30_000 })
}

/** The order's status as the customer app sees it (placed, confirmed, shipped, delivered, canceled). */
export async function orderStatus(orderId: string): Promise<string> {
  const { publishable_key: pk } = await (await fetch(`${BACKEND}/mobile/config`)).json()
  const r = await fetch(`${BACKEND}/store/app-orders?ids=${orderId}`, { headers: { "x-publishable-api-key": pk } })
  const { orders } = await r.json()
  return orders[0]?.current ?? "missing"
}
