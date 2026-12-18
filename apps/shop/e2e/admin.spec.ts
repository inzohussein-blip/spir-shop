import { expect, test } from "@playwright/test"

const phone = () => `0770${String(Date.now()).slice(-7)}`

test("a customer signs up, orders, and sees the order in their account", async ({ page }) => {
  const mine = phone()
  await page.goto("/account")
  await page.getByRole("tab", { name: "حساب جديد" }).click()
  await page.getByLabel("الاسم").fill("زينب")
  await page.getByLabel("رقم الهاتف").fill(mine)
  await page.getByLabel("كلمة السر").fill("short")
  await page.getByTestId("auth-submit").click()
  await expect(page.getByRole("alert")).toContainText("8 أحرف")
  await page.getByLabel("كلمة السر").fill("zainab-secret-1")
  await page.getByTestId("auth-submit").click()
  await expect(page.getByTestId("account")).toContainText("أهلاً زينب")

  await page.goto("/p/rose-water-toner")
  await page.getByTestId("add-to-cart").click()
  await page.goto("/cart")
  await expect(page.getByLabel("رقم الهاتف")).toHaveValue(mine)
  await page.getByLabel("العنوان").fill("المنصور، شارع 14 رمضان")
  await page.getByTestId("place-order").click()
  const placed = page.getByTestId("order-placed")
  await expect(placed).toContainText("SP-")
  const id = (await placed.textContent())!.match(/SP-[A-Z0-9]+/)![0]

  await page.goto("/account")
  await expect(page.getByTestId("account")).toContainText(id)
  await expect(page.getByTestId(`my-order-${id}`)).toContainText("جديد")

  // order again from the account page
  await page.getByTestId(`my-order-${id}`).getByTestId("reorder").click()
  await page.goto("/cart")
  await expect(page.getByTestId("line-rose-water-toner")).toBeVisible()

  // change the name
  await page.goto("/account")
  await page.getByText("الاسم", { exact: true }).first().click()
  await page.getByTestId("profile-name").fill("زينب علي")
  await page.getByTestId("save-name").click()
  await expect(page.locator("h1")).toHaveText("أهلاً زينب علي")
  await page.getByTestId("logout").click()
  await expect(page.getByRole("tab", { name: "تسجيل الدخول" })).toBeVisible()

  // wrong password is refused
  await page.getByLabel("رقم الهاتف").fill(mine)
  await page.getByLabel("كلمة السر").fill("not-the-password")
  await page.getByTestId("auth-submit").click()
  await expect(page.getByRole("alert")).toContainText("غير صحيحة")

  // she deletes her account: it can no longer sign in
  await page.getByLabel("كلمة السر").fill("zainab-secret-1")
  await page.getByTestId("auth-submit").click()
  await page.getByText("حذف الحساب", { exact: true }).click()
  await page.getByLabel("كلمة السر للتأكيد").fill("zainab-secret-1")
  page.once("dialog", (d) => d.accept())
  await page.getByTestId("delete-account").click()
  await expect(page.getByRole("tab", { name: "تسجيل الدخول" })).toBeVisible()
  await page.getByLabel("رقم الهاتف").fill(mine)
  await page.getByLabel("كلمة السر").fill("zainab-secret-1")
  await page.getByTestId("auth-submit").click()
  await expect(page.getByRole("alert")).toContainText("غير صحيحة")
})

test("the API refuses admin calls without a staff session", async ({ request }) => {
  const ua = { "user-agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36" }
  expect((await request.get("/api/admin/orders", { headers: ua })).status()).toBe(401)
  expect((await request.get("/api/admin/orders", { headers: { "user-agent": "curl/8" } })).status()).toBe(403)
})

test("the owner sets up the panel, handles an order and publishes a price change", async ({ page, browser }) => {
  // an order to handle
  await page.goto("/p/vitamin-c-serum")
  await page.getByTestId("add-to-cart").click()
  await page.goto("/cart")
  await page.getByLabel("الاسم").fill("حوراء")
  await page.getByLabel("رقم الهاتف").fill(phone())
  await page.getByLabel("العنوان").fill("زيونة قرب المول")
  await page.getByTestId("place-order").click()
  const id = (await page.getByTestId("order-placed").textContent())!.match(/SP-[A-Z0-9]+/)![0]

  // first owner account with the one-time setup code
  await page.goto("/admin")
  await page.getByLabel("رمز الإعداد").fill("e2e-setup")
  await page.getByLabel("الاسم").fill("صاحب المتجر")
  await page.getByLabel("رقم الهاتف").fill("07700000001")
  await page.getByLabel("كلمة السر").fill("owner-password-1")
  await page.getByTestId("auth-submit").click()
  await page.getByRole("link", { name: "الطلبات", exact: true }).click()

  const card = page.getByTestId(`order-${id}`)
  await expect(card).toBeVisible()
  await card.getByRole("button").first().click()
  await card.getByTestId("order-next").click()
  await expect(card).toContainText("مؤكَّد")

  // edit a price and add a photo, then publish
  await page.goto("/admin#products")
  await page.getByTestId("edit-clay-face-mask").click()
  await page.getByLabel("سعر الخصم للنوع الأول (فارغ = بدون خصم)").fill("11000")
  const photos = await page.locator(".photo:not(.add)").count()
  await page.getByTestId("photo-input").setInputFiles("data/images/clay-face-mask-2.jpg")
  await expect(page.locator(".photo:not(.add)")).toHaveCount(photos + 1)
  await page.getByTestId("save-product").click()
  await expect(page.getByTestId("edit-clay-face-mask")).toBeVisible()

  // the store's look: a blue palette, then publish everything together
  await page.goto("/admin#store")
  await page.getByRole("button", { name: "أزرق" }).click()
  await page.getByTestId("save-look").click()
  await expect(page.getByText("انحفظ ✓")).toBeVisible()
  await page.goto("/admin#store/info")
  await page.getByTestId("info-whatsapp").fill("0770 111 2233")
  await page.getByTestId("save-info").click()
  await expect(page.getByText("انحفظ ✓")).toBeVisible()
  await page.getByTestId("admin-me").click()
  await expect(page.getByTestId("admin-logout")).toBeVisible()
  await page.getByTestId("publish").click()
  await expect(page.getByText("منشور ✓")).toBeVisible()

  // a new visitor sees the published price
  const fresh = await browser.newPage()
  await fresh.goto("/p/clay-face-mask")
  await expect(fresh.getByTestId("price")).toHaveText("11,000 د.ع")
  await expect(fresh.locator(".gallery-img")).toHaveCount(photos + 1)
  await expect.poll(() => fresh.locator("style#look").evaluate((e) => e.textContent)).toContain("#2563eb")
  await fresh.goto("/contact")
  await expect(fresh.getByTestId("page-contact").locator('a[href^="https://wa.me/9647701112233"]')).toBeVisible()
  await fresh.close()
})
