# 🏡 3D Hovli-Uy Konstruktori, Smeta va Kadastr Yordamchisi

Telegram-bot + Telegram Mini App (WebApp). O‘zbekistondagi qishloq va tumanlarda uy quruvchilar uchun.

```
hovli-konstruktor/
├── bot.py              # Telegram bot (aiogram 3.x)
├── config.py           # Sozlamalar (.env dan o‘qiladi)
├── requirements.txt    # Python kutubxonalari
├── .env.example        # Sozlamalar namunasi
└── webapp/             # Mini App (GitHub Pages / Vercel ga joylanadi)
    ├── index.html
    ├── style.css
    ├── models.js
    ├── calculator.js
    └── app.js
```

---

## 1-qadam. Botni yaratish (@BotFather)

1. Telegramda **@BotFather** ni oching → `/newbot`.
2. Bot nomini yozing (masalan: `3D Hovli Konstruktor`), keyin username (masalan: `hovli3d_bot`).
3. BotFather bergan **tokenni** saqlab qo‘ying (`1234567890:AA...`).
4. O‘zingizning Telegram ID raqamingizni bilish uchun **@userinfobot** ga `/start` yozing. Bu raqam — `ADMIN_ID`.

---

## 2-qadam. Mini App ni bepul joylash (HTTPS havola olish)

Telegram Mini App faqat **HTTPS** manzilda ishlaydi. Quyidagi ikki usuldan birini tanlang.

### A variant — GitHub Pages

1. [github.com](https://github.com) da ro‘yxatdan o‘ting → **New repository** → nomi: `hovli-konstruktor` → **Public** → **Create**.
2. **Add file → Upload files** → `webapp/` papkasidagi 5 ta faylni (`index.html`, `style.css`, `models.js`, `calculator.js`, `app.js`) **to‘g‘ridan-to‘g‘ri repozitoriy ildiziga** yuklang → **Commit changes**.
3. **Settings → Pages** → *Source*: `Deploy from a branch` → Branch: `main`, papka: `/ (root)` → **Save**.
4. 1–2 daqiqadan so‘ng havola tayyor bo‘ladi:
   `https://<github-username>.github.io/hovli-konstruktor/`
5. Havolani brauzerda ochib, 3D hovli chiqayotganini tekshiring.

> Fayllarni `webapp/` papkasi bilan birga yuklasangiz, havola `.../hovli-konstruktor/webapp/` bo‘ladi.

### B variant — Vercel

1. [vercel.com](https://vercel.com) ga GitHub orqali kiring.
2. **Add New → Project** → `hovli-konstruktor` repozitoriyasini tanlang → **Import**.
3. Agar fayllar `webapp/` papkasida bo‘lsa: **Root Directory** → `webapp`. *Framework Preset*: `Other`. Build buyrug‘i kerak emas.
4. **Deploy** → havola: `https://hovli-konstruktor.vercel.app`.

---

## 3-qadam. Mini App ni botga ulash (@BotFather)

Buyurtmalar botga yetib borishi uchun Mini App **bot ichidagi pastki tugma** orqali ochilishi kerak. Telegram `sendData` ni faqat shu usulda ruxsat beradi. Bu tugmani `bot.py` o‘zi yaratadi: `/start` bosilganda **«🏠 3D Hovli-Uy Konstruktorini Ochish»** tugmasi chiqadi. Siz faqat `.env` ga `WEBAPP_URL` ni yozasiz.

Ixtiyoriy (chiroyli ko‘rinish uchun) @BotFather da:

| Buyruq | Nima qiladi |
|---|---|
| `/setdescription` | Bot haqida qisqa matn (start oldidan ko‘rinadi) |
| `/setuserpic` | Bot rasmi |
| `/newapp` | `t.me/bot_username/app` ko‘rinishidagi to‘g‘ridan-to‘g‘ri havola (reklama uchun). Bu havoladan ochilgan Mini App ko‘rish, smeta va PDF uchun to‘liq ishlaydi. Buyurtma tugmasi bosilsa, ilova pastki tugmadan ochishni so‘raydi va 70-018-80-20 ni taklif qiladi. |

> `/setmenubutton` orqali Mini App ni menyu tugmasiga qo‘ymang: u yerdan buyurtma botga yetmaydi. `bot.py` menyu tugmasini oddiy buyruqlar ro‘yxati qilib qo‘yadi.

---

## 4-qadam. Botni ishga tushirish

Kompyuter yoki serverda **Python 3.11+** o‘rnatilgan bo‘lishi kerak.

```bash
cd hovli-konstruktor
```

```bash
python3 -m venv venv
```

```bash
source venv/bin/activate
```

> Windows’da: `venv\Scripts\activate`

```bash
pip install -r requirements.txt
```

```bash
cp .env.example .env
```

`.env` faylini oching va to‘ldiring:

```
BOT_TOKEN=BotFather_bergan_token
ADMIN_ID=123456789
WEBAPP_URL=https://username.github.io/hovli-konstruktor/
```

Ishga tushirish:

```bash
python bot.py
```

`Bot ishga tushdi: @...` yozuvi chiqsa — tayyor. ✅

**Tekshirish:**
1. Admin akkauntdan botga `/start` yozing. Admin buyurtmalarni olishi uchun botni bir marta ishga tushirgan bo‘lishi shart.
2. **«🏠 3D Hovli-Uy Konstruktorini Ochish»** → binolarni tanlang → **📝 Buyurtma** → ism va telefon → **Yuborish**.
3. Admin chatiga buyurtma kelishi kerak: mijoz, telefon, sotix, binolar, materiallar va jami summa.
4. `/admin` → 📊 Statistika, 📦 Oxirgi buyurtmalar, 📢 Barchaga xabar yuborish.

### Serverda doimiy ishlatish (Linux, systemd)

`/etc/systemd/system/hovli-bot.service`:

```ini
[Unit]
Description=Hovli 3D Telegram bot
After=network-online.target

[Service]
WorkingDirectory=/opt/hovli-konstruktor
ExecStart=/opt/hovli-konstruktor/venv/bin/python bot.py
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now hovli-bot
```

```bash
sudo journalctl -u hovli-bot -f
```

---

## Foydali eslatmalar

- **Ma’lumotlar bazasi:** `bot.db` (SQLite) avtomatik yaratiladi. U foydalanuvchilar va buyurtmalarni saqlaydi. Zaxira nusxa uchun shu faylni nusxalang.
- **Bir nechta admin:** `ADMIN_ID=111111111,222222222`.
- **Mini App ni yangilash:** GitHub’da faylni almashtiring. Telegram keshni yangilashi uchun 1–5 daqiqa kuting, kerak bo‘lsa Mini App ni yopib qayta oching.
- **PDF telefonda saqlanmasa:** ilova «🌐 Brauzerda ochish» ni taklif qiladi. Loyiha shu tanlovlar bilan brauzerda ochiladi va PDF avtomatik yuklanadi.
- **Narxlar:** ilovaning «💰 Smeta → Bozor narxlari» bo‘limida o‘zgartiriladi va foydalanuvchi qurilmasida saqlanadi. Standart narxlar `webapp/calculator.js` dagi `MATERIALS` ro‘yxatida.
- Hisob-kitoblar taxminiy. Aniq smeta uchun mutaxassisga murojaat qiling: **📞 70-018-80-20**.
