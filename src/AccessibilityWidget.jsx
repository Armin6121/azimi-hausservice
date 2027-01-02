import { useEffect, useRef, useState } from 'react'

const KEY = 'azimi-a11y'
const DEFAULTS = { size: 100, calm: null, contrast: false } // calm: null = Geräteeinstellung
const SIZES = [[100, 'Normal'], [115, 'Groß'], [130, 'Sehr groß']]

function load() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) } } catch { return DEFAULTS }
}

export function useAccessibility() {
  const [saved, setSaved] = useState(load)
  const [systemCalm, setSystemCalm] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const calm = saved.calm ?? systemCalm

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const change = (e) => setSystemCalm(e.matches)
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])

  useEffect(() => {
    const html = document.documentElement
    html.style.fontSize = `${saved.size}%`
    html.toggleAttribute('data-font', saved.size > 100)
    html.classList.toggle('high-contrast', saved.contrast)
    html.classList.toggle('reduce-motion', calm)
    try { localStorage.setItem(KEY, JSON.stringify(saved)) } catch { /* Speicher gesperrt */ }
  }, [saved, calm])

  return {
    size: saved.size, contrast: saved.contrast, calm,
    update: (patch) => setSaved((s) => ({ ...s, ...patch })),
    reset: () => setSaved(DEFAULTS),
  }
}

// Nur Texte, die gerade auf dem Bildschirm zu sehen sind (das Widget liegt außerhalb von <main>)
function visibleTexts() {
  const top = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0 // Bereich unter der Kopfzeile
  const picked = []
  document.querySelectorAll('main :is(h1, h2, h3, p, li, address, summary, a, button)').forEach((el) => {
    if (picked.some((parent) => parent.contains(el))) return // nichts doppelt lesen
    const rect = el.getBoundingClientRect()
    if (!rect.height || rect.bottom <= top || rect.top >= window.innerHeight) return
    const closed = el.closest('details:not([open])')
    if (closed && !el.closest('summary')) return
    const card = el.closest('[data-reveal]')
    if (card && Number(getComputedStyle(card).opacity) < 0.1) return // noch nicht eingeblendet
    picked.push(el)
  })
  return picked
}

// Telefonnummern Ziffer für Ziffer sprechen
const spoken = (el) => el.innerText.trim().replace(/\b0\d{9,}\b/g, (number) => number.split('').join(' '))

function useReader() {
  const supported = 'speechSynthesis' in window
  const [speaking, setSpeaking] = useState(false) // true = Vorlesemodus ist an
  const done = useRef(new Set()) // bereits vorgelesene Elemente
  const queue = useRef(null)     // laufende Ausgabe: { items, pending }
  const timer = useRef(null)

  const speak = (elements) => {
    const voice = window.speechSynthesis.getVoices().find((v) => v.lang.startsWith('de'))
    const run = { pending: new Set(elements), items: [] }
    queue.current = run
    // Ein Element pro Ausgabe: lange Texte brechen in manchen Browsern ab
    run.items = elements.map((el) => {
      const u = new SpeechSynthesisUtterance(spoken(el))
      u.lang = 'de-DE'
      u.rate = 0.95
      if (voice) u.voice = voice
      u.onend = u.onerror = () => {
        if (queue.current !== run) return // abgebrochen: Rest gilt als ungelesen
        done.current.add(el)
        run.pending.delete(el)
        if (run.pending.size) return
        queue.current = null
        check() // inzwischen Neues im Bild?
      }
      return u
    })
    run.items.forEach((u) => window.speechSynthesis.speak(u))
  }

  const fresh = (visible) => visible.filter((el) => !done.current.has(el) && spoken(el))

  const check = () => {
    const visible = visibleTexts()
    const next = fresh(visible)
    const run = queue.current
    if (run) {
      // Erst abbrechen, wenn weniger als die Hälfte des Rests noch zu sehen ist
      const rest = [...run.pending]
      const stillThere = rest.filter((el) => visible.includes(el)).length
      if (!next.length || stillThere >= rest.length / 2) return
      queue.current = null
      window.speechSynthesis.cancel()
      // Kurze Pause, manche Browser verschlucken sonst die neue Ausgabe
      clearTimeout(timer.current)
      timer.current = setTimeout(check, 120)
    } else if (next.length) speak(next)
  }

  const stop = () => {
    clearTimeout(timer.current)
    queue.current = null
    if (supported) window.speechSynthesis.cancel()
    setSpeaking(false)
  }

  const start = () => {
    stop()
    done.current = new Set()
    const first = fresh(visibleTexts())
    if (first.length) speak(first) // direkt im Klick, sonst blockiert iOS die Stimme
    setSpeaking(true)
  }

  useEffect(() => {
    if (!speaking) return
    const onScroll = () => {
      clearTimeout(timer.current)
      timer.current = setTimeout(check, 450)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [speaking])

  useEffect(() => {
    window.addEventListener('pagehide', stop)
    return () => { window.removeEventListener('pagehide', stop); stop() }
  }, [])

  return { supported, speaking, start, stop }
}

const Icon = () => (
  <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="4" r="2" fill="currentColor" stroke="none" />
    <path d="M4 8l5.5 1.5h5L20 8M9.5 9.5V14L7 21M14.5 9.5V14L17 21M9.5 14h5" />
  </svg>
)

const row = 'flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border-2 border-black px-3 py-2 text-left font-semibold'

function Switch({ label, on, onChange }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className={row}>
      <span>{label}</span>
      <span aria-hidden="true" className={`flex h-7 w-12 shrink-0 rounded-full border-2 border-black p-0.5 ${on ? 'justify-end bg-black' : 'justify-start bg-white'}`}>
        <span className={`h-5 w-5 rounded-full ${on ? 'bg-white' : 'bg-black'}`} />
      </span>
    </button>
  )
}

export default function AccessibilityWidget({ a11y }) {
  const [open, setOpen] = useState(false)
  const button = useRef(null)
  const reader = useReader()

  const root = useRef(null)
  const close = () => { setOpen(false); button.current.focus() }

  useEffect(() => {
    if (!open) return
    let from = null
    const key = (e) => { if (e.key === 'Escape') close() }
    const down = (e) => { from = root.current.contains(e.target) ? null : { x: e.clientX, y: e.clientY } }
    // Nur Klick/Antippen schließt, Wischen zum Scrollen nicht
    const up = (e) => {
      if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 10) setOpen(false)
      from = null
    }
    window.addEventListener('keydown', key)
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('pointerup', up, true)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('pointerup', up, true)
    }
  }, [open])

  return (
    <div ref={root} className="fixed bottom-5 right-5 z-[9999]">
      {open && (
        <div id="a11y-menu" role="dialog" aria-label="Barrierefreiheit" data-lenis-prevent
          className="absolute bottom-full right-0 mb-3 max-h-[calc(100dvh-7rem)] w-80 max-w-[calc(100vw-40px)] space-y-3 overflow-y-auto rounded-2xl border-2 border-black bg-white p-4 text-base text-black shadow-2xl">
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 text-lg font-bold [overflow-wrap:anywhere]">Barrierefreiheit</p>
            <button type="button" onClick={close} aria-label="Barrierefreiheit schließen"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border-2 border-transparent hover:border-black focus-visible:border-black">
              <svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          <div role="group" aria-label="Schriftgröße">
            <p className="mb-1 text-sm font-semibold">Schriftgröße</p>
            <div className="flex flex-wrap gap-2">
              {SIZES.map(([value, label]) => (
                <button key={value} type="button" aria-pressed={a11y.size === value} onClick={() => a11y.update({ size: value })}
                  className={`min-h-12 flex-1 rounded-xl border-2 border-black px-2 text-sm font-semibold ${a11y.size === value ? 'bg-black text-white' : 'bg-white'}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <Switch label="Bewegungen reduzieren" on={a11y.calm} onChange={(calm) => a11y.update({ calm })} />
          <Switch label="Stärkerer Kontrast" on={a11y.contrast} onChange={(contrast) => a11y.update({ contrast })} />
          <button type="button" disabled={!reader.supported} onClick={reader.speaking ? reader.stop : reader.start}
            className={`${row} justify-center! ${reader.speaking ? 'bg-black text-white' : 'bg-white'} disabled:opacity-50`}>
            {!reader.supported ? 'Vorlesen nicht verfügbar' : reader.speaking ? '■ Vorlesen stoppen' : '▶ Vorlesen starten'}
          </button>
          <button type="button" onClick={() => { reader.stop(); a11y.reset() }} className="mx-auto block min-h-11 text-sm underline">Zurücksetzen</button>
        </div>
      )}
      <button ref={button} type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="a11y-menu"
        aria-label={open ? 'Barrierefreiheit schließen' : 'Barrierefreiheit öffnen'}
        className="grid h-14 w-14 place-items-center rounded-full border-2 border-white bg-black text-white shadow-xl">
        <Icon />
      </button>
    </div>
  )
}
