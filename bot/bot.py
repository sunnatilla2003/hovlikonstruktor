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

import config

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
log = logging.getLogger("hovli-bot")

# O'zbekiston vaqti (UTC+5)
TZ = timezone(timedelta(hours=5))

BTN_OPEN = "🏠 3D Hovli-Uy Konstruktorini Ochish"
BTN_CONTACT = "📞 Aloqa"
BTN_KADASTR = "🏛 Kadastr ma'lumot"
BTN_ABOUT = "ℹ️ Bot haqida"
BTN_SHARE = "📱 Raqamimni yuborish"
PROJECT_NAMES = {
    "qishloq-uzun": "Uzun 4 xonali hovli",
    "qishloq-p": "П-shaklli 5 xonali hovli",
}
PENDING_PROJECT: dict[int, str] = {}   # mijoz tanlagan loyiha (raqam kelguncha)
ADMIN_PANEL_URL = os.getenv("ADMIN_PANEL_URL", "https://sunnatilla2003.github.io/hovlikonstruktor/admin/")
# Mijozlar ko'radigan sahifa: faqat 2 namuna, 3D va 360° (o'lcham o'zgartirib bo'lmaydi).
# .env dagi WEBAPP_URL dan qat'i nazar shu ishlatiladi.
CLIENT_URL = os.getenv("CLIENT_URL", "https://sunnatilla2003.github.io/hovlikonstruktor/mijoz/")
# Faqat admin (siz) ko'radigan to'liq konstruktor: barcha loyihalar, o'lcham, smeta, PDF.
FULL_URL = os.getenv("FULL_URL", "https://sunnatilla2003.github.io/hovlikonstruktor/yangi/")
BTN_LEAD_CANCEL = "❌ Bekor qilish"

MATERIAL_NAMES = {
    "gisht": "Pishgan g'isht",
    "blok": "Shlakoblok",
    "sement": "Sement M400 (50 kg)",
    "qum": "Qum",
    "shagal": "Shag'al",
    "armatura": "Armatura Ø12",
    "tom": "Tom yopish (profnastil)",
    "yogoch": "Yog'och / taxta",
    "deraza": "Deraza",
    "eshik": "Eshik",
    "metall": "Metall profil",
    "darvoza": "Darvoza + kalitka",
    "tandir": "Tandir",
    "kochat": "Ko'chat",
    "loy_gisht": "Xom (loy) g'isht",
    "shifer": "Shifer",
    "darvoza_yogoch": "Darvoza (o'ymakor yog'och)",
    "darvoza_kovka": "Darvoza (temir kovka)",
}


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
        await self.conn.commit()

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

    async def add_order(self, user_id: int, data: dict) -> int:
        cur = await self.conn.execute(
            """
            INSERT INTO orders (user_id, order_type, name, phone, sotix, total, payload, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                user_id,
                str(data.get("type", "order")),
                str(data.get("name", ""))[:100],
                str(data.get("phone", ""))[:30],
                float(data.get("sotix") or 0),
                int(round(float(data.get("total") or 0))),
                json.dumps(data, ensure_ascii=False),
                now_local().isoformat(timespec="seconds"),
            ),
        )
        await self.conn.commit()
        return cur.lastrowid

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
            "sum_total": await self._scalar("SELECT COALESCE(SUM(total), 0) FROM orders"),
        }

    async def get_order(self, order_id: int) -> aiosqlite.Row | None:
        async with self.conn.execute(
            "SELECT id, user_id, order_type, name, phone, sotix, total, payload, created_at FROM orders WHERE id = ?",
            (order_id,),
        ) as cur:
            return await cur.fetchone()

    async def last_orders(self, limit: int = 10) -> list[aiosqlite.Row]:
        async with self.conn.execute(
            "SELECT id, user_id, order_type, name, phone, sotix, total, created_at FROM orders ORDER BY id DESC LIMIT ?",
            (limit,),
        ) as cur:
            return list(await cur.fetchall())


db = Database(config.DB_PATH)


# ======================================================================
# Klaviaturalar
# ======================================================================
def main_keyboard() -> ReplyKeyboardRemove:
    # Pastki tugmalar olib tashlandi: Mini App faqat "🏠 Ochish" menyu tugmasi
    # va /start dagi tugma orqali ochiladi.
    return ReplyKeyboardRemove()


def _old_main_keyboard() -> ReplyKeyboardMarkup:
    return ReplyKeyboardMarkup(
        keyboard=[
            [KeyboardButton(text=BTN_OPEN, web_app=WebAppInfo(url=CLIENT_URL))],
            [KeyboardButton(text=BTN_CONTACT), KeyboardButton(text=BTN_KADASTR)],
            [KeyboardButton(text=BTN_ABOUT)],
        ],
        resize_keyboard=True,
        is_persistent=True,
        input_field_placeholder="Pastdagi tugma orqali 3D konstruktorni oching 👇",
    )


def project_url(data: dict, pdf: bool = False) -> str | None:
    """Mijoz loyihasini aynan o'sha holatda ochadigan havola (Mini App ?s=...)."""
    st = data.get("st")
    if not isinstance(st, str) or not st or len(st) > 3000:
        return None
    if not all(ch.isalnum() or ch in "-_" for ch in st):
        return None
    base = config.WEBAPP_URL.split("#")[0].split("?")[0]
    return f"{base}?s={st}" + ("&pdf=1" if pdf else "")


def order_keyboard(data: dict, user_id: int | None) -> InlineKeyboardMarkup | None:
    rows = []
    url = project_url(data)
    if url:
        rows.append([InlineKeyboardButton(text="🏠 Mijoz loyihasini ochish (3D)", web_app=WebAppInfo(url=url))])
        rows.append([InlineKeyboardButton(text="📄 PDF (brauzerda)", url=project_url(data, pdf=True))])
    if user_id:
        rows.append([InlineKeyboardButton(text="💬 Mijozga yozish", url=f"tg://user?id={user_id}")])
    return InlineKeyboardMarkup(inline_keyboard=rows) if rows else None


async def send_with_order_kb(bot: Bot, chat_id: int, text: str, data: dict, user_id: int) -> None:
    """Mijoz profiliga havola maxfiylik sababli rad etilsa, tugmasiz qayta yuboradi."""
    try:
        await bot.send_message(chat_id, text, disable_web_page_preview=True, reply_markup=order_keyboard(data, user_id))
    except TelegramBadRequest:
        await bot.send_message(chat_id, text, disable_web_page_preview=True, reply_markup=order_keyboard(data, None))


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
        pid = arg[6:]
        name = PROJECT_NAMES.get(pid, pid[:40])
        PENDING_PROJECT[message.from_user.id] = name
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
    await ask_for_contact(call.message)


@router.message(Command("ariza"))
async def cmd_lead(message: Message) -> None:
    await ask_for_contact(message)


@router.message(F.text == BTN_LEAD_CANCEL)
async def lead_cancel(message: Message) -> None:
    await message.answer("Bekor qilindi.", reply_markup=main_keyboard())
    await message.answer("👇 Davom etish uchun:", reply_markup=start_inline_keyboard(message.from_user.id))


@router.message(F.contact)
async def on_contact(message: Message, bot: Bot) -> None:
    c = message.contact
    own = c.user_id is not None and c.user_id == message.from_user.id
    phone = c.phone_number if c.phone_number.startswith("+") else "+" + c.phone_number
    name = " ".join(x for x in [c.first_name, c.last_name] if x) or (message.from_user.full_name or "")
    project = PENDING_PROJECT.pop(message.from_user.id, None)
    data = {"type": "zakaz" if project else "ariza", "name": name, "phone": phone, "own_number": own}
    if project:
        data["project"] = project
    order_id = await db.add_order(message.from_user.id, data)
    u = message.from_user
    uname = f" · @{e(u.username)}" if u.username else ""
    admin_text = (
        (f"🏠 <b>Yangi buyurtma #{order_id}</b>\n\n" if project else f"📱 <b>Yangi ariza #{order_id}</b>\n\n")
        + (f"🏡 Loyiha: <b>{e(project)}</b>\n" if project else "") +
        f"👤 {e(name)}{uname}\n"
        f"📞 <b>{e(phone)}</b>" + ("" if own else " <i>(boshqa odamning raqami)</i>") + "\n"
        f"🕒 {e(now_local().strftime('%Y-%m-%d %H:%M'))}\n\n"
        "Mijoz mijoz sahifasini ko'rib, qo'ng'iroq kutyapti."
    )
    kb = InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text="💬 Mijozga yozish", url=f"tg://user?id={u.id}")]])
    delivered = 0
    for admin_id in config.ADMIN_IDS:
        try:
            await bot.send_message(admin_id, admin_text, reply_markup=kb)
            delivered += 1
        except TelegramBadRequest:
            try:
                await bot.send_message(admin_id, admin_text)
                delivered += 1
            except Exception:
                log.exception("Arizani adminga (%s) yuborib bo'lmadi", admin_id)
        except Exception:
            log.exception("Arizani adminga (%s) yuborib bo'lmadi", admin_id)
    if delivered == 0:
        log.error("Ariza #%s hech bir adminga yetkazilmadi!", order_id)
    await message.answer(
        f"✅ <b>{'Buyurtmangiz' if project else 'Arizangiz'} qabul qilindi!</b> (№{order_id})\n\n"
        + (f"🏡 {e(project)}\n" if project else "") +
        f"📞 {e(phone)}\n"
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
        "Yoki 3D konstruktor ichidagi «📝 Loyihaga buyurtma berish» tugmasi orqali ariza qoldiring.",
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
        "📑 Kadastrga o'tadigan rasmiy muhrli loyiha buyurtma qilish uchun konstruktordagi "
        "«🏛 Kadastr» bo'limidan ariza yuboring yoki qo'ng'iroq qiling: "
        f"<b>{e(config.PHONE_DISPLAY)}</b>",
        reply_markup=main_keyboard(),
    )


# ----------------------------------------------------------------------
# Mini App dan kelgan ma'lumot (tg.sendData)
# ----------------------------------------------------------------------
def format_order_for_admin(data: dict, message: Message, order_id: int) -> str:
    user = message.from_user
    is_kadastr = data.get("type") == "kadastr"
    title = "🏛 <b>KADASTR LOYIHASI ARIZASI</b>" if is_kadastr else "🆕 <b>YANGI LOYIHA BUYURTMASI</b>"

    tg_link = f'<a href="tg://user?id={user.id}">{e(user.full_name)}</a>'
    if user.username:
        tg_link += f" (@{e(user.username)})"

    lines = [
        f"{title}  #{order_id}",
        "━━━━━━━━━━━━━━━━━━",
        f"👤 <b>Mijoz:</b> {e(data.get('name'))}",
        f"📱 <b>Telefon:</b> {e(data.get('phone'))}",
        f"💬 <b>Telegram:</b> {tg_link}",
        "━━━━━━━━━━━━━━━━━━",
        f"📏 <b>Yer:</b> {fmt_num(data.get('sotix'))} sotix "
        f"({fmt_num(data.get('width'))} × {fmt_num(data.get('depth'))} m)",
    ]
    if data.get("project"):
        lines.append(f"📁 <b>Loyiha:</b> {e(data.get('project'))}")
    if data.get("house_type"):
        house = e(data.get("house_type"))
        if data.get("bedrooms"):
            house += f", {fmt_num(data.get('bedrooms'))} yotoqxona"
        if data.get("house_area"):
            house += f", {fmt_num(data.get('house_area'))} m²"
        lines.append(f"🏠 <b>Asosiy uy:</b> {house}")

    buildings = data.get("buildings") or []
    if isinstance(buildings, list) and buildings:
        lines.append("🏗 <b>Tanlangan binolar:</b>")
        lines.extend(f"   • {e(b)}" for b in buildings[:12])

    design = []
    if data.get("facade"):
        design.append(f"fasad — {e(data['facade'])}")
    if data.get("roof"):
        design.append(f"tom — {e(data['roof'])}")
    if data.get("wall_height"):
        design.append(f"devor — {fmt_num(data['wall_height'])} m")
    if design:
        lines.append("🎨 <b>Dizayn:</b> " + ", ".join(design))
    if data.get("variants"):
        lines.append(f"🧱 <b>Variantlar:</b> {e(data.get('variants'))}")

    materials = data.get("materials") or {}
    if isinstance(materials, dict) and materials:
        lines.append("━━━━━━━━━━━━━━━━━━")
        lines.append("🧱 <b>Materiallar:</b>")
        for key, value in materials.items():
            name = MATERIAL_NAMES.get(key, key)
            if isinstance(value, (list, tuple)) and len(value) >= 2:
                lines.append(f"   • {e(name)}: {fmt_num(value[0])} {e(value[1])}")
            else:
                lines.append(f"   • {e(name)}: {fmt_num(value)}")

    lines.append("━━━━━━━━━━━━━━━━━━")
    categories = data.get("categories") or []
    if isinstance(categories, list) and categories:
        lines.append("📋 <b>Smeta bo'limlari:</b>")
        for item in categories[:6]:
            if isinstance(item, (list, tuple)) and len(item) >= 2:
                lines.append(f"   • {e(item[0])}: {fmt_money(item[1])}")
        lines.append(f"💰 <b>JAMI: {fmt_money(data.get('total'))}</b>")
    else:
        if data.get("materials_total") is not None:
            lines.append(f"📦 Materiallar: {fmt_money(data.get('materials_total'))}")
        if data.get("labor_total") is not None:
            lines.append(f"👷 Ish haqi: {fmt_money(data.get('labor_total'))}")
        if data.get("extra_total") is not None:
            lines.append(f"🚚 Kutilmagan/transport: {fmt_money(data.get('extra_total'))}")
        lines.append(f"💰 <b>JAMI (Korobka): {fmt_money(data.get('total'))}</b>")

    if data.get("comment"):
        lines.append("━━━━━━━━━━━━━━━━━━")
        lines.append(f"📝 <b>Izoh:</b> {e(data.get('comment'))}")

    lines.append(f"\n🕒 {now_local().strftime('%d.%m.%Y %H:%M')}")
    text = "\n".join(lines)
    return text[:4000]


@router.message(F.web_app_data)
async def on_webapp_data(message: Message, bot: Bot) -> None:
    raw = message.web_app_data.data
    try:
        data = json.loads(raw)
        if not isinstance(data, dict):
            raise ValueError("JSON obyekt emas")
    except (ValueError, json.JSONDecodeError):
        log.warning("Noto'g'ri web_app_data: %r", raw[:200])
        await message.answer(
            "⚠️ Ma'lumotni o'qib bo'lmadi. Iltimos, qaytadan urinib ko'ring yoki "
            f"<b>{e(config.PHONE_DISPLAY)}</b> raqamiga qo'ng'iroq qiling.",
            reply_markup=main_keyboard(),
        )
        return

    order_id = await db.add_order(message.from_user.id, data)
    admin_text = format_order_for_admin(data, message, order_id)

    delivered = 0
    for admin_id in config.ADMIN_IDS:
        try:
            await send_with_order_kb(bot, admin_id, admin_text, data, message.from_user.id)
            delivered += 1
        except Exception:
            log.exception("Buyurtmani adminga (%s) yuborib bo'lmadi", admin_id)

    if delivered == 0:
        log.error("Buyurtma #%s hech bir adminga yetkazilmadi! Admin botga /start bosganini tekshiring.", order_id)

    is_kadastr = data.get("type") == "kadastr"
    kind = "Kadastr loyihasi arizangiz" if is_kadastr else "Buyurtmangiz"
    await message.answer(
        f"✅ <b>{kind} qabul qilindi!</b> (№{order_id})\n\n"
        f"👤 {e(data.get('name'))}, {e(data.get('phone'))}\n"
        f"📏 {fmt_num(data.get('sotix'))} sotix · 💰 {fmt_money(data.get('total'))}\n\n"
        "Mutaxassisimiz tez orada siz bilan bog'lanadi.\n"
        f"Shoshilinch savollar uchun: 📞 <b>{e(config.PHONE_DISPLAY)}</b>",
        reply_markup=main_keyboard(),
    )


# ======================================================================
# Admin panel
# ======================================================================
admin_router = Router(name="admin")
admin_router.message.filter(F.chat.type == "private", F.from_user.id.in_(config.ADMIN_IDS))
admin_router.callback_query.filter(F.from_user.id.in_(config.ADMIN_IDS))


async def build_admin_url() -> str:
    """Saytdagi admin panelga ma'lumotni havola ichida (#d=...) beramiz: u faqat sizning telefoningizda ochiladi."""
    st = await db.stats()
    async with db.conn.execute("SELECT * FROM orders ORDER BY id DESC LIMIT 60") as cur:
        rows = [dict(r) for r in await cur.fetchall()]
    items = []
    for o in rows:
        try:
            proj = json.loads(o["payload"] or "{}").get("project") or ""
        except (TypeError, ValueError):
            proj = ""
        items.append([o["id"], (o["created_at"] or "")[:16].replace("T", " "), o["order_type"], (o["name"] or "")[:28],
                      o["phone"] or "", proj[:30], o["user_id"]])
    stats = [st["users_total"], st["users_today"], st["orders_total"], st["orders_today"], st["users_week"]]
    base = ADMIN_PANEL_URL.split("#")[0]
    while True:
        raw = json.dumps({"s": stats, "o": items, "t": now_local().strftime("%Y-%m-%d %H:%M")}, ensure_ascii=False, separators=(",", ":"))
        url = base + "#d=" + base64.urlsafe_b64encode(raw.encode("utf-8")).decode().rstrip("=")
        if len(url) <= 3800 or not items:
            return url
        items = items[: max(0, len(items) - 5)]


async def admin_home_text() -> str:
    s = await db.stats()
    return (
        "🛠 <b>Admin panel</b>\n\n"
        f"👥 Foydalanuvchilar: <b>{fmt_num(s['users_total'])}</b>\n"
        f"📦 Buyurtmalar: <b>{fmt_num(s['orders_total'])}</b> · 🏛 Kadastr: <b>{fmt_num(s['kadastr_total'])}</b>\n\n"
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
        f"   • Smetalar umumiy summasi: <b>{fmt_money(s['sum_total'])}</b>\n\n"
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
        parts = ["📦 <b>Oxirgi 10 ta ariza</b>\n"]
        for r in rows:
            icon = {"kadastr": "🏛", "ariza": "📱", "zakaz": "🏠"}.get(r["order_type"], "📝")
            created = r["created_at"][:16].replace("T", " ")
            try:
                proj = json.loads(r["payload"] or "{}").get("project")
            except (TypeError, ValueError):
                proj = None
            if r["order_type"] == "zakaz":
                extra = f"   🏡 {e(proj)}\n"
            elif r["order_type"] == "ariza":
                extra = "   📱 Telefon orqali ariza\n"
            else:
                extra = f"   📏 {fmt_num(r['sotix'])} sotix · 💰 {fmt_money(r['total'])}\n"
            parts.append(
                f"{icon} <b>#{r['id']}</b> · {e(created)}\n"
                f"   👤 {e(r['name'])} · 📱 {e(r['phone'])}\n"
                + extra +
                f'   💬 <a href="tg://user?id={r["user_id"]}">Telegram profil</a> · 🔎 /order_{r["id"]}'
            )
        text = "\n".join(parts)
    try:
        await call.message.edit_text(text[:4000], reply_markup=back_keyboard(), disable_web_page_preview=True)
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
    try:
        data = json.loads(row["payload"] or "{}")
    except (TypeError, ValueError):
        data = {}
    lines = [
        f"📝 <b>Buyurtma #{row['id']}</b> · {e(row['created_at'][:16].replace('T', ' '))}",
        f"👤 {e(row['name'])} · 📱 {e(row['phone'])}",
        f"📏 {fmt_num(row['sotix'])} sotix · 💰 {fmt_money(row['total'])}",
    ]
    if data.get("project"):
        lines.append(f"📁 {e(data.get('project'))}")
    if data.get("variants"):
        lines.append(f"🧱 {e(data.get('variants'))}")
    if data.get("comment"):
        lines.append(f"📝 {e(data.get('comment'))}")
    if not project_url(data):
        lines.append("\n<i>Bu buyurtma eski versiyadan kelgan — loyiha havolasi yo'q.</i>")
    await send_with_order_kb(message.bot, message.chat.id, "\n".join(lines), data, row["user_id"])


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
                user_commands + [BotCommand(command="konstruktor", description="🛠 To'liq konstruktor"), BotCommand(command="panel", description="🖥 Admin panel (sayt)"),BotCommand(command="admin", description="🛠 Admin panel"), BotCommand(command="excel", description="📥 Bazani Excel qilib olish"), BotCommand(command="yangilash", description="🔄 Botni yangilash")],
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
    order_rows = [["№", "Sana", "Turi", "Loyiha", "Ism", "Telefon", "Sotix", "Summa (so'm)", "Telegram ID", "Telegram havola"]]
    for o in orders:
        try:
            proj = json.loads(o["payload"] or "{}").get("project") or ""
        except (TypeError, ValueError):
            proj = ""
        order_rows.append([
            o["id"], (o["created_at"] or "")[:16].replace("T", " "), ORDER_TYPES.get(o["order_type"], o["order_type"]), proj,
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
    try:
        from io import BytesIO
        from openpyxl import Workbook
        from openpyxl.styles import Font, PatternFill
        wb = Workbook()
        for idx, (title, rows) in enumerate([("Arizalar", order_rows), ("Foydalanuvchilar", user_rows)]):
            ws = wb.active if idx == 0 else wb.create_sheet()
            ws.title = title
            for row in rows:
                ws.append(row)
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
    except ImportError:
        import csv
        from io import StringIO
        out = StringIO()
        w = csv.writer(out, delimiter=";")
        w.writerow(["ARIZALAR"]); w.writerows(order_rows); w.writerow([])
        w.writerow(["FOYDALANUVCHILAR"]); w.writerows(user_rows)
        return ("\ufeff" + out.getvalue()).encode("utf-8"), f"hovli-baza_{stamp}.csv", len(orders), len(users)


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
# Avtomatik yangilanish: GitHub'dagi yangi bot.py ni o'zi topib, qayta ishga tushadi.
# start.bat qayta ishga tushganda yangi fayllarni yuklab oladi.
# ======================================================================
UPDATE_URL = "https://raw.githubusercontent.com/sunnatilla2003/hovlikonstruktor/main/bot/bot.py"
UPDATE_EVERY = 10 * 60          # har 10 daqiqada tekshiradi
RESTART_CODE = 3                # start.bat shu kod bilan darhol qayta ishga tushiradi
BOT_DIR = Path(__file__).resolve().parent
TRIED_FILE = BOT_DIR / ".update_tried"
STARTED_AT = datetime.now(timezone.utc)


def _sha(data: bytes) -> str:
    return hashlib.sha256(data.replace(b"\r\n", b"\n")).hexdigest()


async def check_update() -> str | None:
    """Yangi versiya bo'lsa, uning hashini qaytaradi."""
    import aiohttp
    try:
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=30)) as s:
            async with s.get(UPDATE_URL, params={"t": str(int(datetime.now().timestamp()))}) as r:
                if r.status != 200:
                    return None
                remote = await r.read()
    except Exception as ex:
        log.info("Yangilanishni tekshirib bo'lmadi: %s", ex)
        return None
    if len(remote) < 5000:
        return None
    try:
        compile(remote, "bot.py", "exec")           # buzuq fayl bilan qayta ishga tushmaymiz
    except SyntaxError:
        log.warning("GitHub'dagi bot.py da xato bor — yangilanmadi.")
        return None
    local = (BOT_DIR / "bot.py").read_bytes()
    h = _sha(remote)
    if h == _sha(local):
        return None
    if TRIED_FILE.exists() and TRIED_FILE.read_text().strip() == h:
        return None                                  # bu versiyani allaqachon sinab ko'rganmiz
    return h


async def restart_for_update(bot: Bot, h: str) -> None:
    TRIED_FILE.write_text(h)
    for admin_id in config.ADMIN_IDS:
        try:
            await bot.send_message(admin_id, "🔄 Bot yangilanmoqda… 10–20 soniyada qayta ishga tushadi.")
        except Exception:
            pass
    log.info("Yangi versiya topildi, qayta ishga tushirilmoqda.")
    await asyncio.sleep(1)
    os._exit(RESTART_CODE)


async def auto_update_loop(bot: Bot) -> None:
    await asyncio.sleep(30)
    while True:
        h = await check_update()
        if h:
            await restart_for_update(bot, h)
        await asyncio.sleep(UPDATE_EVERY)


@admin_router.message(Command("yangilash"))
async def cmd_update_now(message: Message, bot: Bot) -> None:
    if message.date < STARTED_AT:
        return                                       # qayta ishga tushishdan oldingi buyruq
    await message.answer("🔎 Yangilanish tekshirilmoqda…")
    h = await check_update()
    if not h:
        await message.answer("✅ Bot eng so'nggi versiyada.")
        return
    await restart_for_update(bot, h)


async def main() -> None:
    await db.connect()
    bot = Bot(token=config.BOT_TOKEN, default=DefaultBotProperties(parse_mode=ParseMode.HTML))
    dp = Dispatcher(storage=MemoryStorage())

    dp.message.outer_middleware(UserTrackingMiddleware())
    dp.callback_query.outer_middleware(UserTrackingMiddleware())

    # Tartib muhim: admin -> asosiy -> noma'lum xabarlar
    dp.include_router(admin_router)
    dp.include_router(router)
    dp.include_router(fallback_router)

    me = await bot.get_me()
    await setup_commands(bot)
    log.info("Bot ishga tushdi: @%s | Mijoz sahifasi: %s | Adminlar: %s", me.username, CLIENT_URL, config.ADMIN_IDS)
    updater = asyncio.create_task(auto_update_loop(bot))

    try:
        await dp.start_polling(bot, allowed_updates=dp.resolve_used_update_types())
    finally:
        await db.close()
        await bot.session.close()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except (KeyboardInterrupt, SystemExit):
        log.info("Bot to'xtatildi.")
