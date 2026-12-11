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
    <aside className="flex w-full shrink-0 flex-col border-b border-zinc-200 bg-zinc-50 md:h-full md:w-[288px] md:border-b-0 md:border-r">
      {/* Marka */}
      <div className="px-4 pt-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-900">Samsung</p>
        <h1 className="mt-0.5 text-[15px] font-semibold tracking-tight text-zinc-900">
          Beyaz Eşya Müşteri Asistanı
        </h1>
      </div>

      <div className="px-4 py-4">
        <button
          type="button"
          onClick={onNewChat}
          className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-zinc-900 text-[13px] font-medium text-white hover:bg-zinc-700"
        >
          <Plus size={15} />
          Yeni Sohbet
        </button>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto border-t border-zinc-200 px-4 py-4" aria-label="Sık sorulan kategoriler">
        <h2 className="mb-2 text-xs font-medium text-zinc-700">Sık Sorulan Kategoriler</h2>
        <ul className="grid grid-cols-2 gap-2 md:grid-cols-1">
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
                    'flex w-full items-start gap-2.5 rounded-md border px-3 py-2.5 text-left',
                    active
                      ? 'border-zinc-900 bg-white ring-1 ring-zinc-900'
                      : 'border-zinc-200 bg-white hover:border-zinc-400',
                  ].join(' ')}
                >
                  <Icon size={15} className={`mt-px shrink-0 ${active ? 'text-zinc-900' : 'text-zinc-500'}`} />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium text-zinc-900">{title}</span>
                    <span className="mt-0.5 hidden text-[11px] leading-snug text-zinc-500 md:block">{description}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      {/* Sistem durumu */}
      <div
        className="flex items-center gap-2 border-t border-zinc-200 px-4 py-3 text-xs text-zinc-600"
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
