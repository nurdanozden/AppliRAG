import { ArrowUpRight } from 'lucide-react'

type Props = {
  questions: readonly string[]
  onPick: (question: string) => void
}

/** 2 sütunlu örnek soru grid'i. Tıklanan soru mesaj kutusuna yazılır (gönderilmez). */
export default function QuestionGrid({ questions, onPick }: Props) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {questions.map((q) => (
        <li key={q}>
          <button
            type="button"
            onClick={() => onPick(q)}
            title="Soruyu mesaj kutusuna ekle"
            className="group flex h-full w-full items-start justify-between gap-2 rounded-md border border-zinc-200 bg-white px-3 py-2.5 text-left text-[13px] leading-snug text-zinc-700 hover:border-zinc-900 hover:text-zinc-900"
          >
            <span>{q}</span>
            <ArrowUpRight size={14} className="mt-px shrink-0 text-zinc-300 group-hover:text-zinc-900" />
          </button>
        </li>
      ))}
    </ul>
  )
}
