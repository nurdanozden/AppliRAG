"""Uygulama genel ayarları (.env dosyasından okunur)."""
import os
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")

# ChromaDB yolu, uvicorn hangi dizinden çalıştırılırsa çalıştırılsın backend/data/chroma_db olur.
CHROMA_DB_PATH = str(BACKEND_DIR / "data" / "chroma_db")
COLLECTION_NAME = "appliance_docs"
# Uygulamanın başlangıçta otomatik indekslediği PDF klasörü.
KNOWLEDGE_BASE_DIR = BACKEND_DIR / "knowledge_base"

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
# Not: text-embedding-004 Google tarafından emekliye ayrıldı; halefi gemini-embedding-001'dir.
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "gemini-embedding-001")
CHAT_MODEL = os.getenv("CHAT_MODEL", "gemini-3.5-flash-lite")
CHAT_TEMPERATURE = 0.1
TOP_K = 5

CHUNK_SIZE = 1000
CHUNK_MIN_SIZE = 800
CHUNK_OVERLAP = 150

CORS_ORIGINS = [
    o.strip()
    for o in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173,http://127.0.0.1:3000",
    ).split(",")
    if o.strip()
]


def resolve_api_key(*candidates: str | None) -> str:
    """Opsiyonel olarak istekten gelen anahtar öncelikli; yoksa backend/.env'deki GEMINI_API_KEY."""
    for key in candidates:
        if key and key.strip():
            return key.strip()
    if GEMINI_API_KEY:
        return GEMINI_API_KEY
    raise ValueError(
        "Gemini API anahtarı yapılandırılmamış. backend/.env dosyasına GEMINI_API_KEY ekleyin."
    )
