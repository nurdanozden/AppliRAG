import { useEffect, useRef, useState, type DragEvent } from 'react'
import { Check, Eye, EyeOff, FileText, Loader2, Plus, Trash2 } from 'lucide-react'
import { api, ApiError, getStoredApiKey, setStoredApiKey, type DocumentInfo } from '../api'

type Notice = { kind: 'error' | 'success'; text: string } | null

type Props = {
  documents: DocumentInfo[]
  documentsLoading: boolean
  onDocumentsChanged: () => void
}

function errorText(e: unknown): string {
  return e instanceof ApiError ? e.message : 'Beklenmeyen bir hata oluştu.'
}

export default function Sidebar({ documents, documentsLoading, onDocumentsChanged }: Props) {
  // ---- API anahtarı ----
  const [apiKey, setApiKey] = useState(getStoredApiKey)
  const [showKey, setShowKey] = useState(false)
  const [justSaved, setJustSaved] = useState(false)
  const savedTimer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(savedTimer.current), [])

  function handleKeyChange(value: string) {
    setApiKey(value)
    setStoredApiKey(value)
    setJustSaved(true)
    window.clearTimeout(savedTimer.current)
    savedTimer.current = window.setTimeout(() => setJustSaved(false), 1500)
  }

  const hasKey = apiKey.trim().length > 0

  // ---- Yükleme ----
  const fileInput = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)
  const [uploading, setUploading] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice>(null)

  async function uploadFiles(files: File[]) {
    if (uploading || files.length === 0) return
    setNotice(null)

    const pdfs = files.filter((f) => f.name.toLowerCase().endsWith('.pdf'))
    if (pdfs.length === 0) {
      setNotice({ kind: 'error', text: 'Yalnızca .pdf uzantılı dosyalar yüklenebilir.' })
      return
    }

    const done: string[] = []
    try {
      for (const file of pdfs) {
        setUploading(file.name)
        const res = await api.upload(file)
        done.push(`${res.filename} ${res.replaced ? 'güncellendi' : 'yüklendi'} (${res.total_pages} sayfa)`)
      }
      const skipped = files.length - pdfs.length
      setNotice({
        kind: 'success',
        text: done.join(', ') + (skipped ? ` · ${skipped} PDF olmayan dosya atlandı` : ''),
      })
    } catch (e) {
      setNotice({ kind: 'error', text: errorText(e) })
    } finally {
      setUploading(null)
      if (done.length) onDocumentsChanged()
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setDragOver(false)
    void uploadFiles(Array.from(e.dataTransfer.files))
  }

  // ---- Silme ----
  const [deleting, setDeleting] = useState<string | null>(null)

  async function handleDelete(filename: string) {
    if (!window.confirm(`"${filename}" silinsin mi?`)) return
    setDeleting(filename)
    setNotice(null)
    try {
      await api.deleteDocument(filename)
      onDocumentsChanged()
    } catch (e) {
      setNotice({ kind: 'error', text: errorText(e) })
    } finally {
      setDeleting(null)
    }
  }

  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-zinc-200 bg-zinc-50 md:h-full md:w-[280px] md:border-b-0 md:border-r">
      {/* Başlık */}
      <div className="border-b border-zinc-200 px-4 py-4">
        <h1 className="text-[15px] font-semibold tracking-tight text-zinc-900">AppliRAG</h1>
        <p className="mt-0.5 text-xs text-zinc-500">Kullanım kılavuzlarınıza soru sorun.</p>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-4">
        {/* API anahtarı */}
        <section>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="api-key" className="text-xs font-medium text-zinc-700">
              Gemini API Key
            </label>
            {justSaved ? (
              <span className="flex items-center gap-1 text-[11px] text-emerald-600">
                <Check size={12} /> Kaydedildi
              </span>
            ) : (
              <span className="text-[11px] text-zinc-400">{hasKey ? 'Tarayıcıda kayıtlı' : '.env kullanılır'}</span>
            )}
          </div>
          <div className="flex items-center rounded-md border border-zinc-300 bg-white focus-within:border-zinc-500">
            <input
              id="api-key"
              type={showKey ? 'text' : 'password'}
              value={apiKey}
              onChange={(e) => handleKeyChange(e.target.value)}
              placeholder="AIza..."
              autoComplete="off"
              spellCheck={false}
              className="min-w-0 flex-1 bg-transparent px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none placeholder:text-zinc-400"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              className="px-2 text-zinc-400 hover:text-zinc-700"
              aria-label={showKey ? 'Anahtarı gizle' : 'Anahtarı göster'}
              title={showKey ? 'Gizle' : 'Göster'}
            >
              {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </section>

        {/* Yükleme alanı */}
        <section>
          <div
            role="button"
            tabIndex={uploading ? -1 : 0}
            aria-disabled={!!uploading}
            onClick={() => !uploading && fileInput.current?.click()}
            onKeyDown={(e) => {
              if (!uploading && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault()
                fileInput.current?.click()
              }
            }}
            onDragOver={(e) => {
              e.preventDefault()
              if (!uploading) setDragOver(true)
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            className={[
              'flex flex-col items-center justify-center gap-1 rounded-md border border-dashed px-3 py-5 text-center transition-colors',
              uploading
                ? 'cursor-not-allowed border-zinc-300 bg-zinc-100'
                : dragOver
                  ? 'cursor-copy border-zinc-500 bg-white'
                  : 'cursor-pointer border-zinc-300 bg-white hover:border-zinc-400',
            ].join(' ')}
          >
            {uploading ? (
              <>
                <Loader2 size={16} className="animate-spin text-zinc-500" />
                <span className="text-xs font-medium text-zinc-700">İşleniyor...</span>
                <span className="w-full truncate text-[11px] text-zinc-400">{uploading}</span>
              </>
            ) : (
              <>
                <span className="flex items-center gap-1 text-xs font-medium text-zinc-800">
                  <Plus size={14} /> PDF Yükle
                </span>
                <span className="text-[11px] text-zinc-400">Sürükleyip bırakın veya tıklayın</span>
              </>
            )}
          </div>
          <input
            ref={fileInput}
            type="file"
            accept=".pdf,application/pdf"
            multiple
            hidden
            onChange={(e) => {
              void uploadFiles(Array.from(e.target.files ?? []))
              e.target.value = ''
            }}
          />
          {notice && (
            <p
              className={`mt-2 text-[11px] leading-snug [overflow-wrap:anywhere] ${
                notice.kind === 'error' ? 'text-red-600' : 'text-emerald-700'
              }`}
            >
              {notice.text}
            </p>
          )}
        </section>

        {/* Doküman listesi */}
        <section className="min-h-0">
          <div className="mb-1.5 flex items-center justify-between">
            <h2 className="text-xs font-medium text-zinc-700">Dokümanlar</h2>
            <span className="text-[11px] tabular-nums text-zinc-400">{documents.length}</span>
          </div>
          {documentsLoading && documents.length === 0 ? (
            <p className="text-[11px] text-zinc-400">Yükleniyor...</p>
          ) : documents.length === 0 ? (
            <p className="text-[11px] text-zinc-400">Henüz doküman yüklenmedi.</p>
          ) : (
            <ul className="-mx-1.5 space-y-0.5">
              {documents.map((doc) => (
                <li
                  key={doc.filename}
                  className="group flex items-center gap-2 rounded-md px-1.5 py-1.5 hover:bg-zinc-200/60"
                >
                  <FileText size={14} className="shrink-0 text-zinc-400" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs text-zinc-800" title={doc.filename}>
                      {doc.filename}
                    </p>
                    <p className="text-[11px] text-zinc-400">{doc.page_count} sayfa</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(doc.filename)}
                    disabled={deleting !== null}
                    className="shrink-0 rounded p-1 text-zinc-400 opacity-100 hover:bg-zinc-300/60 hover:text-red-600 disabled:cursor-not-allowed md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100"
                    aria-label={`${doc.filename} dosyasını sil`}
                    title="Sil"
                  >
                    {deleting === doc.filename ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Trash2 size={13} />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </aside>
  )
}
