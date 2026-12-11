# AppliRAG

Beyaz eşya kullanım kılavuzları (PDF) üzerinden **kaynak destekli** soru-cevap yapan bir RAG uygulaması. Her yanıt, dayandığı kılavuz sayfasıyla ve ham metin parçasıyla doğrulanabilir. Yüklenen kılavuzlarda karşılığı olmayan sorular reddedilir.

## Mimari ve Veri Akışı

```
React (Vite + TypeScript)
   │  PDF yükleme / soru
   ▼
FastAPI
   │
   ├─ Yükleme:  PyMuPDF (sayfa bazlı metin çıkarımı)
   │            → Chunking (~1000 karakter, 150 karakter örtüşme)
   │            → gemini-embedding-001 (batch)
   │            → ChromaDB (PersistentClient, backend/data/)
   │
   └─ Soru:     gemini-embedding-001 (sorgu vektörü)
                → ChromaDB benzerlik araması (top-k chunk)
                → gemini-3.5-flash-lite (guardrail'li prompt)
                → yanıt + kaynak (dosya, sayfa, snippet) eşleştirmesi
```

| Katman | Konum |
| --- | --- |
| Frontend | `client/` (React, Vite, TypeScript, Tailwind CSS) |
| API | `backend/app/main.py` (`/api/upload`, `/api/chat`, `/api/documents`, `/api/health`) |
| PDF + chunking | `backend/app/services/pdf_service.py` |
| Embedding + vektör DB | `backend/app/services/vector_service.py` |
| Yanıt üretimi | `backend/app/services/rag_service.py` |

## Öne Çıkan Teknik Kararlar

- **Taranmış PDF koruması (HTTP 422):** Metin katmanı olmayan (taranmış/görsel) PDF'ler indekslenmez. Kullanıcıya anlamlı bir hata ile `422` döner; boş içerik vektör DB'ye yazılmaz.
- **Ücretsiz API katmanına uyum:** Embedding istekleri batch'ler hâlinde ve aralarında kısa beklemelerle gönderilir. `429 / RESOURCE_EXHAUSTED` yanıtında API'nin önerdiği `retryDelay` dikkate alınarak artan beklemeyle yeniden denenir (en fazla 4 tekrar).
- **Halüsinasyon önleme:** Prompt, modeli yalnızca getirilen kılavuz parçalarına dayanmaya zorlar. Bağlamda karşılığı olmayan sorular reddedilir. Yanıttaki her kaynak tıklanabilir bir **sayfa rozeti** olarak gösterilir. Rozete tıklayınca ilgili ham chunk önizlenir ve yanıt doğrudan kaynağıyla karşılaştırılabilir.

## Kurulum ve Çalıştırma

Gereksinimler: Python 3.12+, Node.js 20+, bir [Google Gemini API anahtarı](https://aistudio.google.com/apikey).

### Backend

```bash
cd backend
python -m venv .venv
# Windows:  .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # isteğe bağlı, aşağıya bakın
uvicorn app.main:app --reload --port 8000
```

### Frontend

```bash
cd client
npm install
npm run dev
```

Uygulama varsayılan olarak `http://localhost:5173` adresinde açılır. Backend farklı bir adreste çalışıyorsa `client/.env.example` dosyasını `client/.env` olarak kopyalayıp `VITE_API_BASE_URL` değerini düzenleyin.

### Gemini API Anahtarı

İki yoldan biriyle tanımlanır:

1. **Tarayıcıdan:** Arayüzdeki API anahtarı alanına girin. Anahtar tarayıcının `localStorage`'ında tutulur ve her istekle `X-Gemini-Api-Key` header'ında gönderilir.
2. **Sunucudan:** `backend/.env` içinde `GEMINI_API_KEY=...` tanımlayın.

İkisi birden tanımlıysa tarayıcıdan gelen anahtar önceliklidir. `backend/.env` git tarafından takip edilmez.

## Testler

```bash
cd backend
pip install pytest   # requirements.txt içinde yer almaz
pytest
```

Testler Gemini API'sine istek atmaz; harici çağrılar mock'lanır.
