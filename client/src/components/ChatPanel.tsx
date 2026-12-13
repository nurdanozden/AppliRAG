import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import ReactMarkdown from 'react-markdown'
import {
  AlertCircle,
  ArrowUp,
  ChevronDown,
  FileText,
  Headset,
  Loader2,
  X,
} from 'lucide-react'
import { docTitle, type KnowledgeBaseStatus, type Source } from '../api'
import type { Message } from '../useChat'
import { CATEGORIES, type CategoryId } from '../questions'
import QuestionGrid from './QuestionGrid'

export type BackendStatus = 'checking' | 'online' | 'offline'

/** Asistan mesajlarının solundaki marka rozeti. */
function AssistantAvatar() {
  return (
    <span
      aria-hidden
      className="flex h-8 w-8 shrink-0 select-none items-center justify-center rounded-full bg-linear-to-br from-brand to-accent text-[13px] font-bold tracking-tight text-white shadow-md shadow-brand/25 ring-2 ring-white"
    >
      S
    </span>
  )
}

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
    <div className="mt-4 border-t border-zinc-100 pt-3">
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Kaynaklar</p>
      <div className="flex flex-wrap gap-2">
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
                'inline-flex max-w-full items-center gap-1.5 rounded-full border py-1 pr-2 pl-1 text-left text-xs shadow-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                isOpen
                  ? 'border-brand/40 bg-brand-50 text-brand'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:border-brand/30 hover:bg-brand-25',
              ].join(' ')}
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand">
                <FileText size={11} strokeWidth={2} />
              </span>
              <span className="truncate font-medium">{docTitle(s.filename)}</span>
              {s.pages.length > 0 && (
                <span className="shrink-0 tabular-nums text-zinc-400">s. {s.pages.join(', ')}</span>
              )}
              <ChevronDown
                size={12}
                className={`shrink-0 text-zinc-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}
              />
            </button>
          )
        })}
      </div>

      {open && (
        <div id={panelId} className="mt-2.5 overflow-hidden rounded-xl border border-zinc-200 bg-brand-25">
          {open.chunks && open.chunks.length > 0 ? (
            <ol className="divide-y divide-zinc-200">
              {open.chunks.map((c, i) => (
                <li key={i} className="px-3.5 py-3">
                  <span className="mb-1.5 inline-block rounded-md border border-brand/15 bg-white px-1.5 py-px text-[10px] font-semibold tabular-nums text-brand">
                    s. {c.page}
                  </span>
                  <p className="max-h-48 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-zinc-700 [overflow-wrap:anywhere]">
                    {c.text}
                  </p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="px-3.5 py-3 text-xs text-zinc-500">Bu kaynak için metin önizlemesi yok.</p>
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

  // Sohbet içindeyken açılan soru paneli, soru seçilince kapanır.
  function pick(question: string) {
    onPrefill(question)
    if (inChat) onSelectCategory(null)
  }

  return (
    <main className="relative isolate flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-canvas">
      {/* Dekor: yumuşak renk ışıltıları ve nokta deseni */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-40 -right-32 h-[28rem] w-[28rem] animate-drift rounded-full bg-accent/20 blur-3xl" />
        <div className="absolute -bottom-48 -left-40 h-[30rem] w-[30rem] animate-drift-slow rounded-full bg-brand/12 blur-3xl" />
        <div className="absolute top-1/3 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-white/70 blur-3xl" />
        <div className="dot-grid absolute inset-0" />
      </div>

      {status === 'offline' && (
        <div className="flex items-start gap-2 border-b border-red-100 bg-red-50 px-4 py-2 text-xs text-red-700">
          <AlertCircle size={14} className="mt-px shrink-0" />
          <span>Asistana şu anda ulaşılamıyor. Bağlantı yeniden kurulduğunda otomatik olarak devam edilecek.</span>
        </div>
      )}

      {/* Mesaj akışı */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col gap-7 px-4 py-8 sm:px-6">
          {!inChat && (
            <div className={active ? 'mt-[5vh]' : 'flex flex-1 flex-col items-center justify-center'}>
              <div className="flex flex-col items-center text-center">
                <span className="relative animate-fade-up">
                  <span aria-hidden className="absolute -inset-3 rounded-[1.75rem] bg-accent/25 blur-xl" />
                  <span
                    aria-hidden
                    className="absolute -inset-1.5 rounded-[1.4rem] border border-brand/10 bg-white/50 backdrop-blur-sm"
                  />
                  <span className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-linear-to-br from-brand via-[#2448d8] to-accent text-white shadow-xl shadow-brand/30 ring-1 ring-white/30">
                    <Headset size={28} strokeWidth={1.75} />
                  </span>
                </span>
                <h2
                  className="mt-8 animate-fade-up text-3xl font-bold tracking-tight text-zinc-900 [animation-delay:80ms] sm:text-4xl"
                >
                  Samsung Beyaz Eşya{' '}
                  <span className="bg-linear-to-r from-brand via-[#2448d8] to-accent bg-clip-text text-transparent">
                    Müşteri Asistanı
                  </span>
                </h2>
                <p className="mt-3 max-w-xl animate-fade-up text-[15px] leading-relaxed text-zinc-500 [animation-delay:160ms]">
                  Hata kodları, bakım adımları ve ürün özellikleri için resmi kullanım kılavuzlarına dayanan yanıtlar.
                </p>
                {preparing && (
                  <p className="mt-5 flex items-center gap-2 rounded-full bg-amber-50 px-3 py-1 text-xs text-amber-800">
                    <Loader2 size={13} className="animate-spin" />
                    Bilgi bankası ilk kez hazırlanıyor, bu birkaç dakika sürebilir.
                  </p>
                )}
              </div>

              {active && (
                <>
                  <div className="mt-10 mb-3 flex animate-fade-up items-baseline justify-between gap-3 [animation-delay:120ms]">
                    <h3 className="text-[13px] font-semibold text-zinc-900">
                      {active.title}
                      <span className="ml-2 font-normal text-zinc-400">{active.description}</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => onSelectCategory(null)}
                      className="shrink-0 rounded-md p-1 text-zinc-500 hover:bg-white hover:text-brand"
                      aria-label="Kategori sorularını kapat"
                    >
                      <X size={14} />
                    </button>
                  </div>
                  <QuestionGrid questions={active.questions} onPick={pick} />
                </>
              )}
            </div>
          )}

          {messages.map((msg) =>
            msg.role === 'user' ? (
              <div key={msg.id} className="flex justify-end">
                <div className="max-w-[80%] animate-fade-up whitespace-pre-wrap rounded-2xl rounded-br-md bg-linear-to-br from-brand to-[#2a52e6] px-4 py-2.5 text-sm leading-relaxed text-white shadow-lg shadow-brand/20 [overflow-wrap:anywhere]">
                  {msg.content}
                </div>
              </div>
            ) : msg.role === 'assistant' ? (
              <div key={msg.id} className="flex animate-fade-up items-start gap-3">
                <AssistantAvatar />
                <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md border border-white bg-white/85 px-4 py-3.5 text-sm shadow-[0_8px_30px_-12px_rgb(20_40_160/0.18)] ring-1 ring-zinc-900/[0.04] backdrop-blur-sm sm:px-5">
                  <div className="markdown">
                    <ReactMarkdown>{msg.content}</ReactMarkdown>
                  </div>
                  <SourceBadges messageId={msg.id} sources={msg.sources} />
                </div>
              </div>
            ) : (
              <div
                key={msg.id}
                className="ml-11 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
              >
                <AlertCircle size={14} className="mt-px shrink-0" />
                <span>{msg.content}</span>
              </div>
            ),
          )}

          {pending && (
            <div className="flex items-center gap-3">
              <AssistantAvatar />
              <div className="flex items-center gap-2 rounded-2xl border border-white bg-white/85 px-3.5 py-2 text-xs text-zinc-500 shadow-sm ring-1 ring-zinc-900/[0.04] backdrop-blur-sm">
                <Loader2 size={13} className="animate-spin text-brand" />
                Yanıt hazırlanıyor...
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Sohbet sırasında kategori seçilirse: mesaj kutusunun üstünde soru paneli */}
      {inChat && active && (
        <section
          aria-label={`${active.title} örnek soruları`}
          className="max-h-[45vh] shrink-0 overflow-y-auto border-t border-white bg-white/60 px-4 py-4 shadow-[0_-12px_30px_-20px_rgb(20_40_160/0.25)] backdrop-blur-xl sm:px-6"
        >
          <div className="mx-auto max-w-3xl">
            <div className="mb-2.5 flex items-center justify-between gap-3">
              <h3 className="text-[13px] font-semibold text-zinc-900">
                {active.title}
                <span className="ml-2 font-normal text-zinc-400">Bir soru seçin, mesaj kutusuna eklensin</span>
              </h3>
              <button
                type="button"
                onClick={() => onSelectCategory(null)}
                className="shrink-0 rounded-md p-1 text-zinc-500 hover:bg-white hover:text-brand"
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
      <div className="shrink-0 px-4 pt-2 pb-4 sm:px-6">
        <form
          className="mx-auto flex w-full max-w-3xl items-end gap-2 rounded-2xl border border-white bg-white/90 py-2.5 pr-2.5 pl-4 shadow-[0_12px_40px_-12px_rgb(20_40_160/0.28)] ring-1 ring-zinc-900/[0.06] backdrop-blur-md transition-[box-shadow] focus-within:shadow-[0_12px_40px_-10px_rgb(20_40_160/0.38)] focus-within:ring-2 focus-within:ring-brand/40"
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
            className="max-h-[200px] min-h-[24px] flex-1 resize-none bg-transparent py-1 text-sm leading-6 text-zinc-900 outline-none placeholder:text-zinc-400"
          />
          <button
            type="submit"
            disabled={!input.trim() || pending}
            className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-linear-to-r from-brand to-[#2a52e6] px-3.5 text-xs font-semibold text-white shadow-md shadow-brand/25 transition-all hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:bg-none disabled:bg-zinc-100 disabled:text-zinc-400 disabled:shadow-none"
          >
            {pending ? <Loader2 size={13} className="animate-spin" /> : <ArrowUp size={13} />}
            Gönder
          </button>
        </form>
        <p className="mx-auto mt-2 max-w-3xl text-center text-[11px] text-zinc-500/80">
          Enter ile gönder · Shift+Enter yeni satır
        </p>
      </div>
    </main>
  )
}
