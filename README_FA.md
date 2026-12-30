<div align="center" dir="rtl">
  <a href="https://chand-shod.vercel.app/?lang=fa">
    <img src="public/favicon.svg" alt="لوگوی چند شد" width="88" height="88" />
  </a>

  <h1>چند شد؟</h1>

  <p>قیمت لحظه‌ای ارز، رمزارز، طلا و سکه در ایران، همراه با داشبورد وب و API.</p>

  <p>
    <a href="https://chand-shod.vercel.app/?lang=fa"><b>بازار زنده</b></a>
    ·
    <a href="https://chand-shod.vercel.app/docs">مرجع API</a>
    ·
    <a href="docs/DEPLOYMENT_FA.md">راه‌اندازی روی سرور</a>
    ·
    <a href="README.md">English</a>
  </p>
</div>

<p align="center">
  <a href="https://chand-shod.vercel.app/?lang=fa">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/assets/preview-fa-dark.png" />
      <source media="(prefers-color-scheme: light)" srcset="docs/assets/preview-fa-light.png" />
      <img src="docs/assets/preview-fa-dark.png" alt="داشبورد چند شد با نمایش قیمت میانه، نمودار هفت‌روزه، مبدل و قیمت صرافی‌ها" width="1024" height="576" />
    </picture>
  </a>
</p>

چند شد؟ قیمت لحظه‌ای را از صرافی‌های ایرانی، پلتفرم‌های طلا و منابع جهانی می‌گیرد، عددهای پرت را حذف می‌کند و میانه قیمت را به تومان، ریال و دلار نشان می‌دهد. برای دیدن نمودار، مقایسه قیمت صرافی‌ها و محاسبه حباب سکه به [chand-shod.vercel.app](https://chand-shod.vercel.app/?lang=fa) سر بزنید، نوار قیمت را در سایت خودتان بگذارید یا از API آن در ربات‌ها و پروژه‌هایتان استفاده کنید.

## راه‌اندازی سریع

اجرا با [Docker Compose](https://docs.docker.com/compose/):

```bash
git clone https://github.com/actually-genius/Chand-Shod.git
cd Chand-Shod
./scripts/docker-deploy.sh up
```

یا اجرای مستقیم از سورس با [Bun](https://bun.sh):

```bash
bun install
cp .env.example .env
bun start
```

برنامه روی `http://localhost:1718` و محیط تعاملی تست API روی `http://localhost:1718/docs` بالا می‌آید.

برای استقرار روی Vercel، سرور لینوکس (`systemd` و PM2)، خروجی اجرایی مستقل، مدیریت کلیدها با CLI و متغیرهای محیطی، [راهنمای استقرار](docs/DEPLOYMENT_FA.md) و فایل [`.env.example`](.env.example) را ببینید.

## وب‌سرویس و نوار قیمت

قیمت‌های لحظه‌ای و تبدیل ارز را با REST بگیرید یا تغییرات را زنده روی Server-Sent Events دریافت کنید:

```bash
curl -s -H "X-API-Key: csk_your_key" \
  "https://chand-shod.vercel.app/api/rates?symbols=USD,USDT,GERAM18,SEKEE&format=simple"
```

جاسازی نوار زنده قیمت در هر صفحه وب:

```html
<iframe
  src="https://chand-shod.vercel.app/embed?symbols=USD,USDT,BTC,GERAM18,SEKEE&lang=fa"
  width="100%"
  height="76"
  title="نوار قیمت لحظه‌ای چند شد"
  style="border:0"
></iframe>
```

فهرست کامل مسیرها، پارامترها و فرم ارسال درخواست آزمایشی در [مرجع تعاملی API](https://chand-shod.vercel.app/docs) قرار دارد.

## توسعه

```bash
bun run dev        # اجرای سرور و اسکرپر روی پورت ۱۷۱۸
bun run dev:web    # اجرای محیط توسعه فرانت‌اند روی پورت ۵۱۷۳
bun test           # اجرای مجموعه تست‌ها
bun run typecheck  # بررسی تایپ‌های TypeScript
```

## مجوز

منتشر شده تحت مجوز [MIT](LICENSE) توسط Genie ([@actually-genius](https://github.com/actually-genius)) و [@itsarian](https://github.com/itsarian)، با تشکر از V0R3X ([@V0R3X](https://t.me/V0R3X)).
