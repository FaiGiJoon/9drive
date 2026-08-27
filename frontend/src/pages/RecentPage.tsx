import { useEffect, useState, type MouseEvent } from 'react'
import { Clock, Eye, FileText, HardDrive } from 'lucide-react'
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
    openedDate: formatDate(file.createdAt),
    size: formatBytes(file.sizeBytes),
    access: file.connectedAccount?.email ?? providerLabel(file.connectedAccount?.provider),
    kind: mimeToKind(file.mimeType),
    shared: 1,
    folderId: file.folderId,
    folderName: file.folder?.name
  }
}

export function RecentPage() {
  const [files, setFiles] = useState<FileItem[]>([])
  const [loading, setLoading] = useState(true)
  const [activeFile, setActiveFile] = useState<FileItem | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; file: FileItem | null }>({ x: 0, y: 0, file: null })

  async function loadRecent() {
    setLoading(true)
    try {
      const data = await apiFetch<{ files: BackendFile[] }>('/files?recent=true')
      setFiles(data.files.map(mapFile))
    } catch {
      setFiles([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadRecent().catch(() => undefined)
  }, [])

  function openContext(event: MouseEvent<HTMLElement>, file: FileItem) {
    event.preventDefault()
    event.stopPropagation()
    setActiveFile(file)
    setContextMenu({ x: event.clientX, y: event.clientY, file })
  }

  async function toggleStarFile() {
    if (!activeFile?.id) return
    const nextState = !activeFile.isStarred
    await apiFetch(`/files/${activeFile.id}`, { method: 'PATCH', body: JSON.stringify({ isStarred: nextState }) })
    setContextMenu({ x: 0, y: 0, file: null })
    await loadRecent()
  }

  async function toggleArchiveFile() {
    if (!activeFile?.id) return
    const nextState = !activeFile.isArchived
    await apiFetch(`/files/${activeFile.id}`, { method: 'PATCH', body: JSON.stringify({ isArchived: nextState }) })
    setContextMenu({ x: 0, y: 0, file: null })
    await loadRecent()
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

  return (
    <>
      <PageHeader title="Recent" description="Latest uploaded and modified files in your workspace." />
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        <MetricCard label="Recent Files" value={files.length.toString()} icon={Eye} />
        <MetricCard label="Total Storage Used" value={formatBytes(totalBytes.toString())} icon={HardDrive} />
        <MetricCard label="Active Workspace Items" value={files.length.toString()} icon={FileText} />
      </div>

      <Card className="mt-8 p-5">
        <h2 className="font-extrabold flex items-center gap-2 text-slate-800 mb-4">
          <Clock className="h-5 w-5 text-blue-600" />
          Recent Files Trail
        </h2>
        {loading ? (
          <p className="text-sm text-slate-500 text-center py-8">Loading recent files...</p>
        ) : files.length === 0 ? (
          <div className="text-center py-10">
            <Clock className="h-10 w-10 text-slate-300 mx-auto mb-3 inline-block" />
            <p className="font-bold text-slate-700">No recent files found</p>
            <p className="text-sm text-slate-500 mt-1">Files you upload will automatically appear here sorted by creation time.</p>
          </div>
        ) : (
          <FileTable files={files} mode="recent" onFileContextMenu={openContext} />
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
        onToggleStar={toggleStarFile}
        onToggleArchive={toggleArchiveFile}
      />
      <FileDetailsDrawer open={detailOpen} file={activeFile} onClose={() => setDetailOpen(false)} />
    </>
  )
}
