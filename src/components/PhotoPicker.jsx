import { useId, useRef, useState } from 'react'
import { CameraIcon, PlusIcon, TrashIcon } from './Icons.jsx'
import { uploadFile } from '../services/storage.service.js'
import { useLiveBackend } from '../lib/env.js'
import './PhotoPicker.css'

/**
 * @param {object} props
 * @param {string[]} [props.photos]
 * @param {(next: string[]) => void} [props.onChange]
 * @param {number} [props.max]
 * @param {string} [props.label]
 * @param {boolean} [props.multiple]
 * @param {string} [props.className]
 * @param {boolean} [props.reorderable]
 * @param {string} [props.coverLabel]
 * @param {import('../services/storage.service.js').MediaKind | null} [props.kind]
 * @param {string | null} [props.entityId]
 * @param {(err: Error) => void} [props.onError]
 * @param {boolean} [props.acceptPdf]
 */
function PhotoPicker({
  photos = [],
  onChange,
  max = 6,
  label = 'Add a photo',
  multiple = true,
  className = '',
  reorderable = false,
  coverLabel = 'Cover',
  kind = null,
  entityId = null,
  onError,
  acceptPdf = false,
}) {
  const inputId = useId()
  const inputRef = useRef(null)
  const dragFrom = useRef(null)
  const [busy, setBusy] = useState(false)

  function openPicker() {
    if (busy) return
    inputRef.current?.click()
  }

  async function onFiles(event) {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    if (!files.length) return

    const remaining = Math.max(0, max - photos.length)
    const nextFiles = files.slice(0, remaining)
    if (!nextFiles.length) return

    const shouldUpload = Boolean(kind) && useLiveBackend()

    if (!shouldUpload) {
      Promise.all(
        nextFiles.map(
          (file) =>
            new Promise((resolve) => {
              const reader = new FileReader()
              reader.onload = () => resolve(String(reader.result || ''))
              reader.onerror = () => resolve('')
              reader.readAsDataURL(file)
            }),
        ),
      ).then((urls) => {
        const clean = urls.filter(Boolean)
        if (!clean.length) return
        onChange?.([...photos, ...clean].slice(0, max))
      })
      return
    }

    setBusy(true)
    try {
      const uploaded = []
      for (const file of nextFiles) {
        const result = await uploadFile(kind, file, { entityId })
        const value = result.url || result.key
        if (value) uploaded.push(value)
      }
      if (uploaded.length) onChange?.([...photos, ...uploaded].slice(0, max))
    } catch (err) {
      onError?.(err instanceof Error ? err : new Error(String(err)))
    } finally {
      setBusy(false)
    }
  }

  function removeAt(index) {
    onChange?.(photos.filter((_, i) => i !== index))
  }

  function onDragStart(index) {
    if (!reorderable) return
    dragFrom.current = index
  }

  function onDrop(index) {
    if (!reorderable || dragFrom.current == null || dragFrom.current === index) return
    const next = [...photos]
    const [moved] = next.splice(dragFrom.current, 1)
    next.splice(index, 0, moved)
    dragFrom.current = null
    onChange?.(next)
  }

  const accept = acceptPdf ? 'image/*,application/pdf' : 'image/*'

  return (
    <div className={`photo-picker ${className}${busy ? ' is-busy' : ''}`.trim()}>
      <input
        id={inputId}
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="photo-picker-input"
        onChange={onFiles}
        disabled={busy}
      />

      <div className="photo-picker-grid">
        {photos.map((src, index) => (
          <div
            key={`${String(src).slice(0, 24)}-${index}`}
            className={`photo-picker-thumb${reorderable ? ' is-reorderable' : ''}${index === 0 ? ' is-cover' : ''}`}
            draggable={reorderable}
            onDragStart={() => onDragStart(index)}
            onDragOver={(e) => reorderable && e.preventDefault()}
            onDrop={() => onDrop(index)}
          >
            <img src={src} alt="" />
            {index === 0 && reorderable ? <em className="photo-picker-cover">{coverLabel}</em> : null}
            <button
              type="button"
              className="photo-picker-remove"
              aria-label="Remove photo"
              onClick={() => removeAt(index)}
              disabled={busy}
            >
              <TrashIcon />
            </button>
          </div>
        ))}

        {photos.length < max ? (
          <button type="button" className="photo-picker-add" onClick={openPicker} disabled={busy}>
            <span className="photo-picker-add-icon" aria-hidden="true">
              {photos.length ? <PlusIcon /> : <CameraIcon />}
            </span>
            <span>{busy ? 'Uploading…' : label}</span>
          </button>
        ) : null}
      </div>
    </div>
  )
}

export default PhotoPicker
