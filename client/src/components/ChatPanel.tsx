import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import ReactMarkdown from 'react-markdown'
import { AlertCircle, ArrowUp, ChevronDown, FileText, Loader2 } from 'lucide-react'
import { api, ApiError, API_BASE_URL, type Source } from '../api'

export type BackendStatus = 'checking' | 'online' | 'offline'

type Message =
  | { id: number; role: 'user'; content: string }
  | { id: number; role: 'assistant'; content: string; sources: Source[] }
  | { id: number; role: 'error'; content: string }

type Props = {
  status: BackendStatus
  documentCount: number
  onNetworkError: () => void
}

let nextId = 1

function SourceBadges({ messageId, sources }: { messageId: number; sources: Source[] }) {
  const [openFile, setOpenFile] = useState<string | null>(null)
  if (sources.length === 0) return null

  const open = sources.find((s) => s.filename === openFile)
  const panelId = `sources-${messageId}`

  return (
    <div className="mt-2">
      <div className="flex flex-wrap gap-1.5">
        {sources.map((s) => {
          const isOpen = s.filename === openFile
          return (
            <button
              key={s.filename}
              type="button"
              onClick={() => setOpenFile(isOpen ? null : s.filename)}
              aria-expanded={isOpen}
              aria-controls={panelId}
              title={isOpen ? 'Kaynak metni gizle' : 'Kaynak metni göster'}
              className={[
                'inline-flex max-w-full items-center gap-1 rounded border px-1.5 py-0.5 text-left text-[11px] transition-colors',
                isOpen
                  ? 'border-zinc-400 bg-white text-zinc-800'
                  : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-300 hover:text-zinc-800',
              ].join(' ')}
            >
              <FileText size={11} className="shrink-0 text-zinc-400" />
              <span className="truncate">{s.filename}</span>
              {s.pages.length > 0 && (
                <span className="shrink-0 text-zinc-400">· s. {s.pages.join(', ')}</span>
              )}
              <ChevronDown
                size={11}
                className={`shrink-0 text-zinc-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}
              />
            </button>
          )
        })}
      </div>

      {open && (
        <div id={panelId} className="mt-2 rounded-md border border-zinc-200 bg-zinc-50">
          {open.chunks && open.chunks.length > 0 ? (
            <ol className="divide-y divide-zinc-200">
              {open.chunks.map((c, i) => (
                <li key={i} className="px-3 py-2.5">
                  <span className="mb-1 inline-block rounded border border-zinc-200 bg-white px-1.5 text-[10px] font-medium tabular-nums text-zinc-500">
                    s. {c.page}
                  </span>
                  <p className="max-h-48 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-zinc-700 [overflow-wrap:anywhere]">
                    {c.text}
                  </p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="px-3 py-2.5 text-xs text-zinc-500">Bu kaynak için metin önizlemesi yok.</p>
          )}
        </div>
      )}
    </div>
  )
}

export default function ChatPanel({ status, documentCount, onNetworkError }: Props) {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [pending, setPending] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, pending])

  // Textarea içeriğe göre büyüsün (en fazla ~8 satır).
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`
  }, [input])

  async function send() {
    const question = input.trim()
    if (!question || pending) return
    setInput('')
    setMessages((m) => [...m, { id: nextId++, role: 'user', content: question }])
    setPending(true)
    try {
      const res = await api.chat(question)
      setMessages((m) => [
        ...m,
        { id: nextId++, role: 'assistant', content: res.answer, sources: res.sources ?? [] },
      ])
    } catch (e) {
      if (e instanceof ApiError && e.status === 0) onNetworkError()
      const text = e instanceof ApiError ? e.message : 'Beklenmeyen bir hata oluştu.'
      setMessages((m) => [...m, { id: nextId++, role: 'error', content: text }])
    } finally {
      setPending(false)
      textareaRef.current?.focus()
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      void send()
    }
  }

  const statusDot =
    status === 'online' ? 'bg-emerald-500' : status === 'offline' ? 'bg-red-500' : 'bg-zinc-300'
  const statusText =
    status === 'online' ? 'Backend bağlı' : status === 'offline' ? 'Backend bağlı değil' : 'Bağlantı kontrol ediliyor'

  return (
    <main className="flex min-h-0 min-w-0 flex-1 flex-col bg-white">
      {/* Durum çubuğu */}
      <header className="flex h-10 shrink-0 items-center gap-3 border-b border-zinc-200 px-4 text-xs text-zinc-500">
        <span className="flex items-center gap-1.5">
          <span className={`h-1.5 w-1.5 rounded-full ${statusDot}`} />
          {statusText}
        </span>
        {status === 'online' && (
          <>
            <span className="text-zinc-300">|</span>
            <span>{documentCount === 0 ? 'Doküman yok' : `${documentCount} doküman yüklü`}</span>
          </>
        )}
      </header>

      {status === 'offline' && (
        <div className="flex items-start gap-2 border-b border-red-100 bg-red-50 px-4 py-2 text-xs text-red-700">
          <AlertCircle size={14} className="mt-px shrink-0" />
          <span>
            Backend'e ulaşılamıyor: <code className="font-mono">{API_BASE_URL}</code> çalışmıyor olabilir.
            Sunucuyu <code className="font-mono">uvicorn app.main:app --reload --port 8000</code> ile başlatın.
          </span>
        </div>
      )}

      {/* Mesaj akışı */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
          {messages.length === 0 && !pending && (
            <div className="mt-[18vh] text-center">
              <p className="text-sm font-medium text-zinc-800">Kılavuzlarınız hakkında soru sorun</p>
              <p className="mt-1 text-xs text-zinc-500">
                {status === 'online' && documentCount === 0
                  ? 'Başlamak için sol menüden bir PDF yükleyin.'
                  : 'Örn. "Filtre nasıl temizlenir?" veya "E4 hata kodu ne anlama geliyor?"'}
              </p>
            </div>
          )}

          {messages.map((msg) =>
            msg.role === 'user' ? (
              <div key={msg.id} className="flex justify-end">
                <div className="max-w-[85%] whitespace-pre-wrap rounded-lg bg-zinc-100 px-3 py-2 text-sm text-zinc-900">
                  {msg.content}
                </div>
              </div>
            ) : msg.role === 'assistant' ? (
              <div key={msg.id} className="text-sm text-zinc-800">
                <div className="markdown">
                  <ReactMarkdown>{msg.content}</ReactMarkdown>
                </div>
                <SourceBadges messageId={msg.id} sources={msg.sources} />
              </div>
            ) : (
              <div
                key={msg.id}
                className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
              >
                <AlertCircle size={14} className="mt-px shrink-0" />
                <span>{msg.content}</span>
              </div>
            ),
          )}

          {pending && (
            <div className="flex items-center gap-2 text-xs text-zinc-500">
              <Loader2 size={14} className="animate-spin" />
              Yanıt hazırlanıyor...
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Mesaj kutusu */}
      <div className="shrink-0 border-t border-zinc-200 bg-white px-4 py-3">
        <form
          className="mx-auto flex w-full max-w-3xl items-end gap-2 rounded-lg border border-zinc-300 bg-white px-3 py-2 focus-within:border-zinc-500"
          onSubmit={(e) => {
            e.preventDefault()
            void send()
          }}
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Bir soru yazın..."
            className="max-h-[200px] min-h-[24px] flex-1 resize-none bg-transparent py-0.5 text-sm leading-6 text-zinc-900 outline-none placeholder:text-zinc-400"
          />
          <button
            type="submit"
            disabled={!input.trim() || pending}
            className="flex h-7 shrink-0 items-center gap-1 rounded-md bg-zinc-900 px-2.5 text-xs font-medium text-white hover:bg-zinc-700 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-400"
          >
            {pending ? <Loader2 size={13} className="animate-spin" /> : <ArrowUp size={13} />}
            Gönder
          </button>
        </form>
        <p className="mx-auto mt-1.5 max-w-3xl text-[11px] text-zinc-400">
          Enter ile gönder · Shift+Enter yeni satır
        </p>
      </div>
    </main>
  )
}
