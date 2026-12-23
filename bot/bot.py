"""
bot.py — "3D Hovli-Uy Konstruktori, Smeta va Kadastr Yordamchisi" Telegram boti.

Python 3.11+, aiogram 3.x.

Imkoniyatlar:
  • /start — o'zbekcha salomlashuv va "🏠 3D Hovli-Uy Konstruktorini Ochish" (WebApp) tugmasi
  • Mini App dan kelgan buyurtma va kadastr arizalarini (tg.sendData) ADMIN ga chiroyli formatda yuborish
  • /admin — statistika, oxirgi buyurtmalar, barchaga xabar yuborish (rassilka)

Muhim: Telegram qoidasiga ko'ra `Telegram.WebApp.sendData` faqat Mini App
PASTKI (Reply) klaviatura tugmasi orqali ochilganda ishlaydi. Shu sababli
asosiy tugma ReplyKeyboardMarkup + KeyboardButton(web_app=...) ko'rinishida.
"""
from __future__ import annotations

import asyncio
import base64
import hashlib
import html
import os
import socket
import sqlite3
import subprocess
import sys
import tempfile
import zlib
from io import BytesIO
from pathlib import Path
import json
import logging
from datetime import datetime, timedelta, timezone

import aiosqlite
from aiogram import BaseMiddleware, Bot, Dispatcher, F, Router
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.exceptions import (
    TelegramBadRequest,
    TelegramForbiddenError,
    TelegramRetryAfter,
)
from aiogram.filters import Command, CommandStart
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.fsm.storage.memory import MemoryStorage
from aiogram.types import (
    BufferedInputFile,
    BotCommand,
    BotCommandScopeChat,
    BotCommandScopeDefault,
    CallbackQuery,
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    KeyboardButton,
    MenuButtonDefault,
    MenuButtonWebApp,
    ReplyKeyboardRemove,
    Message,
    ReplyKeyboardMarkup,
    TelegramObject,
    WebAppInfo,
)

from openpyxl import Workbook
from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE
from openpyxl.styles import Font, PatternFill

import config

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
log = logging.getLogger("hovli-bot")

# O'zbekiston vaqti (UTC+5)
TZ = timezone(timedelta(hours=5))

BTN_CONTACT = "📞 Aloqa"
BTN_KADASTR = "🏛 Kadastr ma'lumot"
BTN_ABOUT = "ℹ️ Bot haqida"
BTN_SHARE = "📱 Raqamimni yuborish"
PROJECT_NAMES = {
    "qishloq-uzun": "Uzun 4 xonali hovli",
    "qishloq-p": "П-shaklli 5 xonali hovli",
}
ADMIN_PANEL_URL = os.getenv("ADMIN_PANEL_URL", "https://sunnatilla2003.github.io/hovlikonstruktor/admin/")
# Mijozlar ko'radigan sahifa: faqat 2 namuna, 3D va 360° (o'lcham o'zgartirib bo'lmaydi).
# .env dagi WEBAPP_URL dan qat'i nazar shu ishlatiladi.
CLIENT_URL = os.getenv("CLIENT_URL", "https://sunnatilla2003.github.io/hovlikonstruktor/mijoz/")
# Faqat admin (siz) ko'radigan to'liq konstruktor: barcha loyihalar, o'lcham, smeta, PDF.
FULL_URL = os.getenv("FULL_URL", "https://sunnatilla2003.github.io/hovlikonstruktor/yangi/")
BTN_LEAD_CANCEL = "❌ Bekor qilish"

# Buyurtma holatlari (admin tugma bilan o'zgartiradi)
STATUS = {
    "new": "🆕 Yangi",
    "called": "☎️ Gaplashildi",
    "deal": "✅ Kelishildi",
    "lost": "❌ Rad etdi",
}
DUPLICATE_WINDOW = timedelta(minutes=10)     # shu vaqt ichida takror bosish yangi buyurtma emas
REMIND_AFTER = timedelta(hours=2)            # "yangi" holatda qolgan buyurtma eslatiladi
BACKUP_KEEP = 14                             # nechta kunlik nusxa saqlanadi


# ======================================================================
# Yordamchi funksiyalar
# ======================================================================
def now_local() -> datetime:
    return datetime.now(TZ)


def e(value) -> str:
    """HTML uchun xavfsiz matn."""
    return html.escape(str(value if value is not None else ""), quote=False)


def fmt_num(value) -> str:
    """12345678 -> '12 345 678'; 147.5 -> '147,5'."""
    try:
        number = float(value)
    except (TypeError, ValueError):
        return e(value)
    if number.is_integer():
        return f"{int(number):,}".replace(",", " ")
    return f"{number:,.1f}".replace(",", " ").replace(".", ",")


def fmt_money(value) -> str:
    return f"{fmt_num(round(float(value or 0)))} so'm"


def load_payload(raw: str | None) -> dict:
    try:
        data = json.loads(raw or "{}")
    except (TypeError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def is_admin(user_id: int | None) -> bool:
    return user_id is not None and user_id in config.ADMIN_IDS


# ======================================================================
# Ma'lumotlar bazasi (SQLite)
# ======================================================================
class Database:
    def __init__(self, path: str) -> None:
        self.path = path
        self.conn: aiosqlite.Connection | None = None

    async def connect(self) -> None:
        self.conn = await aiosqlite.connect(self.path)
        self.conn.row_factory = aiosqlite.Row
        await self.conn.executescript(
            """
            PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS users (
                user_id     INTEGER PRIMARY KEY,
                username    TEXT,
                full_name   TEXT,
                joined_at   TEXT NOT NULL,
                last_seen   TEXT NOT NULL,
                is_blocked  INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS orders (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id     INTEGER NOT NULL,
                order_type  TEXT NOT NULL,
                name        TEXT,
                phone       TEXT,
                sotix       REAL,
                total       INTEGER,
                payload     TEXT NOT NULL,
                created_at  TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);
            CREATE INDEX IF NOT EXISTS idx_users_joined ON users(joined_at);
            """
        )
        await self._migrate()
        await self.conn.commit()

    async def _migrate(self) -> None:
        """Eski bazani ma'lumotini saqlagan holda yangi tuzilishga o'tkazadi."""
        version = await self._scalar("PRAGMA user_version")
        if version < 1:
            if await self._scalar("SELECT COUNT(*) FROM orders"):
                await self.backup(Path(self.path).resolve().parent / "nusxalar" / "yangilanishdan-oldin.db")
            have = {r["name"] for r in await self._all("PRAGMA table_info(orders)")}
            for column, ddl in {
                "status": "TEXT NOT NULL DEFAULT 'new'",
                "project": "TEXT NOT NULL DEFAULT ''",
                "notified": "INTEGER NOT NULL DEFAULT 0",
                "reminded": "INTEGER NOT NULL DEFAULT 0",
            }.items():
                if column not in have:
                    await self.conn.execute(f"ALTER TABLE orders ADD COLUMN {column} {ddl}")
            # eski buyurtmalar haqida qayta xabar yubormaymiz
            await self.conn.execute("UPDATE orders SET notified = 1, reminded = 1")
            for row in await self._all("SELECT id, payload FROM orders"):
                project = load_payload(row["payload"]).get("project")
                if project:
                    await self.conn.execute("UPDATE orders SET project = ? WHERE id = ?", (str(project)[:80], row["id"]))
            await self.conn.execute(
                "CREATE TABLE IF NOT EXISTS pending_projects (user_id INTEGER PRIMARY KEY, project TEXT NOT NULL)"
            )
            await self.conn.execute("PRAGMA user_version = 1")

    async def _all(self, sql: str, params: tuple = ()) -> list[aiosqlite.Row]:
        async with self.conn.execute(sql, params) as cur:
            return list(await cur.fetchall())

    async def close(self) -> None:
        if self.conn:
            await self.conn.close()

    async def upsert_user(self, user_id: int, username: str | None, full_name: str) -> None:
        ts = now_local().isoformat(timespec="seconds")
        await self.conn.execute(
            """
            INSERT INTO users (user_id, username, full_name, joined_at, last_seen, is_blocked)
            VALUES (?, ?, ?, ?, ?, 0)
            ON CONFLICT(user_id) DO UPDATE SET
                username = excluded.username,
                full_name = excluded.full_name,
                last_seen = excluded.last_seen,
                is_blocked = 0
            """,
            (user_id, username, full_name, ts, ts),
        )
        await self.conn.commit()

    async def set_blocked(self, user_id: int, blocked: bool = True) -> None:
        await self.conn.execute("UPDATE users SET is_blocked = ? WHERE user_id = ?", (int(blocked), user_id))
        await self.conn.commit()

    # --- mijoz tanlagan loyiha (bot qayta ishga tushsa ham yo'qolmaydi)
    async def set_pending(self, user_id: int, project: str) -> None:
        await self.conn.execute(
            "INSERT INTO pending_projects (user_id, project) VALUES (?, ?) "
            "ON CONFLICT(user_id) DO UPDATE SET project = excluded.project",
            (user_id, project),
        )
        await self.conn.commit()

    async def get_pending(self, user_id: int) -> str:
        rows = await self._all("SELECT project FROM pending_projects WHERE user_id = ?", (user_id,))
        return rows[0]["project"] if rows else ""

    async def clear_pending(self, user_id: int) -> None:
        await self.conn.execute("DELETE FROM pending_projects WHERE user_id = ?", (user_id,))
        await self.conn.commit()

    # --- buyurtmalar
    async def add_order(self, user_id: int, name: str, phone: str, project: str = "", own_number: bool = True) -> tuple[int, bool]:
        """(raqam, yangi_mi). Yaqinda xuddi shunday buyurtma bo'lsa, o'sha qaytadi."""
        since = (now_local() - DUPLICATE_WINDOW).isoformat(timespec="seconds")
        same = await self._all(
            "SELECT id FROM orders WHERE user_id = ? AND phone = ? AND project = ? AND created_at >= ? ORDER BY id DESC LIMIT 1",
            (user_id, phone, project, since),
        )
        if same:
            return same[0]["id"], False
        kind = "zakaz" if project else "ariza"
        payload = {"type": kind, "name": name, "phone": phone, "own_number": own_number, "project": project}
        cur = await self.conn.execute(
            "INSERT INTO orders (user_id, order_type, name, phone, sotix, total, payload, created_at, project) "
            "VALUES (?, ?, ?, ?, 0, 0, ?, ?, ?)",
            (user_id, kind, name[:100], phone[:30], json.dumps(payload, ensure_ascii=False),
             now_local().isoformat(timespec="seconds"), project),
        )
        await self.conn.commit()
        return cur.lastrowid, True

    async def set_status(self, order_id: int, status: str) -> bool:
        cur = await self.conn.execute("UPDATE orders SET status = ? WHERE id = ?", (status, order_id))
        await self.conn.commit()
        return cur.rowcount > 0

    async def mark(self, order_id: int, flag: str) -> None:
        assert flag in ("notified", "reminded")
        await self.conn.execute(f"UPDATE orders SET {flag} = 1 WHERE id = ?", (order_id,))
        await self.conn.commit()

    async def undelivered(self) -> list[aiosqlite.Row]:
        return await self._all("SELECT * FROM orders WHERE notified = 0 ORDER BY id LIMIT 20")

    async def forgotten(self) -> list[aiosqlite.Row]:
        limit = (now_local() - REMIND_AFTER).isoformat(timespec="seconds")
        return await self._all(
            "SELECT * FROM orders WHERE status = 'new' AND reminded = 0 AND notified = 1 AND created_at <= ? ORDER BY id LIMIT 20",
            (limit,),
        )

    async def backup(self, target: Path) -> None:
        """Bot ishlab turganda ham butun nusxa oladi (oddiy fayl ko'chirish buzuq nusxa berishi mumkin)."""
        target.parent.mkdir(parents=True, exist_ok=True)
        part = target.with_suffix(".part")
        part.unlink(missing_ok=True)
        dest = sqlite3.connect(part, check_same_thread=False)
        try:
            await self.conn.backup(dest)
        finally:
            dest.close()
        part.replace(target)

    async def active_user_ids(self) -> list[int]:
        async with self.conn.execute("SELECT user_id FROM users WHERE is_blocked = 0") as cur:
            return [row["user_id"] for row in await cur.fetchall()]

    async def _scalar(self, sql: str, params: tuple = ()) -> int:
        async with self.conn.execute(sql, params) as cur:
            row = await cur.fetchone()
            return int(row[0] or 0) if row else 0

    async def stats(self) -> dict:
        today = now_local().date().isoformat()
        week = (now_local() - timedelta(days=7)).isoformat(timespec="seconds")
        return {
            "users_total": await self._scalar("SELECT COUNT(*) FROM users"),
            "users_active": await self._scalar("SELECT COUNT(*) FROM users WHERE is_blocked = 0"),
            "users_blocked": await self._scalar("SELECT COUNT(*) FROM users WHERE is_blocked = 1"),
            "users_today": await self._scalar("SELECT COUNT(*) FROM users WHERE substr(joined_at, 1, 10) = ?", (today,)),
            "users_week": await self._scalar("SELECT COUNT(*) FROM users WHERE joined_at >= ?", (week,)),
            "seen_today": await self._scalar("SELECT COUNT(*) FROM users WHERE substr(last_seen, 1, 10) = ?", (today,)),
            "orders_total": await self._scalar("SELECT COUNT(*) FROM orders WHERE order_type != 'kadastr'"),
            "kadastr_total": await self._scalar("SELECT COUNT(*) FROM orders WHERE order_type = 'kadastr'"),
            "orders_today": await self._scalar("SELECT COUNT(*) FROM orders WHERE substr(created_at, 1, 10) = ?", (today,)),
            "orders_week": await self._scalar("SELECT COUNT(*) FROM orders WHERE created_at >= ?", (week,)),
            "orders_new": await self._scalar("SELECT COUNT(*) FROM orders WHERE status = 'new'"),
            "orders_deal": await self._scalar("SELECT COUNT(*) FROM orders WHERE status = 'deal'"),
        }

    async def get_order(self, order_id: int) -> aiosqlite.Row | None:
        rows = await self._all("SELECT * FROM orders WHERE id = ?", (order_id,))
        return rows[0] if rows else None

    async def last_orders(self, limit: int = 10) -> list[aiosqlite.Row]:
        return await self._all("SELECT * FROM orders ORDER BY id DESC LIMIT ?", (limit,))


db = Database(config.DB_PATH)


# ======================================================================
# Klaviaturalar
# ======================================================================
def main_keyboard() -> ReplyKeyboardRemove:
    """Oldingi pastki tugmalarni olib tashlaydi: Mini App menyu tugmasi va /start orqali ochiladi."""
    return ReplyKeyboardRemove()


def project_url(data: dict, pdf: bool = False) -> str | None:
    """Mijoz loyihasini aynan o'sha holatda ochadigan havola (Mini App ?s=...)."""
    st = data.get("st")
    if not isinstance(st, str) or not st or len(st) > 3000:
        return None
    if not all(ch.isalnum() or ch in "-_" for ch in st):
        return None
    base = FULL_URL.split("#")[0].split("?")[0]
    return f"{base}?s={st}" + ("&pdf=1" if pdf else "")


def order_keyboard(row, with_profile: bool = True) -> InlineKeyboardMarkup:
    """Buyurtma ostidagi tugmalar: holat, mijozga yozish, eski buyurtmalarda loyiha havolasi."""
    oid = row["id"]
    rows = [[
        InlineKeyboardButton(text=("• " if row["status"] == key else "") + STATUS[key], callback_data=f"st:{oid}:{key}")
        for key in ("called", "deal", "lost")
    ]]
    data = load_payload(row["payload"])
    url = project_url(data)
    if url:
        rows.append([InlineKeyboardButton(text="🏠 Mijoz loyihasini ochish (3D)", web_app=WebAppInfo(url=url))])
        rows.append([InlineKeyboardButton(text="📄 PDF (brauzerda)", url=project_url(data, pdf=True))])
    if with_profile:
        rows.append([InlineKeyboardButton(text="💬 Mijozga yozish", url=f"tg://user?id={row['user_id']}")])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def order_text(row, title: str | None = None) -> str:
    """Adminga ko'rinadigan buyurtma matni (xabar, eslatma va /order_N uchun bitta joyda)."""
    data = load_payload(row["payload"])
    head = title or {"zakaz": "🏠 Buyurtma", "ariza": "📱 Ariza", "kadastr": "🏛 Kadastr arizasi"}.get(row["order_type"], "📝 Buyurtma")
    lines = [f"<b>{head} #{row['id']}</b> · {STATUS.get(row['status'], '')}", ""]
    if row["project"]:
        lines.append(f"🏡 Loyiha: <b>{e(row['project'])}</b>")
    lines.append(f"👤 {e(row['name'] or 'Ismsiz')}")
    lines.append(f"📞 <b>{e(row['phone'])}</b>" + ("" if data.get("own_number", True) else " <i>(boshqa odamning raqami)</i>"))
    if row["sotix"]:
        lines.append(f"📏 {fmt_num(row['sotix'])} sotix · 💰 {fmt_money(row['total'])}")
    for key, icon in (("variants", "🧱"), ("comment", "📝")):
        if data.get(key):
            lines.append(f"{icon} {e(str(data[key])[:600])}")
    lines.append(f"🕒 {e((row['created_at'] or '')[:16].replace('T', ' '))}")
    return "\n".join(lines)


async def send_order(bot: Bot, chat_id: int, row, title: str | None = None) -> None:
    """Mijoz profiliga havola maxfiylik sababli rad etilsa, o'sha tugmasiz qayta yuboradi."""
    try:
        await bot.send_message(chat_id, order_text(row, title), reply_markup=order_keyboard(row))
    except TelegramBadRequest:
        await bot.send_message(chat_id, order_text(row, title), reply_markup=order_keyboard(row, with_profile=False))


async def notify_admins(bot: Bot, row, title: str, flag: str) -> bool:
    """Kamida bitta adminga yetib borsa, belgilab qo'yadi. Bormasa, fon vazifasi keyin qayta urinadi."""
    delivered = False
    for admin_id in config.ADMIN_IDS:
        try:
            await send_order(bot, admin_id, row, title)
            delivered = True
        except Exception as exc:  # tarmoq uzilishi, limit, admin /start bosmagan
            log.warning("Buyurtma #%s adminga (%s) yetmadi: %s", row["id"], admin_id, exc)
    if delivered:
        await db.mark(row["id"], flag)
    return delivered


def admin_keyboard(panel_url: str | None = None) -> InlineKeyboardMarkup:
    top = [[InlineKeyboardButton(text="🛠 To'liq konstruktor", web_app=WebAppInfo(url=FULL_URL))]]
    if panel_url:
        top.append([InlineKeyboardButton(text="🖥 Admin panel (sayt)", web_app=WebAppInfo(url=panel_url))])
    return InlineKeyboardMarkup(
        inline_keyboard=top + [
            [InlineKeyboardButton(text="📊 Statistika", callback_data="adm:stats")],
            [InlineKeyboardButton(text="📦 Oxirgi buyurtmalar", callback_data="adm:orders")],
            [InlineKeyboardButton(text="📥 Excel: barcha arizalar va mijozlar", callback_data="adm:excel")],
            [InlineKeyboardButton(text="📢 Barchaga xabar yuborish", callback_data="adm:broadcast")],
            [InlineKeyboardButton(text="🔄 Yangilash", callback_data="adm:home")],
        ]
    )


def back_keyboard() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[[InlineKeyboardButton(text="⬅️ Admin panel", callback_data="adm:home")]]
    )


def confirm_broadcast_keyboard() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(text="✅ Ha, yuborish", callback_data="bc:yes"),
                InlineKeyboardButton(text="❌ Bekor qilish", callback_data="bc:no"),
            ]
        ]
    )


# Fon vazifalari (garbage collector o'chirib yubormasligi uchun havola saqlanadi)
_background_tasks: set[asyncio.Task] = set()


class Broadcast(StatesGroup):
    waiting_message = State()
    confirm = State()


# ======================================================================
# Middleware: har bir foydalanuvchini bazaga yozib borish
# ======================================================================
class UserTrackingMiddleware(BaseMiddleware):
    async def __call__(self, handler, event: TelegramObject, data: dict):
        user = data.get("event_from_user")
        chat = data.get("event_chat")
        if user and not user.is_bot and (chat is None or chat.type == "private"):
            try:
                await db.upsert_user(user.id, user.username, user.full_name)
            except Exception:  # baza xatosi botni to'xtatmasin
                log.exception("Foydalanuvchini saqlashda xato")
        return await handler(event, data)


router = Router(name="main")
router.message.filter(F.chat.type == "private")


# ======================================================================
# Foydalanuvchi handlerlari
# ======================================================================
WELCOME_TEXT = (
    "Assalomu alaykum, <b>{name}</b>! 👋\n\n"
    "🏡 <b>Hovli Uy 3D</b> — o'zbek qishloq uylari loyihalari.\n\n"
    "Bu yerda siz:\n"
    "🏠 Tayyor uy namunalarini jonli 3D ko'rinishda ko'rasiz;\n"
    "🔄 Hovlini 360° aylantirib, 🎬 sayr qilib ko'rasiz;\n"
    "🛋 «Uy ichiga kirish · 360°» tugmasi bilan xonalar ichini ko'rasiz.\n\n"
    "📐 Yeringizga mos individual loyiha, smeta va chizmalarni mutaxassisimiz tayyorlab beradi.\n\n"
    "👇 Ko'rish uchun <b>«{btn}»</b> tugmasini bosing.\n\n"
    "📞 Loyiha buyurtma qilish: <b>{phone}</b>"
)


@router.message(CommandStart())
async def cmd_start(message: Message, state: FSMContext) -> None:
    await state.clear()
    parts = (message.text or "").split(maxsplit=1)
    arg = parts[1].strip() if len(parts) > 1 else ""
    if arg.startswith("zakaz_"):
        name = PROJECT_NAMES.get(arg[6:])          # havoladagi begona matn bazaga tushmaydi
        if name:
            await db.set_pending(message.from_user.id, name)
        await ask_for_contact(message, name)
        return
    await message.answer(
        WELCOME_TEXT.format(
            name=e(message.from_user.first_name or "do'stim"),
            btn="🏠 Ochish",
            phone=e(config.PHONE_DISPLAY),
        ),
        reply_markup=main_keyboard(),
    )
    # Start bosilganda darhol Mini App ni ochadigan katta tugma
    await message.answer(
        "👇 Uy namunalarini ko'ring yoki ariza qoldiring — o'zimiz qo'ng'iroq qilamiz:",
        reply_markup=start_inline_keyboard(message.from_user.id),
    )


def start_inline_keyboard(user_id: int | None = None) -> InlineKeyboardMarkup:
    rows = [
        [InlineKeyboardButton(text="🏠 Hovli loyihalarini ochish", web_app=WebAppInfo(url=CLIENT_URL))],
        [InlineKeyboardButton(text="📝 Ariza qoldirish", callback_data="lead:start")],
    ]
    if is_admin(user_id):
        rows.append([InlineKeyboardButton(text="🖥 Admin panel", callback_data="adm:home")])
    return InlineKeyboardMarkup(inline_keyboard=rows)


# ----------------------------------------------------------------------
# Ariza: mijoz bir bosishda telefon raqamini yuboradi, adminga xabar keladi
# ----------------------------------------------------------------------
def share_contact_keyboard() -> ReplyKeyboardMarkup:
    return ReplyKeyboardMarkup(
        keyboard=[
            [KeyboardButton(text=BTN_SHARE, request_contact=True)],
            [KeyboardButton(text=BTN_LEAD_CANCEL)],
        ],
        resize_keyboard=True,
        one_time_keyboard=True,
        input_field_placeholder="Pastdagi tugma bilan raqamingizni yuboring 👇",
    )


async def ask_for_contact(message: Message, project: str | None = None) -> None:
    head = (f"🏠 Siz <b>«{e(project)}»</b> loyihasini tanladingiz.\n\n" if project else "")
    await message.answer(
        ("📝 <b>Buyurtma berish</b>\n\n" if project else "📝 <b>Ariza qoldirish</b>\n\n") + head +
        f"Pastdagi <b>«{BTN_SHARE}»</b> tugmasini bosing — raqamingiz bizga yetib boradi "
        "va mutaxassisimiz o'zi sizga qo'ng'iroq qiladi.\n\n"
        "<i>Raqamingiz faqat loyiha bo'yicha bog'lanish uchun ishlatiladi.</i>",
        reply_markup=share_contact_keyboard(),
    )


@router.callback_query(F.data == "lead:start")
async def cb_lead_start(call: CallbackQuery) -> None:
    await call.answer()
    await db.clear_pending(call.from_user.id)       # umumiy ariza — oldingi loyiha yopishib qolmasin
    await ask_for_contact(call.message)


@router.message(Command("ariza"))
async def cmd_lead(message: Message) -> None:
    await db.clear_pending(message.from_user.id)
    await ask_for_contact(message)


@router.message(F.text == BTN_LEAD_CANCEL)
async def lead_cancel(message: Message) -> None:
    await db.clear_pending(message.from_user.id)
    await message.answer("Bekor qilindi.", reply_markup=main_keyboard())
    await message.answer("👇 Davom etish uchun:", reply_markup=start_inline_keyboard(message.from_user.id))


@router.message(F.contact)
async def on_contact(message: Message, bot: Bot) -> None:
    c = message.contact
    own = c.user_id is not None and c.user_id == message.from_user.id
    phone = "+" + "".join(ch for ch in c.phone_number if ch.isdigit())
    name = " ".join(x for x in [c.first_name, c.last_name] if x) or (message.from_user.full_name or "")
    user_id = message.from_user.id
    project = await db.get_pending(user_id)
    order_id, is_new = await db.add_order(user_id, name, phone, project, own)
    await db.clear_pending(user_id)
    if is_new:
        row = await db.get_order(order_id)
        await notify_admins(bot, row, "🏠 Yangi buyurtma" if project else "📱 Yangi ariza", "notified")
    await message.answer(
        f"✅ <b>{'Buyurtmangiz' if project else 'Arizangiz'} {'qabul qilindi' if is_new else 'allaqachon qabul qilingan'}!</b> (№{order_id})\n\n"
        + (f"🏡 {e(project)}\n" if project else "")
        + f"📞 {e(phone)}\n"
        "Mutaxassisimiz tez orada sizga qo'ng'iroq qiladi.\n"
        f"Shoshilinch bo'lsa: <b>{e(config.PHONE_DISPLAY)}</b>",
        reply_markup=main_keyboard(),
    )


@router.message(Command("help"))
@router.message(F.text == BTN_ABOUT)
async def cmd_help(message: Message) -> None:
    await message.answer(
        "ℹ️ <b>Bot qanday ishlaydi?</b>\n\n"
        "1️⃣ Pastdagi <b>«🏠 Ochish»</b> tugmasini bosing — uy namunalari ochiladi.\n"
        "2️⃣ Namunani tanlang, hovlini aylantiring va 🎬 sayrni ko'ring.\n"
        "3️⃣ «Uy ichiga kirish · 360°» tugmasi bilan xonalarni ko'ring.\n"
        "4️⃣ Yeringizga mos loyiha kerak bo'lsa, <b>/ariza</b> yozing — raqamingizni bir bosishda yuborasiz, o'zimiz qo'ng'iroq qilamiz.\n\n"
        f"📞 Aloqa: <b>{e(config.PHONE_DISPLAY)}</b> ({e(config.PHONE_TEL)})",
        reply_markup=main_keyboard(),
    )


@router.message(F.text == BTN_CONTACT)
@router.message(Command("contact"))
async def cmd_contact(message: Message) -> None:
    await message.answer(
        "📞 <b>Katta va individual loyihalar uchun bog'lanish</b>\n\n"
        "Katta loyihalar, individual 3D dizayn va to'liq chizmalar bo'yicha bizga murojaat qiling!\n\n"
        f"☎️ Telefon: <b>{e(config.PHONE_DISPLAY)}</b>\n"
        f"📲 Qo'ng'iroq uchun: {e(config.PHONE_TEL)}\n\n"
        "Yoki /ariza yozing — raqamingizni bir bosishda yuborasiz, o'zimiz qo'ng'iroq qilamiz.",
        reply_markup=main_keyboard(),
    )


@router.message(F.text == BTN_KADASTR)
@router.message(Command("kadastr"))
async def cmd_kadastr(message: Message) -> None:
    await message.answer(
        "🏛 <b>Kadastr va rasmiy hujjatlar</b>\n\n"
        "1️⃣ <b>Qurilishdan oldin</b> tuman (shahar) qurilish va arxitektura bo'limidan "
        "<b>APZ</b> (arxitektura-rejalashtirish topshirig'i) va qurilishga ruxsatnoma oling. "
        "Ariza <b>my.gov.uz</b> orqali ham beriladi.\n"
        "2️⃣ Uy va qo'shimcha binolar (molxona, oshxona) uchun <b>muhrli loyiha</b> tayyorlating.\n"
        "3️⃣ Qurilish tugagach, <b>DXM</b> (Davlat xizmatlari markazi) yoki <b>my.gov.uz</b> orqali "
        "binolarni kadastrga kiritib, <b>kadastr pasporti</b>ni rasmiylashtiring.\n\n"
        "⚠️ Ruxsatsiz qurilgan binolar kadastrga o'tkazilmaydi.\n\n"
        "📑 Loyiha va kadastr bo'yicha maslahat uchun /ariza yozing yoki qo'ng'iroq qiling: "
        f"<b>{e(config.PHONE_DISPLAY)}</b>",
        reply_markup=main_keyboard(),
    )


# ======================================================================
# Admin panel
# ======================================================================
admin_router = Router(name="admin")
admin_router.message.filter(F.chat.type == "private", F.from_user.id.in_(config.ADMIN_IDS))
admin_router.callback_query.filter(F.from_user.id.in_(config.ADMIN_IDS))


PANEL_URL_LIMIT = 2000      # Telegram tugmasidagi havola juda uzun bo'lsa rad etilishi mumkin


async def build_admin_url() -> str:
    """Admin panel sahifasiga ma'lumot havolaning '#' qismida, siqilgan holda beriladi:
    bu qism serverga yuborilmaydi, faqat adminning telefonida ochiladi."""
    st = await db.stats()
    items = [
        [r["id"], (r["created_at"] or "")[:16].replace("T", " "), r["order_type"], (r["name"] or "")[:28],
         r["phone"] or "", r["project"][:30], r["user_id"], r["status"]]
        for r in await db.last_orders(60)
    ]
    stats = [st["users_total"], st["users_today"], st["orders_total"], st["orders_today"], st["orders_new"]]
    base = ADMIN_PANEL_URL.split("#")[0]
    while True:
        body = {"s": stats, "o": items, "n": st["orders_total"] + st["kadastr_total"], "t": now_local().strftime("%Y-%m-%d %H:%M")}
        raw = zlib.compress(json.dumps(body, ensure_ascii=False, separators=(",", ":")).encode(), 9)
        url = base + "#z=" + base64.urlsafe_b64encode(raw).decode().rstrip("=")
        if len(url) <= PANEL_URL_LIMIT or not items:
            return url
        items = items[:-3]


async def admin_home_text() -> str:
    s = await db.stats()
    return (
        "🛠 <b>Admin panel</b>\n\n"
        f"👥 Foydalanuvchilar: <b>{fmt_num(s['users_total'])}</b>\n"
        f"📦 Buyurtmalar: <b>{fmt_num(s['orders_total'])}</b> · 🆕 Javob kutayotgan: <b>{fmt_num(s['orders_new'])}</b>\n\n"
        "Kerakli bo'limni tanlang:"
    )


@admin_router.message(Command("konstruktor"))
async def cmd_konstruktor(message: Message) -> None:
    kb = InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text="🛠 To'liq konstruktorni ochish", web_app=WebAppInfo(url=FULL_URL))]])
    await message.answer(
        "🛠 <b>To'liq konstruktor</b> — barcha loyihalar, o'lcham, smeta, PDF, kadastr.\n"
        f"Brauzerda: {e(FULL_URL)}\n\n<i>Bu faqat sizga ko'rinadi, mijozlarga bermang.</i>",
        reply_markup=kb, disable_web_page_preview=True,
    )


@admin_router.message(Command("panel"))
async def cmd_panel(message: Message) -> None:
    kb = InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text="🖥 Admin panelni ochish", web_app=WebAppInfo(url=await build_admin_url()))]])
    await message.answer("🖥 Admin panel — buyurtmalar, arizalar va statistika:", reply_markup=kb)


@admin_router.message(Command("admin"))
async def cmd_admin(message: Message, state: FSMContext) -> None:
    await state.clear()
    await message.answer(await admin_home_text(), reply_markup=admin_keyboard(await build_admin_url()))


@admin_router.callback_query(F.data == "adm:home")
async def cb_admin_home(call: CallbackQuery, state: FSMContext) -> None:
    await state.clear()
    try:
        await call.message.edit_text(await admin_home_text(), reply_markup=admin_keyboard(await build_admin_url()))
    except TelegramBadRequest:
        pass  # matn o'zgarmagan
    await call.answer()


@admin_router.callback_query(F.data == "adm:stats")
async def cb_stats(call: CallbackQuery) -> None:
    s = await db.stats()
    text = (
        "📊 <b>Statistika</b>\n\n"
        "<b>👥 Foydalanuvchilar</b>\n"
        f"   • Jami: <b>{fmt_num(s['users_total'])}</b>\n"
        f"   • Faol (botni bloklamagan): <b>{fmt_num(s['users_active'])}</b>\n"
        f"   • Botni bloklagan: <b>{fmt_num(s['users_blocked'])}</b>\n"
        f"   • Bugun qo'shilgan: <b>{fmt_num(s['users_today'])}</b>\n"
        f"   • Oxirgi 7 kunda: <b>{fmt_num(s['users_week'])}</b>\n"
        f"   • Bugun faol bo'lgan: <b>{fmt_num(s['seen_today'])}</b>\n\n"
        "<b>📦 Arizalar</b>\n"
        f"   • Loyiha buyurtmalari: <b>{fmt_num(s['orders_total'])}</b>\n"
        f"   • Kadastr arizalari: <b>{fmt_num(s['kadastr_total'])}</b>\n"
        f"   • Bugun: <b>{fmt_num(s['orders_today'])}</b>\n"
        f"   • Oxirgi 7 kunda: <b>{fmt_num(s['orders_week'])}</b>\n"
        f"   • 🆕 Javob kutayotgan: <b>{fmt_num(s['orders_new'])}</b>\n"
        f"   • ✅ Kelishilgan: <b>{fmt_num(s['orders_deal'])}</b>\n\n"
        f"🕒 {now_local().strftime('%d.%m.%Y %H:%M')}"
    )
    try:
        await call.message.edit_text(text, reply_markup=back_keyboard())
    except TelegramBadRequest:
        pass
    await call.answer()


@admin_router.callback_query(F.data == "adm:orders")
async def cb_orders(call: CallbackQuery) -> None:
    rows = await db.last_orders(10)
    if not rows:
        text = "📦 Hozircha buyurtmalar yo'q."
    else:
        parts = ["📦 <b>Oxirgi 10 ta ariza</b>"]
        for r in rows:
            icon = {"kadastr": "🏛", "ariza": "📱", "zakaz": "🏠"}.get(r["order_type"], "📝")
            parts.append(
                f"{icon} <b>#{r['id']}</b> · {e(r['created_at'][:16].replace('T', ' '))} · {STATUS.get(r['status'], '')}\n"
                f"   👤 {e(r['name'])} · 📱 {e(r['phone'])}\n"
                + (f"   🏡 {e(r['project'])}\n" if r["project"] else "")
                + f"   🔎 /order_{r['id']}"
            )
        text = "\n\n".join(parts)
    try:
        await call.message.edit_text(text, reply_markup=back_keyboard())
    except TelegramBadRequest:
        pass
    await call.answer()


@admin_router.message(F.text.regexp(r"^/order_(\d+)(@\w+)?$"))
async def cmd_order_detail(message: Message) -> None:
    order_id = int(message.text.split("_", 1)[1].split("@")[0])
    row = await db.get_order(order_id)
    if not row:
        await message.answer(f"#{order_id} raqamli buyurtma topilmadi.")
        return
    await send_order(message.bot, message.chat.id, row)


@admin_router.callback_query(F.data.regexp(r"^st:\d+:(called|deal|lost)$"))
async def cb_status(call: CallbackQuery) -> None:
    _, raw_id, status = call.data.split(":")
    if not await db.set_status(int(raw_id), status):
        await call.answer("Buyurtma topilmadi", show_alert=True)
        return
    row = await db.get_order(int(raw_id))
    try:
        await call.message.edit_text(order_text(row), reply_markup=order_keyboard(row))
    except TelegramBadRequest:
        pass  # holat o'zgarmagan yoki xabar juda eski
    await call.answer(STATUS[status])


@admin_router.callback_query(F.data == "adm:broadcast")
async def cb_broadcast(call: CallbackQuery, state: FSMContext) -> None:
    await state.set_state(Broadcast.waiting_message)
    await call.message.edit_text(
        "📢 <b>Barchaga xabar yuborish</b>\n\n"
        "Yubormoqchi bo'lgan xabaringizni yuboring (matn, rasm, video, hujjat — istalgan turdagi).\n"
        "Xabar foydalanuvchilarga aynan shu ko'rinishda nusxalanadi.\n\n"
        "Bekor qilish uchun: /cancel",
        reply_markup=back_keyboard(),
    )
    await call.answer()


@admin_router.message(Command("cancel"))
async def cmd_cancel(message: Message, state: FSMContext) -> None:
    await state.clear()
    await message.answer("❌ Bekor qilindi.", reply_markup=main_keyboard())
    await message.answer(await admin_home_text(), reply_markup=admin_keyboard(await build_admin_url()))


@admin_router.message(Broadcast.waiting_message)
async def broadcast_receive(message: Message, state: FSMContext) -> None:
    await state.update_data(chat_id=message.chat.id, message_id=message.message_id)
    await state.set_state(Broadcast.confirm)
    count = len(await db.active_user_ids())
    await message.answer(
        f"👆 Ushbu xabar <b>{fmt_num(count)}</b> ta foydalanuvchiga yuboriladi.\nTasdiqlaysizmi?",
        reply_markup=confirm_broadcast_keyboard(),
    )


@admin_router.callback_query(Broadcast.confirm, F.data == "bc:no")
async def broadcast_cancel(call: CallbackQuery, state: FSMContext) -> None:
    await state.clear()
    await call.message.edit_text("❌ Rassilka bekor qilindi.", reply_markup=back_keyboard())
    await call.answer()


async def _copy_with_retry(bot: Bot, user_id: int, from_chat_id: int, message_id: int) -> str:
    """Natija: 'ok', 'blocked' yoki 'fail'."""
    for _ in range(3):
        try:
            await bot.copy_message(chat_id=user_id, from_chat_id=from_chat_id, message_id=message_id)
            return "ok"
        except TelegramRetryAfter as exc:
            await asyncio.sleep(exc.retry_after + 1)
        except TelegramForbiddenError:
            await db.set_blocked(user_id, True)
            return "blocked"
        except TelegramBadRequest as exc:
            if "chat not found" in str(exc).lower() or "user is deactivated" in str(exc).lower():
                await db.set_blocked(user_id, True)
                return "blocked"
            return "fail"
        except Exception:
            log.exception("Rassilka xatosi (user %s)", user_id)
            return "fail"
    return "fail"


async def run_broadcast(bot: Bot, admin_chat_id: int, from_chat_id: int, message_id: int) -> None:
    users = await db.active_user_ids()
    total = len(users)
    ok = blocked = fail = 0
    progress = await bot.send_message(admin_chat_id, f"⏳ Rassilka boshlandi: 0 / {fmt_num(total)}")

    async def show(text: str, markup: InlineKeyboardMarkup | None = None) -> None:
        try:
            await bot.edit_message_text(
                text=text, chat_id=admin_chat_id, message_id=progress.message_id, reply_markup=markup
            )
        except TelegramBadRequest:
            pass

    for i, user_id in enumerate(users, start=1):
        result = await _copy_with_retry(bot, user_id, from_chat_id, message_id)
        if result == "ok":
            ok += 1
        elif result == "blocked":
            blocked += 1
        else:
            fail += 1
        await asyncio.sleep(0.05)  # Telegram limiti: ~20-30 xabar/soniya
        if i % 50 == 0:
            await show(f"⏳ Rassilka davom etmoqda: {fmt_num(i)} / {fmt_num(total)}")
    await show(
        "✅ <b>Rassilka yakunlandi</b>\n\n"
        f"👥 Jami: <b>{fmt_num(total)}</b>\n"
        f"✅ Yetkazildi: <b>{fmt_num(ok)}</b>\n"
        f"🚫 Botni bloklagan: <b>{fmt_num(blocked)}</b>\n"
        f"⚠️ Xatolik: <b>{fmt_num(fail)}</b>",
        back_keyboard(),
    )


async def safe_broadcast(bot: Bot, admin_chat_id: int, from_chat_id: int, message_id: int) -> None:
    try:
        await run_broadcast(bot, admin_chat_id, from_chat_id, message_id)
    except Exception:
        log.exception("Rassilka to'xtab qoldi")
        try:
            await bot.send_message(admin_chat_id, "⚠️ Rassilka xatolik bilan to'xtadi. Loglarni tekshiring.")
        except Exception:
            pass


@admin_router.callback_query(Broadcast.confirm, F.data == "bc:yes")
async def broadcast_confirm(call: CallbackQuery, state: FSMContext, bot: Bot) -> None:
    data = await state.get_data()
    await state.clear()
    await call.message.edit_text("🚀 Rassilka yuborilmoqda…")
    await call.answer()
    # Fon vazifasi sifatida — bot boshqa xabarlarga javob berishda davom etadi
    task = asyncio.create_task(safe_broadcast(bot, call.message.chat.id, data["chat_id"], data["message_id"]))
    _background_tasks.add(task)
    task.add_done_callback(_background_tasks.discard)


# ----------------------------------------------------------------------
# Noma'lum xabarlar (oxirgi navbatda)
# ----------------------------------------------------------------------
fallback_router = Router(name="fallback")
fallback_router.message.filter(F.chat.type == "private")


@fallback_router.message()
async def on_unknown(message: Message) -> None:
    await message.answer(
        f"👇 Uy namunalarini ko'rish yoki ariza qoldirish uchun tugmani bosing.\n"
        f"📞 Savollar bo'lsa: <b>{e(config.PHONE_DISPLAY)}</b>",
        reply_markup=start_inline_keyboard(message.from_user.id),
    )


# ======================================================================
# Ishga tushirish
# ======================================================================
async def setup_commands(bot: Bot) -> None:
    user_commands = [
        BotCommand(command="start", description="🏠 Uy namunalarini ochish"),
        BotCommand(command="ariza", description="📝 Ariza qoldirish (qo'ng'iroq qilamiz)"),
        BotCommand(command="help", description="ℹ️ Yordam"),
        BotCommand(command="contact", description="📞 Aloqa: " + config.PHONE_DISPLAY),
        BotCommand(command="kadastr", description="🏛 Kadastr va ruxsatnoma"),
    ]
    await bot.set_my_commands(user_commands, scope=BotCommandScopeDefault())
    for admin_id in config.ADMIN_IDS:
        try:
            await bot.set_my_commands(
                user_commands + [BotCommand(command="konstruktor", description="🛠 To'liq konstruktor"), BotCommand(command="panel", description="🖥 Admin panel (sayt)"),BotCommand(command="admin", description="🛠 Admin panel"), BotCommand(command="excel", description="📥 Bazani Excel qilib olish"), BotCommand(command="nusxa", description="💾 Baza nusxasini olish"), BotCommand(command="yangilash", description="🔄 Botni yangilash")],
                scope=BotCommandScopeChat(chat_id=admin_id),
            )
        except TelegramBadRequest:
            log.warning("Admin %s hali botga /start bosmagan — admin buyruqlari keyin paydo bo'ladi.", admin_id)
    # Yozish maydoni yonidagi menyu tugmasi ham Mini App ni ochadi
    try:
        await bot.set_chat_menu_button(
            menu_button=MenuButtonWebApp(text="🏠 Ochish", web_app=WebAppInfo(url=CLIENT_URL))
        )
    except TelegramBadRequest as ex:
        log.warning("Menyu tugmasini o'rnatib bo'lmadi: %s", ex)
        await bot.set_chat_menu_button(menu_button=MenuButtonDefault())
    # Admin chatida ham umumiy tugma (oldin alohida qo'yilgan bo'lsa, bekor qilinadi)
    for admin_id in config.ADMIN_IDS:
        try:
            await bot.set_chat_menu_button(chat_id=admin_id, menu_button=MenuButtonDefault())
        except TelegramBadRequest as ex:
            log.warning("Admin menyu tugmasi (%s): %s", admin_id, ex)


# ======================================================================
# Excel eksport: arizalar va foydalanuvchilar
# ======================================================================
ORDER_TYPES = {"ariza": "Telefon ariza", "zakaz": "Loyiha buyurtmasi", "kadastr": "Kadastr", "order": "Buyurtma"}


async def build_excel() -> tuple[bytes, str, int, int]:
    async with db.conn.execute("SELECT * FROM orders ORDER BY id DESC") as cur:
        orders = [dict(r) for r in await cur.fetchall()]
    async with db.conn.execute("SELECT * FROM users ORDER BY joined_at DESC") as cur:
        users = [dict(r) for r in await cur.fetchall()]
    order_rows = [["№", "Sana", "Holati", "Turi", "Loyiha", "Ism", "Telefon", "Sotix", "Summa (so'm)", "Telegram ID", "Telegram havola"]]
    for o in orders:
        order_rows.append([
            o["id"], (o["created_at"] or "")[:16].replace("T", " "), STATUS.get(o["status"], ""),
            ORDER_TYPES.get(o["order_type"], o["order_type"]), o["project"],
            o["name"] or "", o["phone"] or "", o["sotix"] or "", o["total"] or "", o["user_id"],
            f"tg://user?id={o['user_id']}",
        ])
    user_rows = [["Telegram ID", "Ism", "Username", "Birinchi kirgan", "Oxirgi kirgan", "Botni bloklagan"]]
    for u in users:
        user_rows.append([
            u["user_id"], u["full_name"] or "", ("@" + u["username"]) if u["username"] else "",
            (u["joined_at"] or "")[:16].replace("T", " "), (u["last_seen"] or "")[:16].replace("T", " "),
            "ha" if u["is_blocked"] else "",
        ])
    stamp = now_local().strftime("%Y-%m-%d_%H-%M")
    wb = Workbook()
    for idx, (title, rows) in enumerate([("Arizalar", order_rows), ("Foydalanuvchilar", user_rows)]):
        ws = wb.active if idx == 0 else wb.create_sheet()
        ws.title = title
        for row in rows:
            ws.append([ILLEGAL_CHARACTERS_RE.sub("", v) if isinstance(v, str) else v for v in row])
        for cells in ws.iter_rows():
            for cell in cells:
                if cell.data_type == "f":     # "=..." bilan boshlangan ism formula emas, matn
                    cell.data_type = "s"
        for c in ws[1]:
            c.font = Font(bold=True, color="FFFFFF")
            c.fill = PatternFill("solid", fgColor="0E3E34")
        for col in ws.columns:
            width = max(len(str(c.value or "")) for c in col)
            ws.column_dimensions[col[0].column_letter].width = min(45, max(10, width + 2))
        ws.freeze_panes = "A2"
    buf = BytesIO()
    wb.save(buf)
    return buf.getvalue(), f"hovli-baza_{stamp}.xlsx", len(orders), len(users)


async def send_excel(bot: Bot, chat_id: int) -> None:
    data, name, n_orders, n_users = await build_excel()
    await bot.send_document(
        chat_id,
        BufferedInputFile(data, filename=name),
        caption=f"📥 <b>Baza</b>\n📱 Arizalar: <b>{n_orders}</b>\n👥 Foydalanuvchilar: <b>{n_users}</b>",
    )


@admin_router.message(Command("excel"))
async def cmd_excel(message: Message, bot: Bot) -> None:
    await send_excel(bot, message.chat.id)


@admin_router.callback_query(F.data == "adm:excel")
async def cb_excel(call: CallbackQuery, bot: Bot) -> None:
    await call.answer("Tayyorlanmoqda…")
    await send_excel(bot, call.message.chat.id)


# ======================================================================
# Fon vazifalari: yetib bormagan xabarlar, eslatma, kunlik nusxa
# ======================================================================
BOT_DIR = Path(__file__).resolve().parent
BACKUP_DIR = Path(config.DB_PATH).resolve().parent / "nusxalar"


async def care_once(bot: Bot) -> None:
    for row in await db.undelivered():
        await notify_admins(bot, row, "🏠 Yangi buyurtma" if row["project"] else "📱 Yangi ariza", "notified")
    if 9 <= now_local().hour < 21:                    # tunda bezovta qilmaymiz
        for row in await db.forgotten():
            await notify_admins(bot, row, "⏰ Javob kutyapti", "reminded")
    today = BACKUP_DIR / f"bot-{now_local():%Y-%m-%d}.db"
    if not today.exists():
        await db.backup(today)
        for old in sorted(BACKUP_DIR.glob("bot-*.db"))[:-BACKUP_KEEP]:
            old.unlink()
        log.info("Baza nusxasi olindi: %s", today.name)


async def care_loop(bot: Bot) -> None:
    while True:
        try:
            await care_once(bot)
        except Exception:
            log.exception("Fon vazifasida xato")
        await asyncio.sleep(60)


@admin_router.message(Command("nusxa"))
async def cmd_backup(message: Message, bot: Bot) -> None:
    target = BACKUP_DIR / "hozirgi.db"
    await db.backup(target)
    await bot.send_document(
        message.chat.id,
        BufferedInputFile(target.read_bytes(), filename=f"hovli-baza_{now_local():%Y-%m-%d_%H-%M}.db"),
        caption="💾 Baza nusxasi. Unda mijozlarning telefon raqamlari bor — hech kimga yubormang.",
    )


# ======================================================================
# Avtomatik yangilanish. GitHub'dagi yangi versiya avval alohida papkada sinab
# ko'riladi (bot.py --selftest); faqat sinovdan o'tsa o'rnatiladi.
# ======================================================================
UPDATE_BASE = "https://raw.githubusercontent.com/sunnatilla2003/hovlikonstruktor/main/bot/"
UPDATE_FILES = ("bot.py", "config.py", "requirements.txt")
UPDATE_EVERY = 10 * 60
RESTART_CODE = 3                 # start.bat shu kod bilan darhol qayta ishga tushiradi
REJECTED_FILE = BOT_DIR / ".update_rejected"
STARTED_AT = datetime.now(timezone.utc)
_restart = False


def _norm(data: bytes) -> bytes:
    return data.replace(b"\r\n", b"\n")


async def download_update() -> dict[str, bytes] | None:
    """Mahalliy fayllardan farq qilsa, yangi fayllar; aks holda None."""
    import aiohttp

    files: dict[str, bytes] = {}
    try:
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=30)) as s:
            for name in UPDATE_FILES:
                async with s.get(UPDATE_BASE + name, params={"t": str(int(datetime.now().timestamp()))}) as r:
                    if r.status != 200:
                        return None
                    files[name] = _norm(await r.read())
    except Exception as exc:
        log.info("Yangilanishni tekshirib bo'lmadi: %s", exc)
        return None
    current = {n: _norm((BOT_DIR / n).read_bytes()) if (BOT_DIR / n).exists() else b"" for n in UPDATE_FILES}
    return None if files == current else files


def install_update(files: dict[str, bytes]) -> bool:
    """Sinovdan o'tkazib, atomar almashtiradi. O'tmasa — eski versiya qoladi."""
    digest = hashlib.sha256(b"\0".join(files[n] for n in UPDATE_FILES)).hexdigest()
    if REJECTED_FILE.exists() and REJECTED_FILE.read_text().strip() == digest:
        return False
    with tempfile.TemporaryDirectory() as tmp:
        for name, data in files.items():
            (Path(tmp) / name).write_bytes(data)
        run = lambda *a: subprocess.run([sys.executable, *a], cwd=tmp, capture_output=True, text=True, timeout=300)  # noqa: E731
        pip = run("-m", "pip", "install", "--disable-pip-version-check", "-q", "-r", "requirements.txt")
        if pip.returncode != 0:                       # internet uzilgan bo'lishi mumkin: keyin yana urinamiz
            log.warning("Kutubxonalar o'rnatilmadi, yangilanish keyinga qoldirildi: %s", pip.stderr[-500:])
            return False
        test = run("bot.py", "--selftest")
    if test.returncode != 0:
        log.error("Yangi versiya sinovdan o'tmadi, eskisi qoldi:\n%s", (test.stderr or test.stdout)[-1500:])
        REJECTED_FILE.write_text(digest)
        return False
    for name, data in files.items():
        target = BOT_DIR / name
        if target.exists():
            (BOT_DIR / (name + ".bak")).write_bytes(target.read_bytes())
        part = BOT_DIR / (name + ".part")
        part.write_bytes(data)
        part.replace(target)
    return True


async def update_now(bot: Bot, dp: Dispatcher) -> str:
    """'yangi' — o'zgarish yo'q, 'rad' — sinovdan o'tmadi, 'ok' — o'rnatildi, bot qayta ishga tushadi."""
    global _restart
    files = await download_update()
    if not files:
        return "yangi"
    if not await asyncio.to_thread(install_update, files):
        return "rad"
    for admin_id in config.ADMIN_IDS:
        try:
            await bot.send_message(admin_id, "🔄 Bot yangilandi, 10–20 soniyada qayta ishga tushadi.")
        except Exception:
            pass
    _restart = True
    task = asyncio.create_task(dp.stop_polling())     # ishlayotgan xabarlar tugatilib, baza to'g'ri yopiladi
    _background_tasks.add(task)
    return "ok"


async def auto_update_loop(bot: Bot, dp: Dispatcher) -> None:
    await asyncio.sleep(30)
    while True:
        try:
            await update_now(bot, dp)
        except Exception:
            log.exception("Yangilanishda xato")
        await asyncio.sleep(UPDATE_EVERY)


@admin_router.message(Command("yangilash"))
async def cmd_update_now(message: Message, bot: Bot, dispatcher: Dispatcher) -> None:
    if message.date < STARTED_AT:
        return                                        # qayta ishga tushishdan oldingi buyruq
    await message.answer("🔎 Yangilanish tekshirilmoqda…")
    result = await update_now(bot, dispatcher)
    if result == "yangi":
        await message.answer("✅ Bot eng so'nggi versiyada.")
    elif result == "rad":
        await message.answer("⚠️ Yangi versiya sinovdan o'tmadi. Bot hozirgi versiyada ishlayveradi.")


# ======================================================================
def build_dispatcher() -> Dispatcher:
    dp = Dispatcher(storage=MemoryStorage())
    dp.message.outer_middleware(UserTrackingMiddleware())
    dp.callback_query.outer_middleware(UserTrackingMiddleware())
    # Tartib muhim: admin -> asosiy -> noma'lum xabarlar
    dp.include_routers(admin_router, router, fallback_router)
    return dp


async def selftest() -> None:
    """Yangi versiyani internetsiz va haqiqiy bazaga tegmasdan tekshiradi."""
    global db
    with tempfile.TemporaryDirectory() as tmp:
        db = Database(str(Path(tmp) / "t.db"))
        await db.connect()
        try:
            order_id, _ = await db.add_order(1, "Sinov", "+998000000000", next(iter(PROJECT_NAMES.values())))
            row = await db.get_order(order_id)
            order_text(row), order_keyboard(row), await admin_home_text(), await build_admin_url(), await build_excel()
            build_dispatcher()
        finally:
            await db.close()
    print("selftest ok")


def lock_single_instance() -> socket.socket | None:
    """Shu kompyuterda ikkinchi bot ochilsa, ikkalasi xabar talashadi — ikkinchisini to'xtatamiz."""
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        s.bind(("127.0.0.1", 47813))
        s.listen(1)
        return s
    except OSError:
        s.close()
        return None


async def main() -> None:
    await db.connect()
    bot = Bot(
        token=config.BOT_TOKEN,
        default=DefaultBotProperties(parse_mode=ParseMode.HTML, link_preview_is_disabled=True),
    )
    dp = build_dispatcher()
    try:
        me = await bot.get_me()
        await setup_commands(bot)
        log.info("Bot ishga tushdi: @%s | Mijoz sahifasi: %s | Adminlar: %s", me.username, CLIENT_URL, config.ADMIN_IDS)
        for job in (care_loop(bot), auto_update_loop(bot, dp)):
            _background_tasks.add(asyncio.create_task(job))
        await dp.start_polling(bot, allowed_updates=dp.resolve_used_update_types())
    finally:
        await db.close()
        await bot.session.close()


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        asyncio.run(selftest())
        sys.exit(0)
    _lock = lock_single_instance()
    if _lock is None:
        sys.exit("[XATO] Bot bu kompyuterda allaqachon ishlab turibdi. Ortiqcha qora oynani yoping.")
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        log.info("Bot to'xtatildi.")
    if _restart:
        sys.exit(RESTART_CODE)
