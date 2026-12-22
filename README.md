# POS Store

برنامج نقطة البيع والصيانة للمحل، بـ React Native. نفس الكود بيشتغل على الويب، ولاحقاً على الموبايل.

هذا المشروع نقل لبرنامج الفلتر الأصلي بنفس الشاشات والكلام والحسابات.

## التشغيل

```bash
npm install
npm run web
```

بدون ملف `.env` البرنامج بيشتغل محلياً، والبيانات بتنحفظ على نفس الجهاز. لربط Supabase انسخ `.env.example` باسم `.env` وعبّي القيم.

## الفحص

```bash
npm run typecheck
npm run lint
npm test
npm run build
```
