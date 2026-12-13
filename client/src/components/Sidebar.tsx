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
  if (status === 'checking' || !kb) return { dot: 'bg-zinc-300', text: 'Bağlanıyor...', pulse: true }
  if (kb.state === 'indexing') return { dot: 'bg-amber-500', text: 'Bilgi Bankası Hazırlanıyor...', pulse: true }
  return { dot: 'bg-emerald-500', text: 'Asistan Hazır', pulse: false }
}

export default function Sidebar({ status, kb, category, onNewChat, onSelectCategory }: Props) {
  const indicator = systemStatus(status, kb)

  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-zinc-200 bg-surface md:h-full md:w-[292px] md:border-b-0 md:border-r">
      {/* Marka */}
      <div className="px-5 pt-5">
        <span className="inline-flex items-center rounded-md bg-brand px-2 py-1 text-[10.5px] font-bold uppercase leading-none tracking-widest text-white">
          Samsung
        </span>
        <h1 className="mt-2.5 text-[15px] font-semibold tracking-tight text-zinc-900">Beyaz Eşya Müşteri Asistanı</h1>
        <p className="mt-0.5 text-xs text-zinc-500">Bespoke ürün destek merkezi</p>
      </div>

      <div className="px-5 py-5">
        <button
          type="button"
          onClick={onNewChat}
          className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-brand text-[13px] font-semibold text-white shadow-sm shadow-brand/20 transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          <Plus size={16} strokeWidth={2.25} />
          Yeni Sohbet
        </button>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto border-t border-zinc-200/80 px-5 py-5" aria-label="Sık sorulan kategoriler">
        <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Sık Sorulan Kategoriler</h2>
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
                    'relative flex w-full items-start gap-3 overflow-hidden rounded-xl border px-3.5 py-3 text-left shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                    active ? 'border-brand/25 bg-brand-50' : 'border-zinc-200 bg-white hover:border-zinc-300',
                  ].join(' ')}
                >
                  {active && <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-brand" />}
                  <span
                    className={[
                      'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors',
                      active ? 'bg-brand text-white' : 'bg-brand-25 text-brand',
                    ].join(' ')}
                  >
                    <Icon size={14} strokeWidth={2} />
                  </span>
                  <span className="min-w-0">
                    <span className={`block text-[13px] font-semibold ${active ? 'text-brand' : 'text-zinc-900'}`}>
                      {title}
                    </span>
                    <span className="mt-0.5 hidden text-[11.5px] leading-snug text-zinc-500 md:block">{description}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      {/* Sistem durumu */}
      <div
        className="flex items-center gap-2 border-t border-zinc-200/80 px-5 py-3.5 text-xs font-medium text-zinc-600"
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
