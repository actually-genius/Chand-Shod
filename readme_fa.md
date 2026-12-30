# چند شد؟ (Chand Shod?) نسخه ۲.۰

موتور استخراج نرخ لحظه‌ای ارز، رمزارز، طلا و سکه از شبکه **TGJU** بر پایه‌ی **Bun**، **TypeScript** و **Hono** همراه با وب‌سرویس REST، داشبورد وب دوزبانه (فارسی راست‌به‌چپ و انگلیسی)، ذخیره‌سازی پایدار ضد ری‌استارت، استقرار داکر و پشتیبانی از پلن رایگان Vercel.

- **نسخه آنلاین (Vercel):** [https://chand-shod.vercel.app](https://chand-shod.vercel.app)
- **مستندات انگلیسی:** [README.md](README.md)
- **راهنمای کامل استقرار و جمع‌آوری نسخه ۱.۰ (فارسی):** [docs/DEPLOYMENT_FA.md](docs/DEPLOYMENT_FA.md)
- **راهنمای کامل استقرار و جمع‌آوری نسخه ۱.۰ (انگلیسی):** [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)

---

## پیش‌نمایش رابط کاربری

### داشبورد عمومی نرخ‌ها

| داشبورد بازارها (حالت تیره) | مقایسه اختلاف نرخ صرافی‌ها (Spreads) |
| :---: | :---: |
| ![داشبورد بازارها](docs/01-markets-dashboard-dark.png) | ![مقایسه اختلاف نرخ](docs/02-spreads-comparison.png) |
| **محاسبه حباب سکه و مبدل** | **کارت اشتراک‌گذاری نرخ (نمودار شمعی بیت‌کوین)** |
| ![حباب سکه](docs/03-coin-bubble-calculator.png) | ![کارت اشتراک‌گذاری](docs/04-share-card-preview.png) |

<details>
<summary>نمای فارسی راست‌به‌چپ و وضعیت ۲۵ منبع (تم روشن)</summary>

![نمای فارسی منابع در تم روشن](docs/05-persian-rtl-light-sources.png)

</details>

### پنل مدیریت (`/admin`)

| مدیریت کلیدهای API | وضعیت منابع و تنظیمات موتور |
| :---: | :---: |
| ![کلیدهای API](docs/07-admin-api-keys.png) | ![منابع قیمت](docs/08-admin-sources-config.png) |
| **فهرست دارایی‌ها و پشتیبان‌گیری** | **لاگ‌های زنده و تغییر رمز عبور** |
| ![دارایی‌ها و بکاپ](docs/09-admin-catalog.png) | ![لاگ‌های زنده](docs/10-admin-live-logs.png) |

<details>
<summary>صفحه ورود پنل مدیریت</summary>

![ورود پنل مدیریت](docs/06-admin-login.png)

</details>

---

## ویژگی‌های کلیدی نسخه ۲.۰

1. **ذخیره‌سازی پایدار (بدون از دست رفتن کلیدهای API پس از ری‌استارت):**
   - **سرور شخصی / VPS / داکر / فایل اجرایی مستقل:** استفاده از موتور بومی `bun:sqlite` (`data/chand-shod.db`) با حالت `WAL` و `synchronous = FULL`. هش رمز عبور، کلیدهای API، آمار استفاده، نشست‌های ورود (Session)، انتخاب‌های فعال/غیرفعال و کش نرخ‌ها حتی پس از قطع برق یا ری‌استارت کامل سیستم حفظ می‌شوند.
   - **انتقال خودکار داده‌های نسخه ۱.۰:** در اولین اجرا، فایل‌های قدیمی `data/auth.json`، `data/config.json` و `data/latest-rates.json` به صورت خودکار به دیتابیس SQLite منتقل شده و نسخه اصلی با پسوند `*.migrated.bak` نگهداری می‌شود.
   - **پشتیبانی از پلن رایگان Vercel (Hobby):** در صورت اتصال دیتابیس رایگان Upstash Redis (`vercel install upstash`)، تمام امکانات مدیریتی داشبورد به صورت پایدار کار می‌کند؛ بدون دیتابیس نیز در حالت بدون پایگاه داده (`Env Stateless`) با متغیرهای `ADMIN_PASSWORD`، `AUTH_SECRET` و `API_KEYS` فوراً اجرا می‌شود.
   - **پشتیبان‌گیری و انتقال کلیدها بین سرورها:** از طریق داشبورد یا CLI (`bun run cli backup export/import`) می‌توانید از کلیدهای هش‌شده و تنظیمات فایل JSON بگیرید و بدون نیاز به تغییر کلید ربات‌ها به سرور جدید، داکر یا ورسل منتقل شوید.

2. **پوشش کامل ۷۳ دارایی مالی با Failover خودکار بین نودهای TGJU:**
   - **ارزهای فیات (`fiat`):** دلار آزاد (USD)، یورو (EUR)، پوند (GBP)، درهم (AED)، لیر ترکیه (TRY)، یوان (CNY)، دلار کانادا و استرالیا، فرانک، روبل، ین، دینار عراق و کویت، ریال عربستان و قطر، افغانی و سایر ارزها.
   - **رمزارزها (`crypto`):** بیت‌کوین (BTC)، اتریوم (ETH)، تتر (USDT)، سولانا (SOL)، ترون (`TRON` و `TRX`)، دوج‌کوین (DOGE)، بایننس کوین، ریپل، کاردانو، لایت‌کوین، شیبا، پولکادات، آوالانچ، چین‌لینک و هر ۳ توکن گرام در جدول TGJU (`GRAM1`، `GRAM2`، `TON`، `GRAM_CRYPTO`) با نمایش همزمان قیمت تومانی و دلاری.
   - **طلا و فلزات (`gold`):** گرم ۱۸ عیار (`GERAM18`)، گرم ۲۴ عیار (`GERAM24`)، مثقال (`MESGHAL`)، آبشده نقدی (`GOLD_MELTED`)، مظنه ۷۵۰ (`TGJU_GOLD18`)، طلای دست دوم (`GOLD_740K`)، آبشده خرد (`GOLD_MINI`)، انس جهانی طلا و نقره، نقره ۹۹۹ و ۹۲۵، پلاتین، پالادیوم، PAXG و XAUT.
   - **سکه‌ها و حباب (`coin`):** سکه امامی (`SEKEE`)، بهار آزادی (`SEKEB`)، نیم (`NIM`)، ربع (`ROB`)، گرمی (`GERAMI`)، نرخ‌های تک‌فروشی (`RETAIL_*`) و حباب سکه‌ها (`*_BLUBBER`).
   - **محافظت در برابر SSRF و جایگزینی خودکار نودها:** درخواست‌ها تنها به نودهای رسمی `call1` تا `call5.tgju.org` و `www.tgju.org` محدود شده‌اند و در صورت خطا یا تایم‌اوت یک نود، سیستم به صورت خودکار نود بعدی را امتحان می‌کند.

3. **تقویت امنیت:**
   - هش کردن رمز عبور با `scrypt` و کلیدهای API (`csk_...`) با SHA-256 و مقایسه مقاوم در برابر حملات زمانی (`timingSafeEqual`).
   - محدودسازی تلاش‌های ناموفق ورود (`POST /api/auth/login`) با قفل موقت ۱۵ دقیقه‌ای پس از ۵ خطا (کد ۴۲۹).
   - محدودیت نرخ درخواست برای هر کلید API (`RATE_LIMIT_PER_MINUTE`، پیش‌فرض ۱۲۰ درخواست در دقیقه).
   - تنظیم خودکار فلگ `Secure` برای کوکی در بستر HTTPS و حذف پیام افشاکننده رمز پیش‌فرض از خطاهای ۴۰۱.

4. **داشبورد دوزبانه با کلید تغییر بین رابط جدید و کلاسیک:**
   - رابط پیش‌فرض ترمینال مالی با کنتراست استاندارد WCAG AA در حالت تیره و روشن، با تغییر لحظه‌ای زبان **فارسی (RTL) / انگلیسی (LTR)**.
   - کلید سوییچ **رابط کلاسیک / رابط ترمینال** در هدر برای بازگشت به ظاهر بنفش کلاسیک در هر زمان.
   - مبدل سریع نرخ‌ها، آزمایشگر زنده API با امکان وارد کردن کلید دستی، کنسول لاگ زنده (SSE)، نشانگر نوع موتور ذخیره‌سازی و دکمه دانلود/بازیابی فایل پشتیبان.

---

## راه‌اندازی سریع

### اگر نسخه قدیمی ۱.۰ را روی سرور در حال اجرا دارید
ابتدا ابزار جمع‌آوری نسخه ۱.۰ را اجرا کنید تا پیش از توقف سرویس قدیمی (Node / PM2 / systemd / Docker)، از فایل‌های کلید و تنظیمات بکاپ گرفته شود و به صورت خودکار به نسخه ۲.۰ منتقل شوند:
```bash
./scripts/decommission-v1.sh
```
راهنمای گام‌به‌گام کامل جمع‌آوری نسخه قدیمی در [docs/DEPLOYMENT_FA.md](docs/DEPLOYMENT_FA.md) قرار دارد.

### ۱. اجرای مستقیم با Bun
```bash
bun install
cp .env.example .env
bun start
```
داشبورد روی `http://localhost:1718` در دسترس خواهد بود.

### ۲. اجرا با Docker Compose (پیشنهادی برای سرورها)
```bash
./scripts/docker-deploy.sh up
```
تمامی کلیدها، نشست‌ها و تنظیمات در پوشه `./data/chand-shod.db` ذخیره می‌شوند و با ری‌استارت یا آپدیت کانتینر از بین نمی‌روند.

### ۳. استقرار روی پلن رایگان Vercel
```bash
./scripts/vercel-deploy.sh
```

### ۴. ساخت فایل اجرایی مستقل (ویندوز، لینوکس، مک)
```bash
# ساخت فایل اجرایی ویندوز (.exe) بدون نیاز به نصب Bun یا Node در سیستم مقصد
bun run build:exe

# ساخت فایل اجرایی برای تمام سیستم‌عامل‌ها
bun run build:binaries
```

برای آموزش کامل استقرار با `systemd`، `PM2`، ریورس‌پراکسی (Caddy/Nginx) و Vercel به [docs/DEPLOYMENT_FA.md](docs/DEPLOYMENT_FA.md) مراجعه کنید.

---

## ابزار خط فرمان مدیریت (`bun run cli`)

برای مدیریت کلیدها، تغییر رمز یا گرفتن پشتیبان مستقیم از ترمینال (یا داخل داکر با `./scripts/docker-deploy.sh cli ...`):

```bash
bun run cli doctor                         # بررسی وضعیت ذخیره‌سازی و سلامت سیستم
bun run cli keys list                      # مشاهده فهرست کلیدهای API
bun run cli keys create "Telegram Bot"     # ساخت و ذخیره دائمی کلید جدید
bun run cli keys revoke <key_id>           # غیرفعال‌سازی کلید
bun run cli keys delete <key_id>           # حذف دائم کلید
bun run cli password set "new-strong-pwd"  # تنظیم یا بازیابی رمز مدیر
bun run cli backup export ./backup.json    # خروجی فایل پشتیبان کلیدها و تنظیمات
bun run cli backup import ./backup.json    # بازیابی کلیدها بدون نیاز به تغییر در ربات‌ها
bun run cli scrape                         # اجرای فوری استخراج از TGJU
```

---

## مستندات وب‌سرویس (REST API)

مسیرهای `/api/rates`، `/api/rates/:symbol` و `/api/convert` یکی از روش‌های زیر را برای احراز هویت می‌پذیرند:
1. هدر `X-API-Key: csk_...` (پیشنهادی)
2. هدر `Authorization: Bearer csk_...`
3. پارامتر کوئری `?api_key=csk_...`
4. کوکی نشست فعال داشبورد (`chandshod_session`)

### ۱. دریافت نرخ‌ها (`GET /api/rates`)
کاملاً سازگار با کلاینت‌های نسخه ۱.۰.

| پارامتر | نوع | پیش‌فرض | توضیحات |
| :--- | :--- | :--- | :--- |
| `all` | boolean | `false` | بازگرداندن تمام ۷۳ دارایی بدون توجه به سوییچ‌های فعال/غیرفعال |
| `category` | string | - | فیلتر دسته‌بندی با ویرگول: `fiat`، `crypto`، `gold`، `coin` |
| `symbols` | string | - | فهرست نمادها با ویرگول (مثال: `USD,EUR,BTC,GERAM18`) |
| `format` | string | `full` | `full` (اطلاعات کامل) یا `simple` (نگاشت عددی ساده `{ SYMBOL: price }`) |
| `api_key` | string | - | ارسال کلید API در آدرس |

نمونه پاسخ کامل (`format=full`):
```json
{
  "success": true,
  "stale": false,
  "unit": "toman",
  "updated_at_utc": "2026-12-29T00:15:00.000Z",
  "updated_at_tehran": "03:45:00",
  "count": 2,
  "rates": {
    "USD": {
      "code": "USD",
      "name": "دلار آمریکا",
      "name_en": "US Dollar",
      "category": "fiat",
      "subgroup": null,
      "unit": "toman",
      "toman": 82500,
      "rial": 825000,
      "usd": null,
      "change": 500,
      "change_percent": 0.61,
      "direction": "high",
      "high": 82900,
      "low": 81900,
      "market_time": "2026-12-29 03:44:00",
      "market_time_fa": "۰۳:۴۴",
      "market_time_en": "03:44"
    },
    "BTC": {
      "code": "BTC",
      "name": "بیت‌کوین",
      "name_en": "Bitcoin",
      "category": "crypto",
      "subgroup": null,
      "unit": "toman",
      "toman": 7837500000,
      "rial": 78375000000,
      "usd": 95000,
      "change": 45000000,
      "change_percent": 0.58,
      "direction": "high",
      "high": 7900000000,
      "low": 7750000000,
      "market_time": "2026-12-29 03:44:00",
      "market_time_fa": "۰۳:۴۴",
      "market_time_en": "03:44"
    }
  }
}
```

### ۲. دریافت تک‌نماد (`GET /api/rates/:symbol`)
دریافت جزئیات یک دارایی خاص، مانند `GET /api/rates/GERAM18` یا `GET /api/rates/SEKEE`.

### ۳. مبدل نرخ‌ها (`GET /api/convert?from=USD&to=TOMAN&amount=100`)
تبدیل مستقیم بین `TOMAN` (`IRT`)، `RIAL` (`IRR`)، `USD` و هر یک از ۷۳ دارایی مالی.

### ۴. سلامت سرویس (`GET /api/health`)
مسیر عمومی بدون نیاز به کلید جهت بررسی وضعیت در Docker `HEALTHCHECK` و سرویس‌های مانیتورینگ.

### ۵. مستندات ماشینی (`GET /api/openapi.json`)
خروجی استاندارد OpenAPI 3.1 تمام مسیرهای سرویس.

---

## نمونه کدهای اتصال

### cURL
```bash
curl -s -H "X-API-Key: csk_your_api_key" \
  "http://localhost:1718/api/rates?symbols=USD,USDT,BTC,GERAM18&format=simple"
```

### Python
```python
import requests

headers = {"X-API-Key": "csk_your_api_key"}
res = requests.get(
    "http://localhost:1718/api/convert",
    params={"from": "USD", "to": "TOMAN", "amount": 100},
    headers=headers,
    timeout=10,
)
print(res.json())
```

### Bun / JavaScript
```ts
const res = await fetch('http://localhost:1718/api/rates?category=coin', {
  headers: { 'X-API-Key': 'csk_your_api_key' },
});
console.log(await res.json());
```

---

## اجرای تست‌ها
```bash
bun test
bun run typecheck
```

## سازندگان و مجوز
- **توسعه‌دهندگان:** Genie ([@actually-genius](https://github.com/actually-genius)) و [@itsarian](https://github.com/itsarian)
- **تشکر ویژه از:** V0R3X ([@V0R3X](https://t.me/V0R3X))

منتشر شده تحت مجوز MIT.
