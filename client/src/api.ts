// Backend API istemcisi. Sözleşme: backend/app/main.py

export const API_BASE_URL = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || 'http://localhost:8000'
).replace(/\/+$/, '')

const API_KEY_STORAGE = 'applirag.geminiApiKey'

export type SourceChunk = { page: number; text: string }
// `chunks` opsiyonel: eski backend cevapları da çalışmaya devam etsin.
export type Source = { filename: string; pages: number[]; chunks?: SourceChunk[] }
export type ChatResponse = { answer: string; sources: Source[] }
export type DocumentInfo = { filename: string; page_count: number; chunk_count: number }
export type UploadResponse = {
  filename: string
  total_pages: number
  chunks_added: number
  replaced: boolean
}

type Context = 'general' | 'upload' | 'chat' | 'delete'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function getStoredApiKey(): string {
  try {
    return localStorage.getItem(API_KEY_STORAGE) ?? ''
  } catch {
    return ''
  }
}

export function setStoredApiKey(key: string) {
  try {
    const trimmed = key.trim()
    if (trimmed) localStorage.setItem(API_KEY_STORAGE, trimmed)
    else localStorage.removeItem(API_KEY_STORAGE)
  } catch {
    /* localStorage erişilemiyorsa sessizce geç */
  }
}

const KEY_MESSAGE = 'API anahtarı geçersiz veya eksik. Sol menüden geçerli bir Gemini API anahtarı girin.'

function messageFor(status: number, detail: string | undefined, context: Context): string {
  switch (status) {
    case 401:
      return KEY_MESSAGE
    case 422:
      if (context === 'upload') {
        return 'PDF taranmış/görsel tabanlı görünüyor, metin çıkarılamadı.'
      }
      return detail || 'İstek geçersiz.'
    case 400:
      // Backend, anahtar hiç bulunamadığında da 400 döner.
      if (detail && /anahtar|api key/i.test(detail)) return KEY_MESSAGE
      if (context === 'upload') return 'Sadece metin içeren PDF yüklenebilir.'
      return detail || 'Geçersiz istek.'
    default:
      return detail || `Beklenmeyen bir hata oluştu (HTTP ${status}).`
  }
}

async function request<T>(path: string, init: RequestInit = {}, context: Context = 'general'): Promise<T> {
  const headers = new Headers(init.headers)
  const key = getStoredApiKey()
  // Anahtar boşsa header gönderilmez; backend .env'deki anahtara düşer.
  if (key) headers.set('X-Gemini-Api-Key', key)

  let res: Response
  try {
    res = await fetch(`${API_BASE_URL}${path}`, { ...init, headers })
  } catch {
    throw new ApiError(
      0,
      `Backend'e ulaşılamıyor. ${API_BASE_URL.replace(/^https?:\/\//, '')} çalışmıyor olabilir; sunucuyu başlatıp tekrar deneyin.`,
    )
  }

  if (!res.ok) {
    let detail: string | undefined
    try {
      const body = await res.json()
      if (typeof body?.detail === 'string') detail = body.detail
    } catch {
      /* gövde JSON değil */
    }
    throw new ApiError(res.status, messageFor(res.status, detail, context))
  }

  return (await res.json()) as T
}

export const api = {
  health: () => request<{ status: string }>('/api/health'),

  listDocuments: () => request<DocumentInfo[]>('/api/documents'),

  upload: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<UploadResponse>('/api/upload', { method: 'POST', body: form }, 'upload')
  },

  deleteDocument: (filename: string) =>
    request<{ filename: string; deleted_chunks: number }>(
      `/api/documents/${encodeURIComponent(filename)}`,
      { method: 'DELETE' },
      'delete',
    ),

  chat: (question: string) =>
    request<ChatResponse>(
      '/api/chat',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
      },
      'chat',
    ),
}
