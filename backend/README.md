# مدیرینو PRO — Backend

داشبورد فارسی RTL برای دریافت پیام‌های ربات تلگرام و پیام‌های منتخب حساب Telegram Business با GitHub Pages، Cloudflare Workers و D1.

## Telegram Business VPN Secretary
- وب‌هوک رویدادهای `business_connection`، `business_message` و رویدادهای ویرایش/حذف را می‌پذیرد.
- مجوز `can_reply` و فعال‌بودن Business Connection قبل از پاسخ بررسی می‌شود.
- فقط پیام متنی به مدل Workers AI برای تشخیص ارتباط با VPN داده می‌شود.
- پیام غیرمرتبط با VPN در D1 ذخیره نمی‌شود و پاسخی دریافت نمی‌کند.
- پیام مرتبط با VPN در صندوق ورودی با منبع «پیوی شخصی تلگرام» ذخیره می‌شود.
- پاسخ عادی فقط در حالت ترکیبی و با مجوز `can_reply` ارسال می‌شود؛ پرداخت، شکایت، موضوع حساس و موارد فوری به مدیر ارجاع می‌شوند.
- پاسخ دستی پنل از طریق `business_connection_id` ارسال می‌شود.
- منشی به‌صورت پیش‌فرض خاموش است و فقط مالک می‌تواند آن را فعال کند.

## راه‌اندازی
1. در @BotFather قابلیت Business / Secretary Mode را برای ربات فعال کنید.
2. حساب مالک از مسیر Telegram Settings → Telegram Business → Chatbots ربات را متصل کند.
3. چت‌های خصوصی موردنظر را انتخاب و مجوز پاسخ‌گویی را بدهد.
4. پس از استقرار، وب‌هوک را دوباره از پنل مدیریت تلگرام ثبت کنید تا `allowed_updates` شامل Business updateها شود.
5. در تنظیمات مدیرینو، منشی VPN را روشن کنید.

## Secrets و Bindingهای Worker
Secrets موجود را حفظ کنید:
- `BOT_TOKEN`
- `BOT_WEBHOOK_SECRET`
- `ADMIN_API_KEY`

Binding:
- `DB` به دیتابیس modirino-db
- `AI` به Workers AI

Variable:
- `ALLOWED_ORIGIN=https://vipvpn0511.github.io`

## APIهای افزوده
- GET `/api/admin/telegram/business-status` (مالک)
- POST `/api/admin/telegram/business-settings` با `{ "enabled": true|false }` (مالک)
- POST `/api/admin/telegram/set-webhook` (مالک؛ ثبت Business updateها)

## محدودیت‌ها
- اتصال Business باید شخصاً توسط مالک در تلگرام تأیید شود؛ کد یا رمز ورود حساب تلگرام لازم نیست.
- دسترسی واقعی به چت‌ها تابع محدوده انتخاب‌شده توسط مالک در Telegram Business و حقوقی است که تلگرام به ربات می‌دهد.
- این نسخه فقط پیام متنی را تحلیل می‌کند؛ رسانه و فایل در منشی Business هنوز پردازش نمی‌شوند.
- فعال‌سازی منشی در پنل به معنی اتصال حساب نیست؛ وضعیت اتصال و مجوز پاسخ‌گویی جداگانه بررسی می‌شوند.
- قیمت‌های راهنمای هوش مصنوعی باید پیش از استفاده تجاری توسط مالک بازبینی شوند.
