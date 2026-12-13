import { ArrowUpRight, BookOpen, Refrigerator, UtensilsCrossed, WashingMachine, type LucideIcon } from 'lucide-react'
import { CATEGORIES } from '../questions'

type Props = {
  questions: readonly string[]
  onPick: (question: string) => void
}

type Device = { label: string; icon: LucideIcon }

const CATALOG: Device = { label: 'Ürün Kataloğu', icon: BookOpen }
const DISHWASHER: Device = { label: 'Bulaşık Makinesi', icon: UtensilsCrossed }
const WASHER: Device = { label: 'Çamaşır Makinesi', icon: WashingMachine }
const FRIDGE: Device = { label: 'Buzdolabı', icon: Refrigerator }

const CATALOG_QUESTIONS = new Set(CATEGORIES.find((c) => c.id === 'compare')?.questions ?? [])

/** Sorunun hangi cihazla ilgili olduğunu metninden çıkarır (soru havuzu değişmeden). */
function deviceOf(question: string): Device | null {
  if (CATALOG_QUESTIONS.has(question)) return CATALOG
  const q = question.toLocaleLowerCase('tr')
  if (q.includes('bulaşık')) return DISHWASHER
  if (q.includes('buzdolab')) return FRIDGE
  if (q.includes('çamaşır') || q.includes('temiz kazan')) return WASHER
  return null
}

/** 2 sütunlu örnek soru grid'i. Tıklanan soru mesaj kutusuna yazılır (gönderilmez). */
export default function QuestionGrid({ questions, onPick }: Props) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {questions.map((q, i) => {
        const device = deviceOf(q)
        const Icon = device?.icon
        return (
          <li key={q} className="animate-fade-up" style={{ animationDelay: `${150 + i * 45}ms` }}>
            <button
              type="button"
              onClick={() => onPick(q)}
              title="Soruyu mesaj kutusuna ekle"
              className="group flex h-full w-full flex-col gap-2 rounded-xl border border-white bg-white/80 px-4 py-3.5 text-left shadow-[0_4px_16px_-8px_rgb(20_40_160/0.15)] ring-1 ring-zinc-900/[0.05] backdrop-blur-sm transition-all duration-200 hover:-translate-y-1 hover:bg-white hover:shadow-[0_14px_30px_-12px_rgb(20_40_160/0.3)] hover:ring-brand/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <span className="flex items-center justify-between gap-2">
                {device && Icon ? (
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand">
                    <Icon size={12} strokeWidth={2} />
                    {device.label}
                  </span>
                ) : (
                  <span />
                )}
                <ArrowUpRight
                  size={16}
                  className="shrink-0 text-zinc-300 transition-all duration-200 group-hover:-translate-y-px group-hover:translate-x-px group-hover:text-brand"
                />
              </span>
              <span className="text-[13.5px] leading-relaxed text-zinc-700 group-hover:text-zinc-900">{q}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
