<p align="center">
  <img src="docs/images/cover.webp" alt="Tactile: كبسة على العنصر، والكود بيتغيّر" width="100%">
</p>

<div dir="rtl">

**عدّل تطبيقك بالكبس عليه.** افتحه على جهازك، اكبس `Alt+T`، واختار أي عنصر: غيّر النص أو اللون أو المسافة، والتعديل بينكتب مباشرة بالكود الحقيقي.

[English](docs/README.en.md)

<p align="center">
  <img src="docs/images/editor.webp" alt="محرّر Tactile فوق صفحة شغّالة" width="100%">
</p>

## التشغيل

بدك [Node.js 18+](https://nodejs.org). جوّا مجلد مشروعك:

<div dir="ltr">

```bash
npm i -D https://codeload.github.com/AbdAlm10/tactile/tar.gz/main
npx tactile init --no-install
npm run dev
```

</div>

افتح التطبيق بالمتصفح واكبس `Alt+T`.

## شو بيعمل

| بدك | اعمل |
|---|---|
| تعدّل نص | دبل كليك عليه واكتب |
| تغيّر خط أو لون أو مسافة | من اللوحة |
| ترتّب أو تنسخ أو تحذف | `Alt+↑↓` أو `Ctrl+D` أو `Delete` |
| ترجع خطوة | `Ctrl+Z` |
| كم تعديل سوا | `Alt+N`، رقّم الأماكن واكتب شو بدك |
| تعديل كبير | **Ask AI** واوصفه بكلامك |
| تلاقي مشاكل التصميم | **Check**، وبعدها **Fix all** |

التعديل العادي فوري وبدون إنترنت. بس Ask AI بدها نموذج: مفتاح API، أو نموذج محلي متل Ollama و LM Studio.

## بيشتغل مع

مشاريع Next.js · Vite (React و Vue و Svelte و Solid) · Astro · Remix · Expo / React Native · HTML عادي

وبيكتب بأسلوب مشروعك: Tailwind أو `style`.

## الأمان

شغّال على جهازك بس (`127.0.0.1`)، وما بينضاف شي لنسخة الإنتاج.

إذا علق شي: `npx tactile doctor`. كل التفاصيل بـ [الدليل الكامل](docs/README.en.md).

## الرخصة

[MIT](LICENSE): استخدمه وعدّله وشاركه.

</div>
