"""
config.py — Bot sozlamalari.

Qiymatlar `.env` faylidan (yoki server muhit o'zgaruvchilaridan) o'qiladi.
Namuna uchun `.env.example` faylini ko'ring.
"""
import os
import sys
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")


def _require(name: str) -> str:
    value = os.getenv(name, "").strip()
    if not value:
        sys.exit(f"[XATO] .env faylida {name} ko'rsatilmagan. .env.example ni namuna sifatida ishlating.")
    return value


def _parse_admin_ids(raw: str) -> list[int]:
    ids: list[int] = []
    for part in raw.replace(";", ",").split(","):
        part = part.strip()
        if not part:
            continue
        if not part.lstrip("-").isdigit():
            sys.exit(f"[XATO] ADMIN_ID noto'g'ri: {part!r}. Faqat raqam bo'lishi kerak (masalan 123456789).")
        ids.append(int(part))
    if not ids:
        sys.exit("[XATO] ADMIN_ID ko'rsatilmagan.")
    return ids


# Telegram bot tokeni (@BotFather beradi)
BOT_TOKEN: str = _require("BOT_TOKEN")

# Buyurtmalar yuboriladigan admin(lar) Telegram ID si. Bir nechta bo'lsa vergul bilan: 111,222
ADMIN_IDS: list[int] = _parse_admin_ids(_require("ADMIN_ID"))
ADMIN_ID: int = ADMIN_IDS[0]

# Mini App joylashgan HTTPS manzil (GitHub Pages yoki Vercel)
WEBAPP_URL: str = _require("WEBAPP_URL")
if not WEBAPP_URL.startswith("https://"):
    sys.exit("[XATO] WEBAPP_URL https:// bilan boshlanishi shart (Telegram faqat HTTPS Mini App ochadi).")

# Aloqa telefoni
PHONE_DISPLAY: str = os.getenv("PHONE_DISPLAY", "70-018-80-20").strip()
PHONE_TEL: str = os.getenv("PHONE_TEL", "+998700188020").strip()

# Ma'lumotlar bazasi fayli (SQLite)
DB_PATH: str = os.getenv("DB_PATH", str(BASE_DIR / "bot.db")).strip()
