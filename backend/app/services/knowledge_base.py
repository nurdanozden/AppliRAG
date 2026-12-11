"""Bilgi bankası: backend/knowledge_base/ altındaki PDF'leri başlangıçta otomatik indeksler.

- Yalnızca ChromaDB'de henüz bulunmayan PDF'ler işlenir (dosya adına göre).
- Embedding sırasında 429 için batch arası bekleme + exponential backoff vector_service'tedir.
- Kota nedeniyle yarıda kalan dokümanlar, kısa bir soğuma süresinden sonra yeniden denenir.
- İlerleme durumu thread-safe olarak tutulur ve /api/health ile frontend'e sunulur.
"""
import logging
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path

from google.genai import errors as genai_errors

from app.config import KNOWLEDGE_BASE_DIR, resolve_api_key
from app.services import pdf_service, vector_service

logger = logging.getLogger(__name__)

# Kota hatasıyla başarısız olan dokümanlar için tur sayısı ve turlar arası bekleme.
MAX_ROUNDS = 3
ROUND_COOLDOWN_SECONDS = 65.0


@dataclass
class SeedStatus:
    state: str = "idle"  # idle | indexing | ready | error
    total: int = 0  # bilgi bankasındaki PDF sayısı
    pending: list[str] = field(default_factory=list)  # henüz indekslenmemiş olanlar
    current: str | None = None
    errors: dict[str, str] = field(default_factory=dict)


_status = SeedStatus()
_lock = threading.Lock()
_thread: threading.Thread | None = None


def get_status() -> dict:
    with _lock:
        return {
            "state": _status.state,
            "total": _status.total,
            "pending": list(_status.pending),
            "current": _status.current,
            "errors": dict(_status.errors),
        }


def _update(**kwargs) -> None:
    with _lock:
        for k, v in kwargs.items():
            setattr(_status, k, v)


def list_pdfs(directory: Path = KNOWLEDGE_BASE_DIR) -> list[Path]:
    if not directory.is_dir():
        return []
    return sorted(p for p in directory.iterdir() if p.is_file() and p.suffix.lower() == ".pdf")


def _index_file(path: Path, api_key: str) -> int:
    chunks, _ = pdf_service.extract_chunks(path.read_bytes(), path.name)
    if not chunks:
        raise ValueError("PDF'ten metin çıkarılamadı (taranmış/görsel tabanlı olabilir).")
    return vector_service.add_chunks(chunks, api_key)


def seed_knowledge_base(directory: Path = KNOWLEDGE_BASE_DIR) -> dict:
    """Klasördeki indekslenmemiş PDF'leri parse edip vektör veritabanına ekler.

    Zaten indekslenmiş dokümanlar atlanır. Senkron çalışır; sonuç durum sözlüğünü döndürür.
    """
    pdfs = list_pdfs(directory)
    todo = [p for p in pdfs if not vector_service.document_exists(p.name)]
    _update(state="indexing", total=len(pdfs), pending=[p.name for p in todo], current=None, errors={})

    if not todo:
        logger.info("Bilgi bankası güncel (%d doküman).", len(pdfs))
        _update(state="ready")
        return get_status()

    try:
        api_key = resolve_api_key()
    except ValueError as e:
        logger.error("Bilgi bankası indekslenemedi: %s", e)
        _update(state="error", errors={p.name: "GEMINI_API_KEY tanımlı değil." for p in todo})
        return get_status()

    errors: dict[str, str] = {}
    for round_no in range(1, MAX_ROUNDS + 1):
        retry: list[Path] = []
        for path in todo:
            _update(current=path.name)
            logger.info("İndeksleniyor: %s", path.name)
            try:
                added = _index_file(path, api_key)
            except genai_errors.APIError as e:
                if vector_service.is_rate_limit(e):
                    retry.append(path)
                    errors[path.name] = "Gemini kota/limit aşıldı; tekrar denenecek."
                else:
                    errors[path.name] = f"Gemini API hatası: {e.message or e}"
                logger.warning("%s indekslenemedi: %s", path.name, e)
            except Exception as e:  # bozuk PDF vb. — diğer dosyalar etkilenmesin
                errors[path.name] = str(e)
                logger.exception("%s indekslenemedi", path.name)
            else:
                errors.pop(path.name, None)
                logger.info("%s: %d parça eklendi.", path.name, added)
                with _lock:
                    if path.name in _status.pending:
                        _status.pending.remove(path.name)
            _update(errors=dict(errors))

        if not retry or round_no == MAX_ROUNDS:
            break
        logger.info("%d doküman kota nedeniyle bekliyor; %.0f sn sonra tekrar denenecek.",
                    len(retry), ROUND_COOLDOWN_SECONDS)
        _update(current=None)
        time.sleep(ROUND_COOLDOWN_SECONDS)
        todo = retry

    for name in errors:
        if errors[name].endswith("tekrar denenecek."):
            errors[name] = "Gemini kota/limit aşıldı; sunucu yeniden başlatıldığında tekrar denenecek."
    _update(state="error" if errors else "ready", current=None, errors=errors)
    return get_status()


def start_background_seed() -> threading.Thread:
    """İndekslemeyi arka planda başlatır; sunucu bu sırada isteklere cevap vermeye devam eder."""
    global _thread
    if _thread and _thread.is_alive():
        return _thread
    _update(state="indexing")
    _thread = threading.Thread(target=_safe_seed, name="kb-seed", daemon=True)
    _thread.start()
    return _thread


def _safe_seed() -> None:
    try:
        seed_knowledge_base()
    except Exception as e:
        logger.exception("Bilgi bankası indekslemesi beklenmedik şekilde durdu")
        _update(state="error", current=None, errors={"*": str(e)})
