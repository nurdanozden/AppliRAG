import { useCallback, useEffect, useRef, useState } from 'react'
import { api, type KnowledgeBaseStatus } from './api'
import { useChat } from './useChat'
import type { CategoryId } from './questions'
import Sidebar from './components/Sidebar'
import ChatPanel, { type BackendStatus } from './components/ChatPanel'

const HEALTH_INTERVAL_MS = 15_000
// Bilgi bankası hazırlanırken durumu daha sık takip et.
const INDEXING_INTERVAL_MS = 3_000

export default function App() {
  const [status, setStatus] = useState<BackendStatus>('checking')
  const [kb, setKb] = useState<KnowledgeBaseStatus | null>(null)
  // Yeni sohbette sohbet paneli yeniden kurulur (yazılmış metin ve açık kaynaklar da sıfırlanır).
  const [chatKey, setChatKey] = useState(0)

  const [draft, setDraft] = useState('')
  const [category, setCategory] = useState<CategoryId | null>(null)
  const composerRef = useRef<HTMLTextAreaElement>(null)

  const markOffline = useCallback(() => setStatus('offline'), [])
  const chat = useChat(markOffline)

  const indexing = kb?.state === 'indexing'

  useEffect(() => {
    let cancelled = false

    async function check() {
      try {
        const res = await api.health()
        if (cancelled) return
        setStatus('online')
        setKb(res.knowledge_base)
      } catch {
        if (!cancelled) setStatus('offline')
      }
    }

    void check()
    const id = window.setInterval(check, indexing ? INDEXING_INTERVAL_MS : HEALTH_INTERVAL_MS)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [indexing])

  function newChat() {
    chat.reset()
    setDraft('')
    setCategory(null)
    setChatKey((k) => k + 1)
  }

  // Örnek soruyu mesaj kutusuna yaz, odaklan ve imleci sona al; gönderme kullanıcıya kalsın.
  function prefill(question: string) {
    setDraft(question)
    requestAnimationFrame(() => {
      const el = composerRef.current
      if (!el) return
      el.focus()
      el.setSelectionRange(el.value.length, el.value.length)
      el.scrollTop = el.scrollHeight
    })
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-white text-zinc-900 md:flex-row">
      <Sidebar
        status={status}
        kb={kb}
        category={category}
        onNewChat={newChat}
        onSelectCategory={setCategory}
      />
      <ChatPanel
        key={chatKey}
        status={status}
        kb={kb}
        messages={chat.messages}
        pending={chat.pending}
        onSend={chat.send}
        draft={draft}
        onDraftChange={setDraft}
        onPrefill={prefill}
        category={category}
        onSelectCategory={setCategory}
        composerRef={composerRef}
      />
    </div>
  )
}
