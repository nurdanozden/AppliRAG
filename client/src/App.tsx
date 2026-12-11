import { useCallback, useEffect, useState } from 'react'
import { api, type DocumentInfo } from './api'
import Sidebar from './components/Sidebar'
import ChatPanel, { type BackendStatus } from './components/ChatPanel'

const HEALTH_INTERVAL_MS = 15_000

export default function App() {
  const [status, setStatus] = useState<BackendStatus>('checking')
  const [documents, setDocuments] = useState<DocumentInfo[]>([])
  const [documentsLoading, setDocumentsLoading] = useState(true)

  const refreshDocuments = useCallback(async () => {
    setDocumentsLoading(true)
    try {
      setDocuments(await api.listDocuments())
      setStatus('online')
    } catch {
      setStatus('offline')
    } finally {
      setDocumentsLoading(false)
    }
  }, [])

  // Periyodik sağlık kontrolü; backend tekrar ayağa kalkınca doküman listesi yenilenir.
  useEffect(() => {
    let cancelled = false
    let wasOnline = false

    async function check() {
      try {
        await api.health()
        if (cancelled) return
        setStatus('online')
        if (!wasOnline) void refreshDocuments()
        wasOnline = true
      } catch {
        if (cancelled) return
        setStatus('offline')
        setDocumentsLoading(false)
        wasOnline = false
      }
    }

    void check()
    const id = window.setInterval(check, HEALTH_INTERVAL_MS)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [refreshDocuments])

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-white text-zinc-900 md:flex-row">
      <Sidebar
        documents={documents}
        documentsLoading={documentsLoading}
        onDocumentsChanged={refreshDocuments}
      />
      <ChatPanel
        status={status}
        documentCount={documents.length}
        onNetworkError={() => setStatus('offline')}
      />
    </div>
  )
}
