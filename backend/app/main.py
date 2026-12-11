"""FastAPI giriş noktası.

Çalıştırma (backend/ dizininde):  uvicorn app.main:app --reload --port 8000
"""
from pathlib import Path

from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from google.genai import errors as genai_errors
from pydantic import BaseModel, Field

from app.config import CORS_ORIGINS, resolve_api_key
from app.services import pdf_service, rag_service, vector_service

MAX_UPLOAD_BYTES = 50 * 1024 * 1024  # 50 MB

app = FastAPI(title="AppliRAG API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------- Şemalar ----------
class SourceChunk(BaseModel):
    page: int
    text: str


class Source(BaseModel):
    filename: str
    pages: list[int]
    chunks: list[SourceChunk] = []


class ChatRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=4000)
    api_key: str | None = None


class ChatResponse(BaseModel):
    answer: str
    sources: list[Source]


class DocumentInfo(BaseModel):
    filename: str
    page_count: int
    chunk_count: int


class UploadResponse(BaseModel):
    filename: str
    total_pages: int
    chunks_added: int
    replaced: bool


# ---------- Yardımcılar ----------
def _get_api_key(*candidates: str | None) -> str:
    try:
        return resolve_api_key(*candidates)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


def _gemini_error(e: genai_errors.APIError) -> HTTPException:
    if e.code in (400, 401, 403) and "API key" in str(e):
        return HTTPException(status_code=401, detail="Geçersiz Gemini API anahtarı.")
    if e.code == 429:
        return HTTPException(status_code=429, detail="Gemini API kota/limit aşıldı. Lütfen biraz sonra tekrar deneyin.")
    return HTTPException(status_code=502, detail=f"Gemini API hatası: {e.message or e}")


# ---------- Endpoint'ler ----------
# Not: Endpoint'ler bilinçli olarak senkron (def); FastAPI bunları thread pool'da çalıştırır,
# böylece bloklayan Gemini/Chroma çağrıları event loop'u kilitlemez.

@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.post("/api/upload", response_model=UploadResponse)
def upload_document(
    file: UploadFile = File(...),
    api_key: str | None = Form(None),
    x_gemini_api_key: str | None = Header(None),
):
    key = _get_api_key(x_gemini_api_key, api_key)

    filename = Path(file.filename or "").name
    if not filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Yalnızca PDF dosyaları yüklenebilir.")

    data = file.file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Dosya boyutu 50 MB sınırını aşıyor.")
    if not data.startswith(b"%PDF"):
        raise HTTPException(status_code=400, detail="Geçerli bir PDF dosyası değil.")

    try:
        chunks, total_pages = pdf_service.extract_chunks(data, filename)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"PDF okunamadı: {e}")

    if not chunks:
        raise HTTPException(
            status_code=422,
            detail="PDF'ten metin çıkarılamadı (taranmış/görsel tabanlı bir PDF olabilir).",
        )

    replaced = vector_service.document_exists(filename)
    try:
        added = vector_service.add_chunks(chunks, key)
    except genai_errors.APIError as e:
        raise _gemini_error(e)

    return UploadResponse(filename=filename, total_pages=total_pages, chunks_added=added, replaced=replaced)


@app.get("/api/documents", response_model=list[DocumentInfo])
def list_documents():
    return vector_service.list_documents()


@app.delete("/api/documents/{filename}")
def delete_document(filename: str):
    deleted = vector_service.delete_document(filename)
    if deleted == 0:
        raise HTTPException(status_code=404, detail=f"'{filename}' adlı doküman bulunamadı.")
    return {"filename": filename, "deleted_chunks": deleted}


@app.post("/api/chat", response_model=ChatResponse)
def chat(req: ChatRequest, x_gemini_api_key: str | None = Header(None)):
    key = _get_api_key(x_gemini_api_key, req.api_key)
    try:
        return rag_service.answer_question(req.question.strip(), key)
    except genai_errors.APIError as e:
        raise _gemini_error(e)
