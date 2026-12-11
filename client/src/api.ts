// Backend API istemcisi. Sözleşme: backend/app/main.py

export const API_BASE_URL = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || 'http://localhost:8000'
).replace(/\/+$/, '')

export type SourceChunk = { page: number; text: string }
// `chunks` opsiyonel: eski backend cevapları da çalışmaya devam etsin.
export type Source = { filename: string; pages: number[]; chunks?: SourceChunk[] }
export type ChatResponse = { answer: string; sources: Source[] }
export type KnowledgeBaseStatus = {
  state: 'idle' | 'indexing' | 'ready' | 'error'
  total: number
  pending: string[]
  current: string | null
  errors: Record<string, string>
}
export type HealthResponse = { status: string; knowledge_base: KnowledgeBaseStatus }

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API_BASE_URL}${path}`, init)
  } catch {
    throw new ApiError(0, 'Asistana şu anda ulaşılamıyor. Lütfen biraz sonra tekrar deneyin.')
  }

  if (!res.ok) {
    let detail: string | undefined
    try {
      const body = await res.json()
      if (typeof body?.detail === 'string') detail = body.detail
    } catch {
      /* gövde JSON değil */
    }
    throw new ApiError(res.status, detail || `Beklenmeyen bir hata oluştu (HTTP ${res.status}).`)
  }

  return (await res.json()) as T
}

export const api = {
  health: () => request<HealthResponse>('/api/health'),

  chat: (question: string) =>
    request<ChatResponse>('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
    }),
}

// ---- Doküman adlarını okunur başlığa çevirme ----
// Dosya adlarında Türkçe karakter yok (ör. Samsung_Camasir_Makinesi_Kilavuzu.pdf);
// bilinen kelimeler düzeltilir, gerisi olduğu gibi kalır.
const WORD_FIXES: Record<string, string> = {
  camasir: 'Çamaşır',
  bulasik: 'Bulaşık',
  buzdolabi: 'Buzdolabı',
  kilavuzu: 'Kılavuzu',
  kilavuz: 'Kılavuz',
  esya: 'Eşya',
  katalogu: 'Kataloğu',
  katalog: 'Katalog',
  kurutma: 'Kurutma',
  firin: 'Fırın',
  ocak: 'Ocak',
}

export function docTitle(filename: string): string {
  const words = filename
    .replace(/\.pdf$/i, '')
    .split(/[_\-\s]+/)
    .filter(Boolean)
    .map((w) => WORD_FIXES[w.toLocaleLowerCase('tr')] ?? w)
  // "Samsung" ön eki her dokümanda tekrarlandığı için listede gösterilmez.
  if (words.length > 1 && words[0].toLowerCase() === 'samsung') words.shift()
  return words.join(' ')
}

