# Modirino API (Cloudflare Workers + D1)

این سرویس اسکلت اولیه API مدیرینو است. در این نسخه، دریافت پیام متنی ورودی از Telegram Bot webhook و ذخیره گفتگو/پیام در D1 پیاده‌سازی شده است.

## نیازمندی‌ها
- Cloudflare Worker
- Cloudflare D1
- Node.js و Wrangler CLI

## راه‌اندازی
1. یک D1 Database مستقل با نام `modirino-db` بسازید.
2. مقدار `database_id` در `wrangler.toml` را جایگزین کنید.
3. از پوشه backend اجرا کنید: `wrangler d1 execute modirino-db --file=./schema.sql`
4. Secretها را تنظیم کنید:
   - `wrangler secret put BOT_TOKEN`
   - `wrangler secret put BOT_WEBHOOK_SECRET` (حداقل ۳۲ کاراکتر تصادفی)
   - `wrangler secret put ADMIN_API_KEY` (یک کلید مدیریتی قوی و تصادفی)
5. مقدار `ALLOWED_ORIGIN` را با دامنه واقعی سایت هماهنگ کنید.
6. `wrangler deploy` را اجرا کنید.
7. وب‌هوک ربات را با Bot API و هدر `secret_token` برابر `BOT_WEBHOOK_SECRET` تنظیم کنید.

## API
- `GET /api/health` وضعیت سرویس
- `POST /api/telegram/webhook` وب‌هوک امن تلگرام
- `GET /api/conversations` فهرست گفتگوها (نیازمند Bearer ADMIN_API_KEY)
- `GET /api/messages?conversation_id=...` پیام‌های گفتگو

## محدودیت‌های این نسخه
- اتصال حساب شخصی تلگرام هنوز پیاده‌سازی نشده است.
- پاسخ‌دادن از پنل، مدیریت فایل‌ها، ارسال پیام، مدیریت نشست MTProto و رمزنگاری نشست هنوز در نقشه راه هستند.
- برای محیط عملیاتی باید rate limit، مدیریت هویت چندکاربره، ثبت ممیزی، سیاست نگهداری داده و آزمون‌های امنیتی اضافه شوند.
- کلیدها و توکن‌ها را هرگز در فایل‌ها، GitHub یا پیام‌های چت قرار ندهید.

## استقرار خودکار
با تغییر فایل‌های backend، گردش‌کار GitHub Actions استقرار Worker را اجرا می‌کند.
