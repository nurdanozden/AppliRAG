"""PDF okuma ve metni örtüşmeli parçalara (chunk) bölme."""
import re
from dataclasses import dataclass

import pymupdf

from app.config import CHUNK_MIN_SIZE, CHUNK_OVERLAP, CHUNK_SIZE


@dataclass
class Chunk:
    text: str
    filename: str
    page: int  # 1 tabanlı sayfa numarası
    chunk_index: int  # doküman genelindeki sıra


def _normalize(text: str) -> str:
    # Satır sonu tirelemelerini birleştir, fazla boşlukları sadeleştir.
    text = re.sub(r"(\w)-\n(\w)", r"\1\2", text)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _find_break(text: str, start: int, end: int) -> int:
    """[start+MIN, end] aralığında en doğal kesme noktasını bul (paragraf > satır > cümle > boşluk)."""
    if end >= len(text):
        return len(text)
    window_start = start + CHUNK_MIN_SIZE
    window = text[window_start:end]
    for sep in ("\n\n", "\n", ". ", "; ", ", ", " "):
        idx = window.rfind(sep)
        if idx != -1:
            return window_start + idx + len(sep)
    return end


def split_text(text: str, size: int = CHUNK_SIZE, overlap: int = CHUNK_OVERLAP) -> list[str]:
    """Metni ~800-1000 karakterlik, aralarında ~150 karakter örtüşme olan parçalara böl."""
    text = text.strip()
    if not text:
        return []
    if len(text) <= size:
        return [text]

    chunks: list[str] = []
    start = 0
    while start < len(text):
        end = _find_break(text, start, start + size)
        piece = text[start:end].strip()
        if piece:
            chunks.append(piece)
        if end >= len(text):
            break
        next_start = end - overlap
        # Örtüşmeyi kelime ortasından başlatmamak için bir sonraki boşluğa kaydır.
        space = text.find(" ", next_start, end)
        if space != -1:
            next_start = space + 1
        start = max(next_start, start + 1)
    return chunks


def extract_chunks(pdf_bytes: bytes, filename: str) -> tuple[list[Chunk], int]:
    """PDF'i sayfa sayfa okuyup parçalara böler. (chunks, toplam_sayfa) döner.

    Parçalar sayfa sınırını aşmaz; böylece her parçanın sayfa metadatası kesin olur.
    """
    chunks: list[Chunk] = []
    with pymupdf.open(stream=pdf_bytes, filetype="pdf") as doc:
        page_count = doc.page_count
        for page_no, page in enumerate(doc, start=1):
            text = _normalize(page.get_text("text", sort=True))
            for piece in split_text(text):
                chunks.append(Chunk(piece, filename, page_no, len(chunks)))
    return chunks, page_count
