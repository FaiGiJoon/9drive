import { useEffect, useState, type MouseEvent } from 'react'
import { Archive, RotateCcw, Trash2, HardDrive } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FileTable } from '@/components/drive/FileTable'
import { MetricCard } from '@/components/drive/MetricCard'
import { PageHeader } from '@/components/drive/PageHeader'
import { FileContextMenu } from '@/components/drive/FileContextMenu'
import { FileDetailsDrawer } from '@/components/drive/FileDetailsDrawer'
import { apiFetch, formatBytes, formatDate, API_URL } from '@/lib/api'
import { getAccessToken } from '@/lib/auth'
import type { FileItem } from '@/data/drive-data'

type BackendFile = {
  id: string
  name: string
  mimeType: string
  sizeBytes: string
  createdAt: string
  isStarred?: boolean
  isArchived?: boolean
  folderId?: string | null
  connectedAccount?: { email: string; provider: string }
  folder?: { id: string; name: string } | null
}

function mimeToKind(mimeType: string): FileItem['kind'] {
  if (mimeType.startsWith('image/')) return 'image'
  if (mimeType.startsWith('video/')) return 'video'
  if (mimeType.includes('pdf')) return 'pdf'
  return 'doc'
}

function providerLabel(provider: string | undefined) {
  if (provider === 's3') return 'S3 Storage'
  return 'Google Drive'
}

function mapFile(file: BackendFile): FileItem {
  return {
    id: file.id,
    name: file.name,
    mimeType: file.mimeType,
    sizeBytes: file.sizeBytes,
    createdAt: file.createdAt,
    isStarred: Boolean(file.isStarred),
    isArchived: Boolean(file.isArchived),
    accountEmail: file.connectedAccount?.email,
    accountProvider: providerLabel(file.connectedAccount?.provider),
    date: formatDate(file.createdAt),
    archivedDate: formatDate(file.createdAt),
    location: file.folder?.name ? `Folder: ${file.folder.name}` : 'All Files',
    size: formatBytes(file.sizeBytes),
    access: file.connectedAccount?.email ?? providerLabel(file.connectedAccount?.provider),
    kind: mimeToKind(file.mimeType),
    shared: 1,
    folderId: file.folderId,
    folderName: file.folder?.name
  }
}

export function ArchivedPage() {
  const [files, setFiles] = useState<FileItem[]>([])
  const [selectedFileIds, setSelectedFileIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [activeFile, setActiveFile] = useState<FileItem | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; file: FileItem | null }>({ x: 0, y: 0, file: null })

  async function loadArchived() {
    setLoading(true)
    try {
      const data = await apiFetch<{ files: BackendFile[] }>('/files?archived=true')
      setFiles(data.files.map(mapFile))
    } catch {
      setFiles([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadArchived().catch(() => undefined)
  }, [])

  function openContext(event: MouseEvent<HTMLElement>, file: FileItem) {
    event.preventDefault()
    event.stopPropagation()
    setActiveFile(file)
    setContextMenu({ x: event.clientX, y: event.clientY, file })
  }

  function toggleFileSelection(file: FileItem) {
    if (!file.id) return
    setSelectedFileIds((current) => {
      const next = new Set(current)
      if (next.has(file.id!)) next.delete(file.id!)
      else next.add(file.id!)
      return next
    })
  }

  function toggleAllVisibleFiles() {
    const visibleIds = files.map((file) => file.id).filter(Boolean) as string[]
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedFileIds.has(id))
    setSelectedFileIds(allSelected ? new Set() : new Set(visibleIds))
  }

  async function unarchiveSelected() {
    const ids = Array.from(selectedFileIds)
    if (ids.length === 0) return
    await apiFetch('/files/batch', { method: 'PATCH', body: JSON.stringify({ fileIds: ids, isArchived: false }) })
    setSelectedFileIds(new Set())
    await loadArchived()
  }

  async function deleteSelected() {
    const ids = Array.from(selectedFileIds)
    if (ids.length === 0) return
    if (!confirm(`Move ${ids.length} archived file(s) to Recycle Bin?`)) return
    await apiFetch('/files/batch', { method: 'DELETE', body: JSON.stringify({ fileIds: ids }) })
    setSelectedFileIds(new Set())
    await loadArchived()
  }

  async function toggleArchiveFile() {
    if (!activeFile?.id) return
    const nextState = !activeFile.isArchived
    await apiFetch(`/files/${activeFile.id}`, { method: 'PATCH', body: JSON.stringify({ isArchived: nextState }) })
    setContextMenu({ x: 0, y: 0, file: null })
    await loadArchived()
  }

  async function downloadFile() {
    if (!activeFile?.id) return
    const response = await fetch(`${API_URL}/files/${activeFile.id}/download`, { headers: { Authorization: `Bearer ${getAccessToken()}` } })
    if (!response.ok) return
    const blob = await response.blob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = activeFile.name
    link.click()
    URL.revokeObjectURL(url)
    setContextMenu({ x: 0, y: 0, file: null })
  }

  const totalBytes = files.reduce((acc, f) => acc + (f.sizeBytes ? BigInt(f.sizeBytes) : 0n), 0n)
  const allVisibleSelected = files.length > 0 && files.every((f) => f.id && selectedFileIds.has(f.id))

  return (
    <>
      <PageHeader
        title="Archived"
        description="Older files kept out of active workspace."
        actions={
          selectedFileIds.size > 0 ? (
            <>
              <Button variant="outline" onClick={unarchiveSelected}>
                <RotateCcw className="h-4 w-4" /> Unarchive Selected ({selectedFileIds.size})
              </Button>
              <Button variant="danger" onClick={deleteSelected}>
                <Trash2 className="h-4 w-4" /> Delete ({selectedFileIds.size})
              </Button>
            </>
          ) : null
        }
      />

      <Card className="mt-8 border-orange-200 bg-orange-50 p-4 text-sm text-orange-700">
        Archived files stay safely stored and available, but are kept hidden from your main All Files view.
      </Card>

      <div className="mt-8 grid gap-4 md:grid-cols-3">
        <MetricCard label="Archived Items" value={files.length.toString()} icon={Archive} />
        <MetricCard label="Archived Storage" value={formatBytes(totalBytes.toString())} icon={HardDrive} />
        <MetricCard label="Recoverable Items" value={files.length.toString()} icon={RotateCcw} />
      </div>

      <Card className="mt-8 p-5">
        {loading ? (
          <p className="text-sm text-slate-500 text-center py-8">Loading archived files...</p>
        ) : files.length === 0 ? (
          <div className="text-center py-10">
            <Archive className="h-10 w-10 text-slate-300 mx-auto mb-3 inline-block" />
            <p className="font-bold text-slate-700">No archived files</p>
            <p className="text-sm text-slate-500 mt-1">Right-click any file in All Files and select "Archive File" to move it here.</p>
          </div>
        ) : (
          <FileTable
            files={files}
            mode="archived"
            selectedFileIds={selectedFileIds}
            allSelected={allVisibleSelected}
            onToggleFile={toggleFileSelection}
            onToggleAll={toggleAllVisibleFiles}
            onFileContextMenu={openContext}
          />
        )}
      </Card>

      <FileContextMenu
        x={contextMenu.x}
        y={contextMenu.y}
        file={contextMenu.file}
        onClose={() => setContextMenu({ x: 0, y: 0, file: null })}
        onView={() => setContextMenu({ x: 0, y: 0, file: null })}
        onDownload={downloadFile}
        onRename={() => setContextMenu({ x: 0, y: 0, file: null })}
        onMove={() => setContextMenu({ x: 0, y: 0, file: null })}
        onDetails={() => { setDetailOpen(true); setContextMenu({ x: 0, y: 0, file: null }) }}
        onShare={() => setContextMenu({ x: 0, y: 0, file: null })}
        onCopyLink={() => setContextMenu({ x: 0, y: 0, file: null })}
        onInvite={() => setContextMenu({ x: 0, y: 0, file: null })}
        onDelete={() => setContextMenu({ x: 0, y: 0, file: null })}
        onToggleArchive={toggleArchiveFile}
      />
      <FileDetailsDrawer open={detailOpen} file={activeFile} onClose={() => setDetailOpen(false)} />
    </>
  )
}
