import { useCallback, useRef, useState } from 'react'
import { api, ApiError, type Source } from './api'

export type Message =
  | { id: number; role: 'user'; content: string }
  | { id: number; role: 'assistant'; content: string; sources: Source[] }
  | { id: number; role: 'error'; content: string }

let nextId = 1

/** Sohbet geçmişi + gönderme. Hem sohbet paneli hem sol panel (Yeni Sohbet, kategoriler) kullanır. */
export function useChat(onNetworkError: () => void) {
  const [messages, setMessages] = useState<Message[]>([])
  const [pending, setPending] = useState(false)
  // "Yeni Sohbet" sonrası, önceki sohbetin geç gelen cevabı yeni sohbete eklenmesin.
  const session = useRef(0)
  const busy = useRef(false)

  const send = useCallback(
    async (text: string) => {
      const question = text.trim()
      if (!question || busy.current) return false
      busy.current = true
      const current = session.current
      setMessages((m) => [...m, { id: nextId++, role: 'user', content: question }])
      setPending(true)
      try {
        const res = await api.chat(question)
        if (current !== session.current) return true
        setMessages((m) => [
          ...m,
          { id: nextId++, role: 'assistant', content: res.answer, sources: res.sources ?? [] },
        ])
      } catch (e) {
        if (e instanceof ApiError && e.status === 0) onNetworkError()
        if (current !== session.current) return true
        const message = e instanceof ApiError ? e.message : 'Beklenmeyen bir hata oluştu.'
        setMessages((m) => [...m, { id: nextId++, role: 'error', content: message }])
      } finally {
        if (current === session.current) {
          busy.current = false
          setPending(false)
        }
      }
      return true
    },
    [onNetworkError],
  )

  const reset = useCallback(() => {
    session.current++
    busy.current = false
    setPending(false)
    setMessages([])
  }, [])

  return { messages, pending, send, reset }
}
