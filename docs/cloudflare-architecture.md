# بنية المتجر الجديدة على Cloudflare

> مكتوبة 2026-12-16. تحل محل `docs/cloudflare-plan.md` بالقرارات أدناه.
> الثابت الأهم: **أقل استهلاك**. طلبات الزبون قليلة ومخدومة من كاش التطبيق، وطلبات البوتات محدودة بالبوتات المعروفة فقط.

## الخلاصة
| الجزء | القرار | الكلفة على الخطة المجانية |
|---|---|---|
| الموقع والتطبيق | تطبيق ويب واحد (`apps/shop`) صفحاته مبنية مسبقاً كملفات ثابتة | ملفات Workers الثابتة مجانية وبلا حد للطلبات |
| بيانات الكتالوج | ملف `catalog.json` ثابت يتولد وقت النشر | مجاني (ملف ثابت) |
| الصور | R2، بأحجام جاهزة (WebP) | 10 GB تخزين و10 مليون قراءة بالشهر مجاناً |
| الطلبات والحسابات | Worker صغير على `/api/*` فقط | 100 ألف طلب باليوم |
| قاعدة البيانات | **D1** | 5 مليون صف قراءة و100 ألف صف كتابة باليوم، 500 MB للقاعدة |
| بديل Medusa | **API خاص صغير على Hono + D1** | ضمن حدود Workers |

## كيف تبقى الطلبات قليلة
كل طبقة توقف الطلب قبل ما يوصل للي بعدها:

1. **كاش التطبيق (Service Worker):** واجهة التطبيق والكتالوج والصور تنحفظ بالجهاز. فتح التطبيق مرة ثانية ما يطلب شي من الشبكة.
2. **ملفات ثابتة:** كل صفحة منتج وقسم مبنية مسبقاً بـ HTML (حتى Google يقرأها)، والكتالوج ملف JSON. هاي تنخدم من شبكة Cloudflare بدون تشغيل أي كود، وطلباتها [مجانية وبلا حد](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/).
3. **تحديث الكتالوج:** التطبيق يفحص ملف `version.json` (ثابت، مجاني) ويحمّل الكتالوج من جديد بس إذا تغيّر رقمه.
4. **السلة بالجهاز:** الإضافة والحذف والحساب كلها بالتطبيق. الشبكة تُطلب بس عند تثبيت الطلب.
5. **الـ Worker:** يشتغل بس على `/api/*` و`/img/*` (`run_worker_first` في `wrangler.jsonc`). كل الصفحات والملفات تنخدم بدونه. الصور تنقرأ من R2 مرة وحدة وبعدها من كاش Cloudflare (`immutable`)، ومع دومين `media.` ما يشتغل الـ Worker للصور أصلاً.

## البوتات
- `robots.txt` يسمح بس لبوتات البحث المعروفة (Google وBing وYandex وApple) وبوتات نماذج الذكاء الاصطناعي المعروفة (OpenAI وAnthropic وGoogle وPerplexity)، ويمنع الباقي.
- قاعدة WAF بلوحة Cloudflare (مجانية) تحجب أي طلب يعلن إنه بوت وهو مو من [البوتات الموثقة](https://developers.cloudflare.com/ruleset-engine/rules-language/fields/reference/cf.client.bot/):
  ```
  (http.user_agent contains "bot" or http.user_agent contains "crawl" or http.user_agent contains "spider"
   or http.user_agent contains "scrap" or http.user_agent contains "python" or http.user_agent contains "curl"
   or http.user_agent contains "wget" or http.user_agent contains "headless")
  and not cf.client.bot
  ```
  الإجراء: Block. وقاعدة ثانية: Managed Challenge على `/api/` لأي بوت حتى لو موثّق.
- الـ Worker نفسه يرفض بوتات على `/api/*` (احتياط إذا القاعدة ما انضافت).
- بوتات الذكاء الاصطناعي تقرأ `llms.txt`: ملخص المتجر وروابط الأقسام، فما تحتاج تزحف كل الصفحات.

## قاعدة البيانات: D1
| الخيار | داخل Cloudflare | مجاني متاح لنا | ملاحظات |
|---|---|---|---|
| **D1** | نعم | نعم | SQLite، ربط مباشر من الـ Worker بدون شبكة خارجية، بدون رسوم نقل بيانات |
| Durable Objects (SQLite) | نعم | نعم | مناسب لاحقاً لقاعدة لكل متجر إذا كبرت المنصة |
| KV | نعم | نعم | مو قاعدة علاقات: يصلح للإعدادات بس |
| Supabase / Neon (Postgres) | لا | Supabase المجاني محجوز | يحتاج Hyperdrive واتصال خارجي، وكل طلب أبطأ |
| Turso | لا | نعم | SQLite خارجي، حساب وخدمة ثانية بدون فائدة واضحة على D1 |

الحدود الموثقة: [حدود D1](https://developers.cloudflare.com/d1/platform/limits/) و[تسعير D1](https://developers.cloudflare.com/d1/platform/pricing/).
حد 500 MB للقاعدة يكفي آلاف المنتجات ومئات آلاف الطلبات (الصور مو بالقاعدة، بـ R2). القراءة تُحسب بالصفوف، فكل استعلام لازم يمشي على فهرس.

## بديل Medusa: API خاص على Hono
Medusa وأمثاله (Saleor وVendure وSylius) يحتاجون سيرفر شغّال طول الوقت مع Postgres وRedis، فما يشتغلون على Workers. Shopify والخدمات الجاهزة (Commerce Layer وSwell) باشتراك شهري ودفعها ما يناسب العراق.

البديل: API صغير مكتوب لمتجرنا بس، على [Hono](https://hono.dev) (مكتبة توجيه صغيرة تشتغل على Workers) وD1:

| الجزء | يسوي |
|---|---|
| الكتالوج | المنتجات والأنواع والأقسام والماركات والعروض، ويولّد `catalog.json` عند كل تعديل |
| الطلب | يستلم السلة، يعيد حساب الأسعار من القاعدة (ما يثق بأسعار الجهاز)، يثبت طلب دفع عند الاستلام |
| الزبون | الدخول برقم الهاتف أو كوكل، والعناوين، وطلباتي |
| الإدارة | المنتجات والصور والطلبات وحالاتها، لكل متجر بصلاحياته |
| المهام الدورية | Cron للإشعارات والتنظيف |

ينبني آخر شي، بعد ما الواجهة والصور يكتملون.

## التطبيق على الأندرويد
نفس تطبيق الويب يتثبّت كتطبيق (PWA)، ولمتجر Google Play يتغلّف بـ Trusted Web Activity. كود واحد للموقع والتطبيق، والتحديث يوصل بدون نسخة APK جديدة.

## الترتيب
1. [x] تطبيق الويب بصفحات مبنية مسبقاً وكاش بالجهاز (`apps/shop`).
2. [x] الصور على R2 بأحجام جاهزة.
3. [ ] D1 والـ API: **الطلبات جاهزة** (`worker/index.ts` + `migrations/0001_orders.sql`: تحقق من المدخلات، إعادة حساب الأسعار من الكتالوج، حد 3 طلبات لكل رقم بعشر دقايق). الباقي: الدخول، ثم الإدارة.
4. [ ] لوحة الإدارة بنفس التطبيق.
5. [ ] تغليف الأندرويد (TWA) وإطلاقه.

## اللي يحتاجه صاحب المشروع
- حساب Cloudflare مربوط بهذي الجلسة، أو توكن API لـ GitHub Actions (`CLOUDFLARE_API_TOKEN` و`CLOUDFLARE_ACCOUNT_ID`).
- دومين على Cloudflare: الموقع عليه، والصور على `media.<الدومين>`. بدونه يشتغل على `workers.dev`، والصور تمر عبر الـ Worker (أغلى بالطلبات).
- إضافة قاعدتي WAF أعلاه من لوحة Cloudflare: Security ← WAF ← Custom rules.

## تشغيل `apps/shop`
| الأمر | يسوي |
|---|---|
| `npm run build` | يفحص `data/catalog.json`، يبني كل الصفحات HTML ثابتة، ويكتب `robots.txt` و`llms.txt` و`_headers` (و`sitemap.xml` إذا انطى `SITE_URL`) |
| `npm run images` | يحوّل `data/images/*.jpg` إلى WebP بحجمين (`build/media`) |
| `npm run media:local` / `media:remote` | يرفع الصور إلى R2 المحلي / الحقيقي |
| `npx wrangler d1 migrations apply spir-shop --local` | ينشئ جدول الطلبات محلياً |
| `npm run preview` | يشغّل الموقع كما على Cloudflare (`wrangler dev`) |
| `npm test` / `npm run e2e` | اختبارات الحساب والبوتات / اختبارات المتصفح (طلب كامل، بحث، العمل بدون إنترنت) |

تعديل المنتجات حالياً: `data/catalog.json` والصور في `data/images`، ثم بناء ونشر. لوحة الإدارة (الخطوة 4) راح تكتب نفس الملف.

قبل أول نشر: `wrangler r2 bucket create spir-shop-media` و`wrangler d1 create spir-shop`، ونحط `database_id` في `wrangler.jsonc`، ثم `wrangler d1 migrations apply spir-shop --remote` و`npm run media:remote` و`npm run deploy`.
