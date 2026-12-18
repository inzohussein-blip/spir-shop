# متجر سبير

متجر مستحضرات تجميل عراقي باللغة العربية، مبني بالكامل على كلاودفلير:
عامل واحد (Worker) مع قاعدة بيانات D1 ومخزن صور R2. الصفحات تُبنى مسبقاً وتُقدَّم من
الذاكرة المؤقتة، لذلك الاستهلاك قليل جداً.

- الموقع الحالي: https://spir-shop.inzohussein.workers.dev
- الشيفرة: مجلد `apps/shop`
- شرح البنية: `docs/cloudflare-architecture.md`

## التشغيل على الجهاز

```bash
npm install
cd apps/shop
npm run db:local   # تجهيز قاعدة بيانات محلية
npm run dev        # تشغيل الواجهة
```

## الفحص

```bash
cd apps/shop
npm run typecheck
npm test
npm run e2e -- --trace off
```

## النشر

النشر تلقائي عبر GitHub Actions (الملف `.github/workflows/shop-deploy.yml`) عند كل
دفع لتعديلات داخل `apps/shop`، بعد إضافة مفتاح كلاودفلير ورقم الحساب في إعدادات المستودع.
