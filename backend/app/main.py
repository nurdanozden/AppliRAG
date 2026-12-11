"""FastAPI giriş noktası — Samsung Beyaz Eşya Müşteri Asistanı.

Çalıştırma (backend/ dizininde):  uvicorn app.main:app --reload --port 8000

Başlangıçta backend/knowledge_base/ altındaki PDF'ler arka planda otomatik indekslenir;
Gemini anahtarı backend/.env içindeki GEMINI_API_KEY'den okunur.
"""
import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from google.genai import errors as genai_errors
from pydantic import BaseModel, Field

from app.config import CORS_ORIGINS, resolve_api_key
from app.services import knowledge_base, rag_service, vector_service

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Testlerde veya manuel kullanımda kapatılabilir: AUTO_SEED=false
    if os.getenv("AUTO_SEED", "true").lower() not in ("0", "false", "no"):
        knowledge_base.start_background_seed()
    yield


app = FastAPI(title="Samsung Beyaz Eşya Müşteri Asistanı API", version="2.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST"],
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
    # Opsiyonel: yalnızca belirtilen kılavuzda ara.
    filename: str | None = None
    # Opsiyonel fallback; normalde .env'deki anahtar kullanılır.
    api_key: str | None = None


class ChatResponse(BaseModel):
    answer: str
    sources: list[Source]


class DocumentInfo(BaseModel):
    filename: str
    page_count: int
    chunk_count: int


class KnowledgeBaseStatus(BaseModel):
    state: str
    total: int
    pending: list[str]
    current: str | None
    errors: dict[str, str]


class HealthResponse(BaseModel):
    status: str
    knowledge_base: KnowledgeBaseStatus


# ---------- Yardımcılar ----------
def _get_api_key(*candidates: str | None) -> str:
    try:
        return resolve_api_key(*candidates)
    except ValueError as e:
        raise HTTPException(status_code=503, detail=str(e))


def _gemini_error(e: genai_errors.APIError) -> HTTPException:
    if e.code in (400, 401, 403) and "API key" in str(e):
        return HTTPException(status_code=503, detail="Asistan şu anda yapılandırma hatası nedeniyle yanıt veremiyor.")
    if e.code == 429:
        return HTTPException(status_code=429, detail="Asistan şu anda yoğun. Lütfen biraz sonra tekrar deneyin.")
    return HTTPException(status_code=502, detail=f"Yanıt üretilemedi: {e.message or e}")


# ---------- Endpoint'ler ----------
# Not: Endpoint'ler bilinçli olarak senkron (def); FastAPI bunları thread pool'da çalıştırır,
# böylece bloklayan Gemini/Chroma çağrıları event loop'u kilitlemez.

@app.get("/api/health", response_model=HealthResponse)
def health():
    return {"status": "ok", "knowledge_base": knowledge_base.get_status()}


@app.get("/api/documents", response_model=list[DocumentInfo])
def list_documents():
    return vector_service.list_documents()


@app.post("/api/chat", response_model=ChatResponse)
def chat(req: ChatRequest, x_gemini_api_key: str | None = Header(None)):
    key = _get_api_key(x_gemini_api_key, req.api_key)
    try:
        return rag_service.answer_question(req.question.strip(), key, filename=req.filename or None)
    except genai_errors.APIError as e:
        raise _gemini_error(e)
