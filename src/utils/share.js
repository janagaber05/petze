export async function shareContent({ title, text, url } = {}) {
  const shareUrl = url || (typeof window !== 'undefined' ? window.location.href : '')
  const payload = {
    title: title || 'Petze',
    text: text || '',
    url: shareUrl,
  }

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share(payload)
      return { ok: true, method: 'share' }
    }
  } catch (error) {
    if (error?.name === 'AbortError') return { ok: false, method: 'share', aborted: true }
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(shareUrl || payload.text || payload.title)
      return { ok: true, method: 'clipboard' }
    }
  } catch {
    // fall through
  }

  try {
    const input = document.createElement('textarea')
    input.value = shareUrl || payload.text || payload.title
    input.setAttribute('readonly', '')
    input.style.position = 'fixed'
    input.style.opacity = '0'
    document.body.appendChild(input)
    input.select()
    document.execCommand('copy')
    input.remove()
    return { ok: true, method: 'clipboard' }
  } catch {
    return { ok: false, method: 'none' }
  }
}
