import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import ReactMarkdown from 'react-markdown'
import { AlertCircle, ArrowUp, ChevronDown, FileText, Loader2, X } from 'lucide-react'
import { docTitle, type KnowledgeBaseStatus, type Source } from '../api'
import type { Message } from '../useChat'
import { CATEGORIES, FEATURED_QUESTIONS, type CategoryId } from '../questions'
import QuestionGrid from './QuestionGrid'

export type BackendStatus = 'checking' | 'online' | 'offline'

type Props = {
  status: BackendStatus
  kb: KnowledgeBaseStatus | null
  messages: Message[]
  pending: boolean
  onSend: (question: string) => Promise<boolean>
  draft: string
  onDraftChange: (value: string) => void
  /** Örnek soruyu mesaj kutusuna yazar ve odaklar (göndermez). */
  onPrefill: (question: string) => void
  category: CategoryId | null
  onSelectCategory: (id: CategoryId | null) => void
  composerRef: RefObject<HTMLTextAreaElement | null>
}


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
              <span className="truncate">{docTitle(s.filename)}</span>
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

export default function ChatPanel({
  status,
  kb,
  messages,
  pending,
  onSend,
  draft: input,
  onDraftChange: setInput,
  onPrefill,
  category,
  onSelectCategory,
  composerRef: textareaRef,
}: Props) {
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, pending])

  // Textarea içeriğe göre büyüsün (en fazla ~8 satır).
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`
  }, [input, textareaRef])

  // Cevap gelince (veya yeni sohbette) yazma alanına odaklan.
  useEffect(() => {
    if (!pending) textareaRef.current?.focus()
  }, [pending, textareaRef])

  async function send() {
    if (!input.trim() || pending) return
    const text = input
    setInput('')
    await onSend(text)
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      void send()
    }
  }

  // Hiçbir kılavuz henüz hazır değilse örnek sorular yerine bilgi notu gösterilir.
  const preparing = kb?.state === 'indexing' && kb.pending.length >= kb.total

  const inChat = messages.length > 0 || pending
  const active = CATEGORIES.find((c) => c.id === category) ?? null
  const questions = active ? active.questions : FEATURED_QUESTIONS

  // Sohbet içindeyken açılan soru paneli, soru seçilince kapanır.
  function pick(question: string) {
    onPrefill(question)
    if (inChat) onSelectCategory(null)
  }

  return (
    <main className="flex min-h-0 min-w-0 flex-1 flex-col bg-white">
      {status === 'offline' && (
        <div className="flex items-start gap-2 border-b border-red-100 bg-red-50 px-4 py-2 text-xs text-red-700">
          <AlertCircle size={14} className="mt-px shrink-0" />
          <span>Asistana şu anda ulaşılamıyor. Bağlantı yeniden kurulduğunda otomatik olarak devam edilecek.</span>
        </div>
      )}

      {/* Mesaj akışı */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
          {!inChat && (
            <div className="mt-[6vh]">
              <h2 className="text-xl font-semibold tracking-tight text-zinc-900">Merhaba, size nasıl yardımcı olabilirim?</h2>
              <p className="mt-1.5 text-sm text-zinc-500">
                Samsung çamaşır makinesi, bulaşık makinesi ve buzdolabınızla ilgili hata kodlarını, bakım
                adımlarını ve ürün özelliklerini kullanım kılavuzlarına dayanarak yanıtlıyorum.
              </p>
              {preparing && (
                <p className="mt-4 flex items-center gap-2 text-xs text-zinc-500">
                  <Loader2 size={13} className="animate-spin" />
                  Bilgi bankası ilk kez hazırlanıyor, bu birkaç dakika sürebilir.
                </p>
              )}

              <div className="mt-8 mb-2.5 flex items-baseline justify-between gap-3">
                <h3 className="text-xs font-medium text-zinc-900">
                  {active ? active.title : 'Öne çıkan sorular'}
                  <span className="ml-2 font-normal text-zinc-400">
                    {active ? active.description : 'Bir soru seçin veya kendi sorunuzu yazın'}
                  </span>
                </h3>
                {active && (
                  <button
                    type="button"
                    onClick={() => onSelectCategory(null)}
                    className="shrink-0 text-xs text-zinc-500 underline-offset-2 hover:text-zinc-900 hover:underline"
                  >
                    Tümü
                  </button>
                )}
              </div>
              <QuestionGrid questions={questions} onPick={pick} />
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

      {/* Sohbet sırasında kategori seçilirse: mesaj kutusunun üstünde soru paneli */}
      {inChat && active && (
        <section
          aria-label={`${active.title} örnek soruları`}
          className="max-h-[45vh] shrink-0 overflow-y-auto border-t border-zinc-200 bg-zinc-50 px-4 py-3"
        >
          <div className="mx-auto max-w-3xl">
            <div className="mb-2.5 flex items-center justify-between gap-3">
              <h3 className="text-xs font-medium text-zinc-900">
                {active.title}
                <span className="ml-2 font-normal text-zinc-400">Bir soru seçin, mesaj kutusuna eklensin</span>
              </h3>
              <button
                type="button"
                onClick={() => onSelectCategory(null)}
                className="shrink-0 rounded p-0.5 text-zinc-500 hover:text-zinc-900"
                aria-label="Soru panelini kapat"
              >
                <X size={14} />
              </button>
            </div>
            <QuestionGrid questions={active.questions} onPick={pick} />
          </div>
        </section>
      )}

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
            placeholder="Ürününüzle ilgili bir soru yazın..."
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
