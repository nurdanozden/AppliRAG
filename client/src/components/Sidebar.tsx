import { AlertTriangle, ArrowLeftRight, ListChecks, Plus, Wrench, type LucideIcon } from 'lucide-react'
import type { KnowledgeBaseStatus } from '../api'
import type { BackendStatus } from './ChatPanel'
import { CATEGORIES, type CategoryId } from '../questions'

type Props = {
  status: BackendStatus
  kb: KnowledgeBaseStatus | null
  category: CategoryId | null
  onNewChat: () => void
  /** Kategoriyi seçer; ortadaki örnek soru alanı o kategorinin sorularıyla güncellenir. */
  onSelectCategory: (id: CategoryId | null) => void
}

const ICONS: Record<CategoryId, LucideIcon> = {
  errors: AlertTriangle,
  care: Wrench,
  programs: ListChecks,
  compare: ArrowLeftRight,
}

function systemStatus(status: BackendStatus, kb: KnowledgeBaseStatus | null) {
  if (status === 'offline') return { dot: 'bg-red-500', text: 'Asistana Ulaşılamıyor', pulse: false }
  if (status === 'checking' || !kb) return { dot: 'bg-white/50', text: 'Bağlanıyor...', pulse: true }
  if (kb.state === 'indexing') return { dot: 'bg-amber-400', text: 'Bilgi Bankası Hazırlanıyor...', pulse: true }
  return { dot: 'bg-emerald-400', text: 'Asistan Hazır', pulse: false }
}

export default function Sidebar({ status, kb, category, onNewChat, onSelectCategory }: Props) {
  const indicator = systemStatus(status, kb)

  return (
    <aside className="relative isolate flex w-full shrink-0 flex-col overflow-hidden bg-linear-to-b from-navy via-[#0d1a74] to-brand text-white md:h-full md:w-[292px]">
      {/* Dekor: üstte yumuşak ışık, altta ince ışıltı */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -top-24 -right-20 h-64 w-64 rounded-full bg-accent/35 blur-3xl" />
        <div className="absolute -bottom-28 -left-16 h-64 w-64 rounded-full bg-[#6aa0ff]/20 blur-3xl" />
        <div className="absolute inset-y-0 right-0 hidden w-px bg-linear-to-b from-white/0 via-white/15 to-white/0 md:block" />
      </div>

      {/* Marka */}
      <div className="px-5 pt-6">
        <span className="text-[13px] font-extrabold uppercase leading-none tracking-[0.32em] text-white">Samsung</span>
        <h1 className="mt-3 text-[15px] font-semibold tracking-tight text-white">Beyaz Eşya Müşteri Asistanı</h1>
        <p className="mt-0.5 text-xs text-white/60">Bespoke ürün destek merkezi</p>
      </div>

      <div className="px-5 py-5">
        <button
          type="button"
          onClick={onNewChat}
          className="group flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-white text-[13px] font-semibold text-brand shadow-lg shadow-black/20 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-black/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <Plus size={16} strokeWidth={2.5} className="transition-transform duration-300 group-hover:rotate-90" />
          Yeni Sohbet
        </button>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto border-t border-white/10 px-5 py-5" aria-label="Sık sorulan kategoriler">
        <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-white/50">Sık Sorulan Kategoriler</h2>
        <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-1">
          {CATEGORIES.map(({ id, title, description }) => {
            const Icon = ICONS[id]
            const active = id === category
            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => onSelectCategory(active ? null : id)}
                  aria-pressed={active}
                  className={[
                    'flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white',
                    active
                      ? 'border-white bg-white shadow-lg shadow-black/25'
                      : 'border-white/10 bg-white/[0.06] hover:border-white/20 hover:bg-white/[0.11]',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors',
                      active ? 'bg-linear-to-br from-brand to-accent text-white shadow-md shadow-brand/30' : 'bg-white/10 text-white',
                    ].join(' ')}
                  >
                    <Icon size={15} strokeWidth={2} />
                  </span>
                  <span className="min-w-0">
                    <span className={`block text-[13px] font-semibold ${active ? 'text-brand' : 'text-white'}`}>
                      {title}
                    </span>
                    <span
                      className={`mt-0.5 hidden text-[11.5px] leading-snug md:block ${active ? 'text-zinc-500' : 'text-white/60'}`}
                    >
                      {description}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      {/* Sistem durumu */}
      <div
        className="flex items-center gap-2 border-t border-white/10 px-5 py-3.5 text-xs font-medium text-white/80"
        role="status"
        aria-live="polite"
      >
        <span className="relative flex h-2 w-2">
          {indicator.pulse && (
            <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${indicator.dot}`} />
          )}
          <span className={`relative inline-flex h-2 w-2 rounded-full ${indicator.dot}`} />
        </span>
        {indicator.text}
      </div>
    </aside>
  )
}
