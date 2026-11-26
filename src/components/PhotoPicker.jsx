import { useId, useRef } from 'react'
import { CameraIcon, PlusIcon, TrashIcon } from './Icons.jsx'
import './PhotoPicker.css'

function PhotoPicker({
  photos = [],
  onChange,
  max = 6,
  label = 'Add a photo',
  multiple = true,
  className = '',
  reorderable = false,
  coverLabel = 'Cover',
}) {
  const inputId = useId()
  const inputRef = useRef(null)
  const dragFrom = useRef(null)

  function openPicker() {
    inputRef.current?.click()
  }

  function onFiles(event) {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    if (!files.length) return

    const remaining = Math.max(0, max - photos.length)
    const nextFiles = files.slice(0, remaining)
    if (!nextFiles.length) return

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

  return (
    <div className={`photo-picker ${className}`.trim()}>
      <input
        id={inputId}
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple={multiple}
        className="photo-picker-input"
        onChange={onFiles}
      />

      <div className="photo-picker-grid">
        {photos.map((src, index) => (
          <div
            key={`${src.slice(0, 24)}-${index}`}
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
            >
              <TrashIcon />
            </button>
          </div>
        ))}

        {photos.length < max ? (
          <button type="button" className="photo-picker-add" onClick={openPicker}>
            <span className="photo-picker-add-icon" aria-hidden="true">
              {photos.length ? <PlusIcon /> : <CameraIcon />}
            </span>
            <span>{label}</span>
          </button>
        ) : null}
      </div>
    </div>
  )
}

export default PhotoPicker
