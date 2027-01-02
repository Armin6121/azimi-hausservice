import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import Scene, { goal } from './Scene'
import AccessibilityWidget, { useAccessibility } from './AccessibilityWidget'
import { SERVICES, PHONE, TEL, MAIL } from './data'

gsap.registerPlugin(ScrollTrigger)
ScrollTrigger.config({ ignoreMobileResize: true })

// Bilder liegen in public/images/
const SLIDERS = {
  Reinigungsdienste: 'cleaning',
  Entrümpelung: 'garage',
  Gartenpflege: 'garden',
  Schönheitsreparaturen: 'renovation',
  'Zusätzliche Leistungen': 'repair',
}
const PHOTOS = { Hausmeisterdienst: 'hausmeister', Winterdienst: 'winterdienst' }

// Gleiches Format für Fotos und Slider
const frame = 'relative aspect-video w-full overflow-hidden rounded-2xl bg-neutral-200 md:aspect-[4/3]'

function Photo({ file, alt }) {
  const [missing, setMissing] = useState(false)
  if (missing) return <div className="absolute inset-0 grid place-items-center bg-neutral-200 text-sm text-[#555]">Foto folgt</div>
  return <img src={`/images/${file}.jpg`} alt={alt} loading="lazy" draggable="false" onError={() => setMissing(true)}
    className="pointer-events-none absolute inset-0 h-full w-full object-cover" />
}

const pill = 'pointer-events-none absolute top-3 rounded-full bg-black/70 px-3 py-1 text-sm font-semibold text-white'

function Compare({ name, title }) {
  const [pos, setPos] = useState(50)
  const start = useRef(null)
  const clamp = (v) => Math.min(100, Math.max(0, v))
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    setPos(clamp(((e.clientX - r.left) / r.width) * 100))
  }
  const down = (e) => {
    if (e.button !== 0) return
    start.current = { x: e.clientX, y: e.clientY, drag: e.pointerType === 'mouse' }
    e.currentTarget.setPointerCapture(e.pointerId)
    if (start.current.drag) move(e)
  }
  // Finger: erst bei waagerechter Bewegung ziehen, damit Scrollen nichts verstellt
  const drag = (e) => {
    const p = start.current
    if (!p) return
    const dx = Math.abs(e.clientX - p.x)
    if (!p.drag && dx > 4 && dx > Math.abs(e.clientY - p.y)) p.drag = true
    if (p.drag) move(e)
  }
  const up = (e) => {
    if (start.current && !start.current.drag) move(e) // kurzes Antippen
    start.current = null
  }
  const key = (e) => {
    const next = { ArrowLeft: pos - 5, ArrowRight: pos + 5, Home: 0, End: 100 }[e.key]
    if (next === undefined) return
    e.preventDefault()
    setPos(clamp(next))
  }

  return (
    <figure>
      <div role="slider" tabIndex={0} aria-label={`${title}: Vorher und Nachher vergleichen`}
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pos)} aria-valuetext={`${Math.round(pos)} Prozent Vorher sichtbar`}
        className={`${frame} cursor-ew-resize touch-pan-y select-none [-webkit-touch-callout:none]`}
        onPointerDown={down} onPointerMove={drag} onPointerUp={up}
        onPointerCancel={() => { start.current = null }} onKeyDown={key}>
        <Photo file={`${name}_after`} alt={`${title}: nachher`} />
        <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
          <Photo file={`${name}_before`} alt={`${title}: vorher`} />
        </div>
        <div className="pointer-events-none absolute inset-y-0 w-1 -translate-x-1/2 bg-white shadow" style={{ left: `${pos}%` }}>
          <span className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center gap-2 rounded-full bg-white text-3xl leading-none text-[#111] shadow-[0_4px_16px_rgba(0,0,0,0.45)]" aria-hidden="true">
            <span>‹</span><span>›</span>
          </span>
        </div>
        <span className={`${pill} left-3`}>Vorher</span>
        <span className={`${pill} right-3`}>Nachher</span>
      </div>
      <figcaption className="mt-2 flex items-center justify-center gap-2 text-center text-sm font-medium text-[#111]">
        <span aria-hidden="true" className="text-lg">↔</span>
        Regler nach links/rechts ziehen zum Vergleichen
      </figcaption>
    </figure>
  )
}

const btn = 'inline-block whitespace-nowrap rounded-full bg-[#111] px-6 py-3 text-sm font-semibold text-white transition hover:bg-black active:scale-95'
const section = 'flex min-h-[100svh] items-end px-4 pb-24 pt-20 md:items-center md:pb-5 md:px-12'
const card = 'w-full rounded-3xl border border-white/60 bg-white/85 p-5 shadow-xl backdrop-blur-md md:w-[27rem] md:p-8'

export default function App() {
  const root = useRef(null)
  const a11y = useAccessibility()
  const { calm } = a11y

  useEffect(() => {
    // Bei reduzierter Bewegung: normales Scrollen ohne Lenis
    const lenis = calm ? null : new Lenis({ anchors: true, lerp: 0.1 })
    lenis?.on('scroll', ScrollTrigger.update)
    const raf = (t) => lenis?.raf(t * 1000)
    gsap.ticker.add(raf)
    gsap.ticker.lagSmoothing(0)

    const ctx = gsap.context(() => {
      gsap.utils.toArray('[data-shot]').forEach((el, index) => {
        ScrollTrigger.create({
          trigger: el, start: 'top 55%', end: 'bottom 55%',
          onToggle: (self) => { if (self.isActive) goal.index = index },
        })
      })
      if (calm) return
      gsap.utils.toArray('[data-reveal]').forEach((el) => {
        gsap.fromTo(el, { opacity: 0, y: 48 }, {
          opacity: 1, y: 0, duration: 0.8, ease: 'power3.out',
          scrollTrigger: { trigger: el, start: 'top 90%', toggleActions: 'play none none reverse' },
        })
      })
    }, root)

    return () => { ctx.revert(); gsap.ticker.remove(raf); lenis?.destroy() }
  }, [calm])

  // Nach Layout-Änderungen die Scroll-Positionen neu messen
  useEffect(() => {
    const id = requestAnimationFrame(() => ScrollTrigger.refresh())
    return () => cancelAnimationFrame(id)
  }, [a11y.size, a11y.contrast])

  return (
    <div ref={root}>
      <Scene calm={calm} />
      <AccessibilityWidget a11y={a11y} />
      <header className="fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-3 border-b border-white/60 bg-white/70 px-4 py-3 backdrop-blur-md md:px-12">
        <a href="#start" className="whitespace-nowrap font-bold tracking-tight">Azimi Hausservice</a>
        <nav className="flex items-center gap-6 text-sm">
          <a href="#leistungen" className="hidden md:block">Leistungen</a>
          <a href="#kontakt" className="hidden md:block">Kontakt</a>
          <a href={TEL} className={btn}>Anrufen</a>
        </nav>
      </header>

      <main>
        <div className="relative">
          <section id="start" data-shot className={section}>
            <div data-reveal data-card className={card}>
              <h1 className="text-[clamp(2rem,9vw,3.25rem)] font-bold leading-[1.05]">Rund ums Haus gut betreut.</h1>
              <p className="mt-4 text-[#555]">Ihr Hausservice in Haltern am See für Haus, Wohnung und Garten.</p>
              <div className="mt-6 flex flex-wrap items-center gap-4">
                <a href="#kontakt" className={btn}>Anfrage stellen</a>
                <a href={TEL} className="text-sm font-semibold">{PHONE}</a>
              </div>
            </div>
          </section>

          <div id="leistungen">
            {SERVICES.map(([title, items]) => (
              <section key={title} data-shot className={section}>
                <div data-reveal data-card className={card}>
                  <h2 className="text-[clamp(1.35rem,6.4vw,2rem)] font-bold leading-tight">{title}</h2>
                  <ul className="mt-3 divide-y divide-neutral-200 text-sm text-[#555] md:text-base">
                    {items.map((item) => <li key={item} className="py-1.5 md:py-2">{item}</li>)}
                  </ul>
                  <div className="mt-4">
                    {SLIDERS[title] ? (
                      <Compare name={SLIDERS[title]} title={title} />
                    ) : PHOTOS[title] && (
                      <div className={frame}><Photo file={PHOTOS[title]} alt={title} /></div>
                    )}
                  </div>
                </div>
              </section>
            ))}
          </div>
        </div>

        <div className="relative bg-[#F5F5F3]">
          <section id="kontakt" className="mx-auto max-w-6xl px-4 py-20">
            <div data-reveal data-card className="rounded-3xl bg-white p-6 shadow-xl md:p-14">
              <h2 className="text-3xl font-bold md:text-5xl">Kontakt</h2>
              <p className="mt-4 text-[#555]">Rufen Sie an oder schreiben Sie uns, was bei Ihnen zu tun ist.</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <a href={TEL} className={btn}>{PHONE}</a>
                <a href={`mailto:${MAIL}`} className={btn}>E-Mail schreiben</a>
              </div>
              <address className="mt-8 not-italic leading-7 text-[#555]">
                Azimi Hausservice<br />Birkenstraße 4<br />45721 Haltern am See<br />
                <a href={`mailto:${MAIL}`} className="break-all underline">{MAIL}</a>
              </address>
            </div>
          </section>

          <footer className="mx-auto max-w-6xl px-4 pb-24 text-sm text-[#555]">
            <details>
              <summary className="cursor-pointer font-semibold text-[#111]">Impressum</summary>
              <p className="mt-3 leading-6">V.i.S.d.P. § 18 Abs. 2 MStV<br />Naweedullah Azimi<br />Birkenstraße 4<br />45721 Haltern am See</p>
            </details>
            <p className="mt-4">© {new Date().getFullYear()} Azimi Hausservice</p>
          </footer>
        </div>
      </main>
    </div>
  )
}
