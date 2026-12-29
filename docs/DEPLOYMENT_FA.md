# راهنمای کامل استقرار و ارتقای چند شد؟ (نسخه ۲.۰)

این راهنما تمامی روش‌های استقرار نسخه ۲.۰، استفاده از اسکریپت‌های خودکار، انتقال کلیدهای API بین سرورها و **نحوه جمع‌آوری ایمن سیستم‌های در حال اجرای نسخه ۱.۰ بدون از دست رفتن کلیدها** را توضیح می‌دهد.

- نسخه انگلیسی: [DEPLOYMENT.md](DEPLOYMENT.md)

---

## جمع‌آوری و غیرفعال‌سازی نسخه قدیمی ۱.۰ (Decommissioning)

از آنجا که نسخه ۲.۰ موتور اجرا را از Node.js و Express به **Bun + Hono + SQLite (`data/chand-shod.db`)** تغییر داده و نام سرویس‌ها تغییر کرده است (`tgju-scraper` به `chand-shod`)، پیش از راه‌اندازی نسخه ۲.۰ باید سیستم نسخه ۱.۰ را ایمن متوقف و جمع‌آوری کنید تا پورت `1718` آزاد شود و کلیدهای API قدیمی حفظ شوند.

### روش اول: استفاده از اسکریپت خودکار جمع‌آوری (پیشنهادی)

اسکریپت زیر به صورت خودکار از فایل‌های `data/auth.json`، `data/config.json` و `data/latest-rates.json` (حتی از داخل کانتینرهای داکر قدیمی که Volume نداشته باشند!) نسخه پشتیبان می‌گیرد، آن‌ها را برای انتقال خودکار به SQLite آماده می‌کند و سرویس‌های قدیمی را پس از تایید شما حذف می‌کند:

- **لینوکس و مک:**
  ```bash
  ./scripts/decommission-v1.sh
  # اجرا بدون پرسش تعاملی:
  ./scripts/decommission-v1.sh --yes
  ```
- **ویندوز (PowerShell):**
  ```powershell
  .\scripts\decommission-v1.ps1
  # اجرا بدون پرسش:
  .\scripts\decommission-v1.ps1 -Yes
  ```

### روش دوم: مراحل دستی جمع‌آوری بر اساس نوع نصب قبلی

#### گام صفر: پشتیبان‌گیری اجباری از کلیدها و تنظیمات نسخه ۱.۰
```bash
mkdir -p backups/v1-manual
cp -p data/auth.json data/config.json backups/v1-manual/ 2>/dev/null || true
```
فایل‌های `auth.json` و `config.json` را داخل پوشه `./data/` نگه دارید. نسخه ۲.۰ در اولین اجرا تمام کلیدهای API، هش رمز عبور و انتخاب‌های شما را به `data/chand-shod.db` منتقل کرده و فایل‌های قدیمی را به `*.migrated.bak` تغییر نام می‌دهد.

#### ۱. سرویس قدیمی PM2 (`tgju-scraper`)
```bash
pm2 stop tgju-scraper
pm2 delete tgju-scraper
pm2 save --force
# اختیاری در صورت مهاجرت به systemd یا Docker:
# pm2 unstartup
```

#### ۲. سرویس قدیمی `systemd` (`tgju-scraper.service`)
```bash
sudo systemctl stop tgju-scraper.service
sudo systemctl disable tgju-scraper.service
sudo rm -f /etc/systemd/system/tgju-scraper.service
sudo systemctl daemon-reload
```

#### ۳. کانتینر قدیمی Docker (`chandshod` یا `chandshod-app`)
اگر کانتینر قدیمی بدون bind mount اجرا شده بود، حتماً ابتدا کلیدها را خارج کنید:
```bash
docker cp chandshod:/app/data/auth.json ./data/auth.json 2>/dev/null || true
docker cp chandshod:/app/data/config.json ./data/config.json 2>/dev/null || true
docker stop chandshod chandshod-app 2>/dev/null || true
docker rm chandshod chandshod-app 2>/dev/null || true
docker rmi chandshod 2>/dev/null || true
```

#### ۴. فایل اجرایی قدیمی ویندوز (`dist/chand-shod.exe`) یا اجرای مستقیم Node
```powershell
Get-Process -Name "chand-shod" -ErrorAction SilentlyContinue | Stop-Process -Force
# هر میانبر Startup یا Task Scheduler قدیمی که به dist\chand-shod.exe اشاره دارد را حذف کنید
```
سپس در صورت ارتقا روی همان پوشه، فایل‌های قدیمی Node را پاک کنید:
```bash
rm -rf node_modules package-lock.json
```

#### ۵. چک‌لیست تایید پس از ارتقا
1. مطمئن شوید پورت `1718` آزاد است (`lsof -i :1718` در لینوکس/مک یا `Get-NetTCPConnection -LocalPort 1718` در ویندوز).
2. نسخه ۲.۰ را با یکی از روش‌های زیر اجرا کنید.
3. وجود فایل `data/chand-shod.db` و ساخته شدن `data/auth.json.migrated.bak` را بررسی کنید.
4. دستور `bun run cli doctor` را اجرا کرده و یکی از کلیدهای قدیمی ربات (`csk_...`) را روی `GET /api/rates` تست کنید.

---

## روش ۱: اجرای مستقیم با Bun (لوکال و توسعه)

### پیش‌نیاز
نصب [Bun](https://bun.sh):
- **لینوکس / مک:** `curl -fsSL https://bun.sh/install | bash`
- **ویندوز PowerShell:** `powershell -c "irm bun.sh/install.ps1 | iex"`

### اجرا
```bash
cp .env.example .env
# فایل .env را ویرایش کنید و ADMIN_PASSWORD و AUTH_SECRET را تنظیم نمایید
./scripts/start.sh
```
در ویندوز PowerShell:
```powershell
Copy-Item .env.example .env
.\scripts\start.ps1
```

---

## روش ۲: استقرار با Docker و Docker Compose (پیشنهادی برای سرورها)

فایل [Dockerfile](../Dockerfile) بر پایه ایمیج سبک `oven/bun:1-alpine` و با کاربر غیرروت `bun` ساخته شده و دارای `HEALTHCHECK` داخلی روی `/api/health` است.

### استفاده از اسکریپت آماده
```bash
./scripts/docker-deploy.sh up          # ساخت .env همراه با AUTH_SECRET، بیلد و اجرا
./scripts/docker-deploy.sh logs        # مشاهده لاگ زنده کانتینر
./scripts/docker-deploy.sh update      # دریافت آپدیت جدید و بازسازی ایمن کانتینر
./scripts/docker-deploy.sh backup      # خروجی فایل پشتیبان JSON در پوشه ./backups/
./scripts/docker-deploy.sh cli doctor  # اجرای CLI مدیریت داخل کانتینر
./scripts/docker-deploy.sh down        # توقف کانتینر (با حفظ کامل پوشه ./data)
```

### اجرای دستی Docker Compose
```bash
cp .env.example .env
mkdir -p data
docker compose up -d --build
```
به دلیل مانت شدن `./data:/app/data` در `docker-compose.yml`، فایل دیتابیس `data/chand-shod.db` در برابر ری‌استارت سرور و بازسازی کانتینر کاملاً محفوظ می‌ماند.

### ریورس پراکسی HTTPS با Caddy
```caddyfile
rates.example.com {
    reverse_proxy 127.0.0.1:1718
}
```
پشت HTTPS، برنامه هدر `X-Forwarded-Proto: https` را تشخیص داده و کوکی نشست را به صورت خودکار `Secure` تنظیم می‌کند.

---

## روش ۳: استقرار روی پلن رایگان Vercel (Hobby)

نسخه ۲.۰ روی Vercel Functions با موتور **Bun 1.x** و **Fluid Compute** (`vercel.json`) اجرا می‌شود. فایل‌های استاتیک `public/` مستقیماً از CDN ورسل سرو شده و درخواست‌های `/api/*` از طریق خروجی Hono (`src/index.ts`) با کش هوشمند پاسخ داده می‌شوند.

### اسکریپت راهنمای استقرار
```bash
./scripts/vercel-deploy.sh
```

### حالت الف: حالت پایدار رایگان با Upstash Redis (پیشنهادی)
اگر می‌خواهید از داخل داشبورد وب روی ورسل کلید API بسازید، لغو کنید یا آیتم‌ها را تغییر دهید:
1. اتصال پروژه: `vercel link`
2. نصب دیتابیس رایگان Upstash Redis از Vercel Marketplace:
   ```bash
   vercel install upstash
   ```
3. تنظیم `ADMIN_PASSWORD` و `AUTH_SECRET` در متغیرهای محیطی ورسل (`vercel env add ADMIN_PASSWORD production`).
4. استقرار نهایی:
   ```bash
   vercel deploy --prod
   ```
5. برای انتقال کلیدهای سرور قبلی به ورسل، در داشبورد ورسل به بخش **تنظیمات -> بازیابی فایل پشتیبان JSON** بروید و فایل خروجی گرفته شده را آپلود کنید.

### حالت ب: حالت سریع بدون دیتابیس (Zero-DB Stateless)
سریع‌ترین روش بدون نیاز به هیچ سرویس جانبی:
1. پروژه را در Vercel ایمپورت کنید (یا `vercel deploy --prod` بزنید).
2. متغیرهای محیطی زیر را در تنظیمات پروژه Vercel وارد کنید:
   - `ADMIN_PASSWORD`: رمز ورود داشبورد
   - `AUTH_SECRET`: رشته تصادفی ۶۴ کاراکتری (`openssl rand -hex 32`)
   - `API_KEYS`: کلیدهای API با جداکننده ویرگول، مانند `csk_bot1_secret,csk_bot2_secret`
   - اختیاری `ENABLED_ITEMS`: نمادهای فعال پیش‌فرض مانند `USD,EUR,USDT,BTC,GERAM18,SEKEE`

---

## روش ۴: سرور لینوکس ۲۴ ساعته (`systemd` یا `PM2`)

اسکریپت نصب خودکار لینوکس را اجرا کنید:
```bash
./scripts/install-linux.sh
```
این اسکریپت Bun را در صورت نبودن نصب می‌کند، وابستگی‌ها را می‌گیرد، `.env` می‌سازد و به انتخاب شما سرویس `chand-shod.service` (در `systemd`) یا `PM2` (`ecosystem.config.cjs`) را فعال می‌کند.

دستورات کاربردی `systemd`:
```bash
sudo systemctl status chand-shod
sudo journalctl -u chand-shod -f
sudo systemctl restart chand-shod
```

---

## روش ۵: ساخت فایل اجرایی مستقل (ویندوز، لینوکس، مک)

کل برنامه (شامل موتور Bun، سرور Hono، دیتابیس SQLite و تمامی فایل‌های داشبورد `public/`) در یک فایل اجرایی تک‌فایلی بدون هیچ پیش‌نیاز خارجی کامپایل می‌شود:

```bash
# فایل اجرایی برای سیستم فعلی
bun run scripts/build-binaries.ts --current

# فایل اجرایی ویندوز (.exe)
bun run build:exe

# ساخت برای پلتفرم مشخص
bun run scripts/build-binaries.ts --target linux-x64
bun run scripts/build-binaries.ts --target linux-arm64
bun run scripts/build-binaries.ts --target darwin-arm64

# ساخت برای همه سیستم‌عامل‌ها در پوشه dist/
bun run build:binaries
```

فایل اجرایی مستقل پوشه `data/chand-shod.db` را همیشه در کنار خود فایل اجرایی می‌سازد (نه بر اساس مسیر جاری ترمینال)، بنابراین در اجرای خودکار ویندوز یا Task Scheduler هرگز کلیدهای API گم نمی‌شوند.

---

## انتقال کلیدهای API بین سرورها بدون قطعی ربات‌ها

1. **خروجی در سرور مبدا:**
   - خط فرمان: `bun run cli backup export ./chand-shod-backup.json` (یا `./scripts/docker-deploy.sh backup`)
   - داشبورد وب: **تنظیمات -> دانلود فایل پشتیبان JSON**
2. **ورودی در سرور مقصد (VPS، داکر یا Vercel + Upstash):**
   - خط فرمان: `bun run cli backup import ./chand-shod-backup.json`
   - داشبورد وب: **تنظیمات -> بازیابی فایل پشتیبان JSON**
3. پس از تغییر آدرس دامنه یا IP، تمام کلیدهای `csk_...` قبلی بدون هیچ تغییری در کلاینت‌ها به کار خود ادامه می‌دهند.
