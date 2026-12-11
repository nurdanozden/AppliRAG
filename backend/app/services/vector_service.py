"""ChromaDB (kalıcı) + Gemini embedding işlemleri."""
import hashlib
import logging
import re
import time
from collections import defaultdict

import chromadb
from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from app.config import CHROMA_DB_PATH, COLLECTION_NAME, EMBEDDING_MODEL
from app.services.pdf_service import Chunk

logger = logging.getLogger(__name__)

# Ücretsiz katmanda dakikalık kotaya takılmamak için küçük gruplar + gruplar arası bekleme.
# (Gemini embed_content tek istekte en fazla 100 metin kabul eder.)
EMBED_BATCH_SIZE = 20
EMBED_BATCH_DELAY_SECONDS = 1.5
# 429 / RESOURCE_EXHAUSTED için yeniden deneme beklemeleri (en fazla 4 tekrar).
RETRY_BACKOFF_SECONDS = (5.0, 12.0, 25.0, 45.0)
# API bundan uzun bekleme isterse (ör. günlük kota bitti) beklemek anlamsız; hemen hata ver.
MAX_RETRY_DELAY_SECONDS = 90.0

_client = chromadb.PersistentClient(path=CHROMA_DB_PATH)
_collection = _client.get_or_create_collection(
    name=COLLECTION_NAME,
    metadata={"hnsw:space": "cosine"},
    embedding_function=None,  # Embedding'leri Gemini ile kendimiz üretiyoruz.
)


def is_rate_limit(e: genai_errors.APIError) -> bool:
    return e.code == 429 or (e.status or "").upper() == "RESOURCE_EXHAUSTED"


def _parse_duration(value: str) -> float | None:
    m = re.fullmatch(r"\s*([\d.]+)\s*(ms|s)?\s*", value)
    if not m:
        return None
    seconds = float(m.group(1))
    return seconds / 1000 if m.group(2) == "ms" else seconds


def _suggested_retry_delay(e: genai_errors.APIError) -> float | None:
    """API'nin önerdiği bekleme süresini (saniye) bulur: önce RetryInfo, sonra mesaj metni."""
    details = e.details if isinstance(e.details, dict) else {}
    error = details.get("error", details)
    for item in (error.get("details") or []) if isinstance(error, dict) else []:
        if isinstance(item, dict) and "retryDelay" in item:
            delay = _parse_duration(str(item["retryDelay"]))
            if delay is not None:
                return delay
    m = re.search(r"retry in\s+([\d.]+\s*(?:ms|s))", e.message or str(e), re.IGNORECASE)
    return _parse_duration(m.group(1)) if m else None


def _embed_batch_with_retry(client: genai.Client, batch: list[str], task_type: str):
    for attempt in range(len(RETRY_BACKOFF_SECONDS) + 1):
        try:
            return client.models.embed_content(
                model=EMBEDDING_MODEL,
                contents=batch,
                config=types.EmbedContentConfig(task_type=task_type),
            )
        except genai_errors.APIError as e:
            if not is_rate_limit(e) or attempt == len(RETRY_BACKOFF_SECONDS):
                raise
            suggested = _suggested_retry_delay(e)
            if suggested is not None and suggested > MAX_RETRY_DELAY_SECONDS:
                raise
            # API'nin önerdiği süreye uy (+1 sn pay); yoksa sıradaki backoff süresini kullan.
            delay = suggested + 1.0 if suggested is not None else RETRY_BACKOFF_SECONDS[attempt]
            logger.warning(
                "Gemini embedding kota/limit (429); %.1f sn sonra tekrar denenecek (%d/%d).",
                delay, attempt + 1, len(RETRY_BACKOFF_SECONDS),
            )
            time.sleep(delay)
    raise AssertionError("unreachable")


def _embed(texts: list[str], api_key: str, task_type: str) -> list[list[float]]:
    client = genai.Client(api_key=api_key)
    vectors: list[list[float]] = []
    for i in range(0, len(texts), EMBED_BATCH_SIZE):
        if i > 0:
            time.sleep(EMBED_BATCH_DELAY_SECONDS)
        batch = texts[i : i + EMBED_BATCH_SIZE]
        result = _embed_batch_with_retry(client, batch, task_type)
        vectors.extend(e.values for e in result.embeddings)
    return vectors


def _chunk_id(filename: str, chunk_index: int) -> str:
    digest = hashlib.sha1(filename.encode("utf-8")).hexdigest()[:16]
    return f"{digest}-{chunk_index}"


def add_chunks(chunks: list[Chunk], api_key: str) -> int:
    """Parçaları embed edip kaydeder. Aynı isimli doküman varsa önce silinir (yeniden yükleme)."""
    if not chunks:
        return 0
    filename = chunks[0].filename
    embeddings = _embed([c.text for c in chunks], api_key, "RETRIEVAL_DOCUMENT")

    # Embedding başarılı olduktan sonra eski kayıtları sil; böylece hata olursa eski veri kaybolmaz.
    delete_document(filename)
    _collection.add(
        ids=[_chunk_id(c.filename, c.chunk_index) for c in chunks],
        embeddings=embeddings,
        documents=[c.text for c in chunks],
        metadatas=[
            {"filename": c.filename, "page": c.page, "chunk_index": c.chunk_index}
            for c in chunks
        ],
    )
    return len(chunks)


def query(question: str, api_key: str, top_k: int, filename: str | None = None) -> list[dict]:
    """Soruya en yakın top_k parçayı döndürür. filename verilirse yalnızca o dokümanda arar."""
    total = _collection.count()
    if total == 0:
        return []
    where = {"filename": filename} if filename else None
    if where and not document_exists(filename):
        return []
    [q_vec] = _embed([question], api_key, "RETRIEVAL_QUERY")
    res = _collection.query(
        query_embeddings=[q_vec],
        n_results=min(top_k, total),
        where=where,
        include=["documents", "metadatas", "distances"],
    )
    return [
        {"text": doc, "filename": meta["filename"], "page": int(meta["page"]), "distance": dist}
        for doc, meta, dist in zip(res["documents"][0], res["metadatas"][0], res["distances"][0])
    ]


def list_documents() -> list[dict]:
    data = _collection.get(include=["metadatas"])
    pages: dict[str, set[int]] = defaultdict(set)
    chunk_counts: dict[str, int] = defaultdict(int)
    for meta in data["metadatas"] or []:
        name = meta["filename"]
        pages[name].add(int(meta["page"]))
        chunk_counts[name] += 1
    return [
        {"filename": name, "page_count": len(pages[name]), "chunk_count": chunk_counts[name]}
        for name in sorted(pages)
    ]


def document_exists(filename: str) -> bool:
    return bool(_collection.get(where={"filename": filename}, limit=1)["ids"])


def delete_document(filename: str) -> int:
    ids = _collection.get(where={"filename": filename})["ids"]
    if ids:
        _collection.delete(ids=ids)
    return len(ids)
