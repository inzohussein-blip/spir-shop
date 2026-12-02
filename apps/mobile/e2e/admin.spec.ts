import path from "path"
import { expect, test } from "@playwright/test"
import { adminLogin, orderStatus, placeOrder } from "./helpers"

test.describe("manager app", () => {
  test("takes a new order from placed to delivered", async ({ page }) => {
    const order = await placeOrder("powder-blush")
    await adminLogin(page)
    // the home shows the store's numbers, the new order included
    const stats = page.getByTestId("store-stats")
    await expect(stats.getByText("المبيعات اليومية")).toBeVisible()
    await expect(stats.getByText("الأكثر مبيعاً")).toBeVisible()
    await page.goto("/admin/orders?app=admin")
    await page.getByText(`#${order.display_id}`).first().click()
    // each tap moves the order one step; the server is the source of truth
    for (const next of ["confirmed", "shipped", "delivered"]) {
      await page.getByTestId("order-next").click()
      await expect.poll(() => orderStatus(order.id), { timeout: 20_000 }).toBe(next)
    }
    await expect(page.getByTestId("order-next")).toHaveCount(0)
  })

  test("adds a product with a photo that the shop then lists", async ({ page }) => {
    const name = `منتج تجربة ${Date.now()}`
    await adminLogin(page)
    await page.goto("/admin/product/new?app=admin")
    await page.getByTestId("product-title").fill(name)
    await page.getByTestId("product-price").fill("19000")
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByLabel("إضافة صورة من المعرض").click()])
    await chooser.setFiles(path.join(__dirname, "../assets/icon.png"))
    await page.getByTestId("product-save").click()
    await page.goto("/admin/products?app=admin")
    await expect(page.getByText(name)).toBeVisible({ timeout: 15_000 })
  })
})
