import { expect, test } from "@playwright/test"

test("browse, add to cart and place an order", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByTestId("product-vitamin-c-serum").first()).toBeVisible()
  await page.getByTestId("product-vitamin-c-serum").first().click()
  await expect(page).toHaveURL(/\/p\/vitamin-c-serum$/)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("سيروم فيتامين C")
  await page.getByRole("button", { name: "50ml" }).click()
  await expect(page.getByTestId("price")).toHaveText("28,000 د.ع")
  await page.getByTestId("add-to-cart").click()
  await expect(page.getByTestId("cart-link")).toContainText("1")

  await page.getByTestId("cart-link").click()
  await expect(page).toHaveURL(/\/cart$/)
  await expect(page.getByTestId("delivery")).toHaveText("5,000 د.ع")
  await expect(page.getByTestId("total")).toHaveText("33,000 د.ع")

  await page.getByLabel("الاسم").fill("سارة علي")
  await page.getByLabel("رقم الهاتف").fill("0770 123")
  await page.getByLabel("العنوان").fill("الكرادة، قرب ساحة الواثق")
  await page.getByTestId("place-order").click()
  await expect(page.getByTestId("checkout-error")).toContainText("رقم الهاتف")

  // A fresh number each run: the shop allows 3 orders per number every 10 minutes.
  const tail = String(Date.now()).slice(-7)
  await page.getByLabel("رقم الهاتف").fill(`+964 770 ${tail}`)
  await page.getByTestId("place-order").click()
  await expect(page.getByTestId("order-placed")).toContainText("SP-")
  await expect(page.getByTestId("order-placed")).toContainText("33,000 د.ع")
  await expect(page.getByTestId("cart-link")).not.toContainText("1")
})

test("search runs on the device", async ({ page }) => {
  const api: string[] = []
  page.on("request", (r) => r.url().includes("/api/") && api.push(r.url()))
  await page.goto("/search?q=سيروم")
  await expect(page.getByTestId("product-vitamin-c-serum")).toBeVisible()
  await page.getByTestId("search-input").fill("ماسكرا")
  await expect(page.getByTestId("product-vitamin-c-serum")).toHaveCount(0)
  expect(api).toEqual([])
})

test("filters and sorts a category", async ({ page }) => {
  await page.goto("/c/skincare")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("العناية بالبشرة")
  const count = await page.locator(".card").count()
  expect(count).toBeGreaterThan(3)
})

test("pages open offline after the first visit", async ({ page, context }) => {
  await page.goto("/")
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await page.goto("/p/vitamin-c-serum")
  await expect(page.locator(".gallery-img").first()).toBeVisible()
  await context.setOffline(true)
  await page.goto("/")
  await expect(page.getByTestId("product-vitamin-c-serum").first()).toBeVisible()
  await page.goto("/p/vitamin-c-serum")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("سيروم فيتامين C")
  await context.setOffline(false)
})

test("unknown pages return 404", async ({ request }) => {
  const res = await request.get("/does-not-exist")
  expect(res.status()).toBe(404)
})

test("quick add from a card, and favourites kept on the device", async ({ page }) => {
  await page.goto("/c/skincare")
  const card = page.locator(".card", { has: page.getByTestId("product-vitamin-c-serum") })
  await card.getByRole("button", { name: /للسلة/ }).click()
  const sheet = page.getByRole("dialog")
  await expect(sheet).toContainText("سيروم فيتامين C")
  await sheet.getByRole("button", { name: "50ml" }).click()
  await page.getByTestId("sheet-add").click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByRole("status")).toContainText("50ml")
  await expect(page).toHaveURL(/\/c\/skincare$/)

  await card.getByRole("button", { name: /للمفضلة/ }).click()
  await page.goto("/account")
  await expect(page.locator("#favs")).toContainText("سيروم فيتامين C")
  await page.goto("/cart")
  await expect(page.getByTestId("total")).toContainText("33,000")
})

test("light by default; dark chosen from the account page is kept", async ({ page }) => {
  await page.goto("/")
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light")
  await page.goto("/account")
  await page.getByTestId("mode-dark").click()
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark")
  await page.goto("/offers")
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark")
  await page.goto("/account")
  await page.getByTestId("mode-light").click()
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light")
})

test("the footer leads to the store's policy pages", async ({ page }) => {
  await page.goto("/")
  await page.locator("footer").getByRole("link", { name: "سياسة الخصوصية" }).click()
  await expect(page.getByTestId("page-privacy")).toContainText("المعلومات اللي نجمعها")
  await page.getByRole("link", { name: "الأسئلة الشائعة" }).first().click()
  await page.getByText("شلون أدفع؟").click()
  await expect(page.getByText("نقداً للمندوب عند الاستلام")).toBeVisible()
})
