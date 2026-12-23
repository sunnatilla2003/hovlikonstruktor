# Hovli Uy 3D

O‘zbek hovli-uylari uchun 3D konstruktor, smeta va Telegram bot.

| Manzil | Kim uchun | Nima |
|---|---|---|
| `/mijoz/` | mijozlar | 2 ta namuna: 3D, uy ichi 360°, rasmlar, buyurtma |
| `/yangi/` | egasi | to‘liq konstruktor: o‘lcham, smeta, PDF |
| `/admin/` | egasi | buyurtmalar (ma’lumotni bot havola ichida beradi, serverda saqlanmaydi) |
| `bot/` | — | Telegram bot, egasining kompyuterida `start.bat` orqali ishlaydi |

Repozitoriy ochiq: `/yangi/` manzilini bilgan odam uni ocha oladi. Bu parol bilan himoya emas.

## Saytni o‘zgartirish

`mijoz/index.html` va `yangi/tailwind.css` **avtomatik yasaladi**, qo‘lda tahrirlanmaydi.
Manba: `yangi/`, `tools/mijoz/`, `tools/tailwind.css`.

```bash
npm ci
npm run build      # CSS, mijoz sahifasi va kesh versiyalari
npm test           # reja va smeta qoidalari
node tests/browser.js                 # haqiqiy brauzerda (playwright kerak)
pip install -r bot/requirements-dev.txt && python -m pytest tests
```

## Bot

Sozlash: `bot/.env.example` dan `.env` yasang. Ishga tushirish: `bot/start.bat`.

- **Yangilanish.** `main` dagi `bot/` o‘zgarsa, bot 10 daqiqa ichida uni yuklab, `bot.py --selftest` bilan sinaydi va o‘tsagina o‘rnatadi.
- **Buyurtma.** Avval bazaga yoziladi, keyin adminga yuboriladi. Xabar yetmasa har daqiqada qayta uriniladi; 2 soat javobsiz qolsa bir marta eslatiladi (9:00–21:00).
- **Nusxa.** Har kuni `nusxalar/` papkasiga, oxirgi 14 kun. `/nusxa` faylni Telegram orqali beradi.
- **Admin buyruqlari:** `/admin` `/panel` `/konstruktor` `/excel` `/nusxa` `/yangilash`
