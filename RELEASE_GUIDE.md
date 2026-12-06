# راهنمای انتشار و نسخه‌گذاری — Aure Maktabkhooneh Downloader

این سند مراحل رسمی، قوانین و چک‌لیست آماده‌سازی و انتشار نسخه جدید افزونه **Aure Maktabkhooneh Downloader** برای مرورگرهای **Google Chrome** و **Mozilla Firefox** را مشخص می‌کند.

---

## ۱. فایل‌های مرتبط با انتشار

برای هر انتشار جدید، بررسی و بروزرسانی فایل‌های زیر انجام می‌شود:

| فایل | نوع | کاربرد | بخش‌های کلیدی |
| :--- | :--- | :--- | :--- |
| [`manifest.base.json`](file:///manifest.base.json) | مانیفست پایه | منبع اصلی متادیتای افزونه برای کروم و فایرفاکس | `"version"` |
| [`package.json`](file:///package.json) | مانیفست پروژه | هماهنگی شماره نسخه پکیج با نسخه افزونه | `"version"` |
| [`RELEASE_NOTES.md`](file:///RELEASE_NOTES.md) | یادداشت انتشار | متن صفحه GitHub Release (استفاده مستقیم توسط GitHub Actions) | خلاصه نسخه، ویژگی‌های جدید، بهبودها، رفع اشکالات، راهنمای دانلود و نصب |
| [`.github/workflows/release.yml`](file:///.github/workflows/release.yml) | ورک‌فلو CI/CD | ساخت، بررسی، بسته‌بندی و انتشار خودکار در GitHub Releases | تریگر روی تگ `v*.*.*` |

---

## ۲. قوانین و استانداردها

### ۲.۱ لحن عمومی و ساده (فارسی)
* **مخاطب هدف:** متن فایل [`RELEASE_NOTES.md`](file:///RELEASE_NOTES.md) برای کاربران نهایی نوشته می‌شود.
* **پرهیز از جزئیات فنی داخلی:** از ذکر نام فایل‌ها، توابع داخلی یا اصطلاحات پیچیده فنی خودداری کنید و به‌جای آن روی **نتیجه ملموس برای کاربر** تمرکز کنید (مثلاً به جای «بهبود مدیریت صف در پس‌زمینه»، بنویسید «دانلود همزمان فایل‌ها پایدارتر و سریع‌تر شد»).

### ۲.۲ فرمت نسخه‌گذاری و نام فایل‌ها
* **فرمت نسخه (SemVer):** `X.Y.Z` (مانند `1.0.0`، `1.1.0`، `1.0.1`).
* **فرمت تگ گیت:** `vX.Y.Z` (مانند `v1.0.0`).
* **نام فایل‌های خروجی ZIP:**
  * کروم: `mktb-dl-chrome-v<version>.zip`
  * فایرفاکس: `mktb-dl-firefox-v<version>.zip`

---

## ۳. مراحل آماده‌سازی نسخه جدید

### مرحله ۱: بروزرسانی نسخه
شماره نسخه را در [`manifest.base.json`](file:///manifest.base.json) و [`package.json`](file:///package.json) به نسخه جدید تغییر دهید:

```json
{
  "version": "1.0.0"
}
```

### مرحله ۲: بروزرسانی یادداشت انتشار
فایل [`RELEASE_NOTES.md`](file:///RELEASE_NOTES.md) را ویرایش کنید:
* عنوان را به `# Aure Maktabkhooneh Downloader v<version>` تغییر دهید.
* خلاصه‌ای ۱ تا ۲ جمله‌ای از تغییرات اصلی بنویسید.
* تغییرات را در بخش‌های `## ویژگی‌های جدید`، `## بهبودها` و `## رفع اشکالات` دسته‌بندی کنید.
* نام فایل‌های ZIP در بخش `## دانلود و نصب` را با نسخه جدید هماهنگ کنید (`mktb-dl-chrome-v<version>.zip` و `mktb-dl-firefox-v<version>.zip`).

---

## ۴. چک‌لیست بررسی پیش از انتشار

پیش از زدن تگ و انتشار، دستورات زیر را اجرا و بررسی کنید:

```bash
# ۱. بررسی کیفیت کد و تست‌ها
bun run lint
bun run test

# ۲. بررسی تایپ‌اسکریپت و ساخت نسخه کروم و فایرفاکس
bun run build

# ۳. تولید فایل‌های ZIP
bun run package
```

- [ ] **سلامت کد و تست‌ها:** `bun run lint` و `bun run test` بدون خطا اجرا شوند.
- [ ] **ساخت موفق:** `bun run build` بدون خطا اجرا شده و خروجی‌های `dist/chrome` و `dist/firefox` ساخته شوند.
- [ ] **بررسی مانیفست‌ها:**
  - مقدار `"version"` در `dist/chrome/manifest.json` و `dist/firefox/manifest.json` با نسخه جدید برابر باشد.
- [ ] **تست دستی در کروم:** پوشه `dist/chrome` را در `chrome://extensions` به صورت Load unpacked بارگذاری و تست کنید.
- [ ] **تست دستی در فایرفاکس:** فایل `dist/firefox/manifest.json` را در `about:debugging#/runtime/this-firefox` به صورت Load Temporary Add-on بارگذاری و تست کنید.

---

## ۵. انتشار خودکار با GitHub Actions

ورک‌فلو [`.github/workflows/release.yml`](file:///.github/workflows/release.yml) فرآیند ساخت و انتشار را به‌صورت خودکار انجام می‌دهد.

برای انتشار نسخه جدید:

1. تغییرات آماده‌شده را کامیت و پوش کنید:
   ```bash
   git add manifest.base.json package.json RELEASE_NOTES.md
   git commit -m "[RELEASE] prepare version 1.0.0"
   git push origin main
   ```

2. تگ نسخه را ایجاد و پوش کنید:
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```

3. پس از پوش تگ، GitHub Actions به‌صورت خودکار:
   - فرمت تگ و وجود فایل [`RELEASE_NOTES.md`](file:///RELEASE_NOTES.md) را بررسی می‌کند.
   - نسخه داخل [`manifest.base.json`](file:///manifest.base.json) را با تگ هماهنگ می‌کند.
   - دستورات `bun run lint`، `bun run test` و `bun run build` را اجرا می‌کند.
   - فایل‌های خروجی کروم و فایرفاکس و تطابق نسخه مانیفست‌ها را تایید می‌کند.
   - فایل‌های `mktb-dl-chrome-v<version>.zip` و `mktb-dl-firefox-v<version>.zip` را می‌سازد.
   - یک GitHub Release جدید با هر دو فایل ZIP و متن [`RELEASE_NOTES.md`](file:///RELEASE_NOTES.md) منتشر می‌کند.
