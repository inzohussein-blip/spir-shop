# الاستضافة: Cloudflare و Supabase

## الخلاصة
| الجزء | وين | ليش |
|---|---|---|
| تطبيق الويب (PWA) | **Cloudflare Pages** | ملفات ثابتة (~5 ميغا)، مجاني وسريع بالعراق |
| الصور | **Cloudflare R2** | تخزين دائم ورخيص، بدون رسوم تحميل |
| قاعدة البيانات | **Supabase** (PostgreSQL) | Medusa يحتاج PostgreSQL، وSupabase يوفره مع نسخ احتياطي |
| السيرفر (Medusa + لوحة التحكم) | **Railway** (موصى بيه) أو **Cloudflare Containers** (تجريبي) | انظر تحت |

### ليش السيرفر ما يشتغل على Cloudflare Workers العادية؟
- السيرفر برنامج Node.js كامل (~400 ميغا مع مكتباته)، و Workers حدها 10 ميغا وما تشغّل Node كامل.
- يحتاج يشتغل طول الوقت: تذكير السلة كل 30 دقيقة، إشعارات الطلبات، بوت تلكرام.
- البديل بـ Cloudflare هو **Containers** (تجريبي، يحتاج اشتراك Workers Paid بـ 5$ شهرياً + كلفة التشغيل). الملفات جاهزة بـ `deploy/cloudflare-backend/`، بس Railway أبسط وأثبت حالياً.

---

## 1) قاعدة البيانات على Supabase
1. supabase.com ← New project ← الاسم `spir-shop` ← المنطقة **Frankfurt (eu-central-1)** ← احفظ كلمة مرور قاعدة البيانات.
2. Project ← **Connect** ← **Session pooler** (يشتغل على IPv4) ← انسخ الرابط:
   `postgresql://postgres.<ref>:<PASSWORD>@aws-0-eu-central-1.pooler.supabase.com:5432/postgres`
3. بـ Railway ← خدمة `backend` ← Variables ← غيّر `DATABASE_URL` لهذا الرابط (ضع كلمة المرور مكان `<PASSWORD>`).
4. النشر الجاي ينشئ الجداول تلقائياً (migrations)، ومع `SEED_DEMO=true` يضيف البيانات التجريبية.
- **لا تستخدم** Transaction pooler (المنفذ 6543): Medusa يحتاج Session.
- الاتصال مشفّر تلقائياً (SSL). لإيقافه محلياً: `DATABASE_SSL=false`.
- يفضّل تنقل خدمة Railway لمنطقة أوروبا (Settings ← Region ← Europe West) حتى تكون قريبة من قاعدة البيانات.
- البيانات الحالية بـ Railway Postgres: إذا تريد تنقلها بدل البدء من جديد: `pg_dump` من Railway ثم `psql` لـ Supabase.

## 2) الصور على Cloudflare R2
1. Cloudflare ← R2 ← Create bucket ← `spir-shop-media`.
2. Bucket ← Settings ← **Public access** ← فعّل `r2.dev` أو اربط دومين (مثل `media.yourdomain.com`).
3. R2 ← Manage API tokens ← Create (Object Read & Write لهذا الـ bucket).
4. متغيرات السيرفر:
   ```
   S3_BUCKET=spir-shop-media
   S3_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com
   S3_FILE_URL=https://media.yourdomain.com      (أو رابط r2.dev)
   S3_ACCESS_KEY_ID=...
   S3_SECRET_ACCESS_KEY=...
   S3_REGION=auto
   ```
   بدون `S3_BUCKET` الصور تبقى على قرص السيرفر (volume بـ Railway).

## 3) تطبيق الويب على Cloudflare Pages
**تلقائياً من GitHub** (`.github/workflows/web-cloudflare.yml`):
1. Cloudflare ← My Profile ← API Tokens ← Create ← قالب «Edit Cloudflare Workers» أو صلاحية **Cloudflare Pages: Edit**.
2. GitHub ← Settings ← Secrets and variables ← Actions:
   - Secrets: `CLOUDFLARE_API_TOKEN` و `CLOUDFLARE_ACCOUNT_ID`
   - Variables: `EXPO_PUBLIC_MEDUSA_BACKEND_URL` (رابط السيرفر)
3. كل تعديل على `apps/mobile` ينشر نسخة جديدة. متجر ثاني: Actions ← «Web app (Cloudflare Pages)» ← Run workflow ← `store`.

**يدوياً:**
```bash
cd apps/mobile
EXPO_PUBLIC_MEDUSA_BACKEND_URL=https://api.yourdomain.com npx expo export -p web
npx wrangler pages deploy dist --project-name spir-shop-web
```
- الملفات `public/_headers` و `public/_redirects` تضبط الكاش وروابط الصفحات.
- بعد النشر أضف رابط Pages (أو دومينك) لمتغيرات السيرفر: `STORE_CORS` و `AUTH_CORS` و `WEB_APP_URLS`.

## 4) (اختياري) السيرفر على Cloudflare Containers
```bash
cd deploy/cloudflare-backend
npm install
npx wrangler secret put DATABASE_URL        # رابط Supabase
npx wrangler secret put REDIS_URL           # مثلاً Upstash (rediss://...)
npx wrangler secret put JWT_SECRET
npx wrangler secret put COOKIE_SECRET
npx wrangler secret put ADMIN_EMAIL
npx wrangler secret put ADMIN_PASSWORD
npx wrangler secret put S3_ACCESS_KEY_ID
npx wrangler secret put S3_SECRET_ACCESS_KEY
npx wrangler deploy
```
- يحتاج Docker على الجهاز اللي ينشر (wrangler يبني نفس `Dockerfile.backend`).
- الـ R2 إجباري هنا لأن الـ Container ما عنده قرص دائم.
- مهمة كل 10 دقائق تبقي السيرفر صاحي حتى تشتغل التذكيرات.

---

## 5) تسجيل الدخول بحساب Google
1. console.cloud.google.com ← مشروع جديد ← **APIs & Services ← OAuth consent screen**: النوع External، اسم التطبيق، البريد.
2. **Credentials ← Create credentials ← OAuth client ID** ← النوع **Web application**.
3. **Authorized redirect URIs** أضف:
   `https://<رابط السيرفر>/mobile/auth/google/callback`
4. متغيرات السيرفر:
   ```
   GOOGLE_CLIENT_ID=....apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=...
   WEB_APP_URLS=https://spir-shop-web.pages.dev     (روابط نسخ الويب، مفصولة بفاصلة)
   ```
5. بعد النشر يظهر زر «سجّل دخولك بحساب Google» بصفحة «حسابي» تلقائياً.

**كيف يشتغل:** الزبون يدخل بحساب Google، وأول مرة يطلب منه الاسم ورقم الهاتف (بدون رسالة تحقق، الرقم للتواصل وتأكيد الطلب). الطلبات تنربط بحسابه وتظهر بأي جهاز يدخل منه. الطلب بدون حساب يبقى ممكن.
