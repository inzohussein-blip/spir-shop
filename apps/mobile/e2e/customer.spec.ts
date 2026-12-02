import { expect, test } from "@playwright/test"

test.describe("customer app", () => {
  test("home shows the shop with an endless product feed", async ({ page }) => {
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(e.message))
    await page.goto("/")
    await expect(page.getByTestId("product-feed")).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('[data-testid="product-feed"] [data-testid^="product-"]').first()).toBeVisible()
    await expect(page.getByTestId("sale-countdown")).toBeVisible()
    expect(errors).toEqual([])
  })

  test("buy now takes a sale product to a placed cash-on-delivery order", async ({ page }) => {
    await page.goto("/product/rose-eau-de-parfum")
    await expect(page.getByTestId("product-price")).toBeVisible({ timeout: 30_000 })
    await page.getByTestId("buy-now").click()
    await page.waitForURL("**/checkout")
    await page.getByTestId("first-name").fill("زبون تجربة")
    await page.getByTestId("phone").fill("07701234567")
    await page.getByTestId("province").click()
    await page.getByText("بغداد", { exact: true }).last().click()
    await page.getByTestId("city").fill("الكرادة")
    await page.getByTestId("address").fill("قرب ساحة كهرمانة")
    await page.getByTestId("to-payment").click()
    await page.getByTestId("place-order").click()
    await page.waitForURL("**/order/**", { timeout: 30_000 })
    await expect(page.getByText("تم الطلب بنجاح")).toBeVisible()
  })

  test("the cart shows how much is left for free delivery", async ({ page }) => {
    await page.goto("/product/gel-nail-polish")
    await page.getByTestId("add-to-cart").click()
    await page.waitForURL("**/cart")
    await expect(page.getByTestId("free-shipping-bar")).toBeVisible()
    await expect(page.getByTestId("cart-item")).toHaveCount(1)
  })
})
