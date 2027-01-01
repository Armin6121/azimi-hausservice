import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import Scene, { SHOTS, cam, toCam } from './Scene'
import BeforeAfter from './BeforeAfter'
import { SERVICES, PHONE, TEL, MAIL } from './data'

gsap.registerPlugin(ScrollTrigger)

const btn = 'inline-block whitespace-nowrap rounded-full bg-[#111] px-6 py-3 text-sm font-semibold text-white hover:bg-black'
const section = 'flex min-h-[100svh] items-end px-4 pb-6 md:items-center md:px-12'
const card = 'w-full rounded-3xl bg-white/95 p-6 md:w-[26rem] md:p-9'

export default function App() {
  const story = useRef(null)

  useEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const lenis = new Lenis({ anchors: true, lerp: calm ? 1 : 0.1 })
    lenis.on('scroll', ScrollTrigger.update)
    const raf = (t) => lenis.raf(t * 1000)
    gsap.ticker.add(raf)
    gsap.ticker.lagSmoothing(0)
    const ctx = gsap.context(() => {
      gsap.utils.toArray('[data-shot]').slice(1).forEach((el, i) => {
        gsap.fromTo(cam, toCam(SHOTS[i]), {
          ...toCam(SHOTS[i + 1]), ease: 'power1.inOut', immediateRender: false,
          scrollTrigger: { trigger: el, start: 'top bottom', end: 'top top', scrub: calm ? true : 0.5 },
        })
      })
    }, story)
    return () => { ctx.revert(); gsap.ticker.remove(raf); lenis.destroy() }
  }, [])

  return (
    <>
      <Scene />
      <header className="fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-3 bg-[#F5F5F3]/90 px-4 py-3 backdrop-blur md:px-12">
        <a href="#start" className="whitespace-nowrap font-bold tracking-tight">Azimi Hausservice</a>
        <nav className="flex items-center gap-6 text-sm">
          <a href="#leistungen" className="hidden md:block">Leistungen</a>
          <a href="#ergebnisse" className="hidden md:block">Vorher/Nachher</a>
          <a href="#kontakt" className="hidden md:block">Kontakt</a>
          <a href={TEL} className={btn}>Anrufen</a>
        </nav>
      </header>

      <main>
        <div ref={story} className="relative">
          <section id="start" data-shot className={section}>
            <div className={card}>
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
                <div className={card}>
                  <h2 className="text-[clamp(1.35rem,6.4vw,2rem)] font-bold leading-tight">{title}</h2>
                  <ul className="mt-4 divide-y divide-neutral-200 text-sm text-[#555] md:text-base">
                    {items.map((item) => <li key={item} className="py-2">{item}</li>)}
                  </ul>
                </div>
              </section>
            ))}
          </div>
        </div>

        <div className="relative bg-[#F5F5F3]">
          <section id="ergebnisse" className="mx-auto max-w-6xl px-4 py-24">
            <h2 className="mb-10 text-3xl font-bold md:text-5xl">Vorher und nachher</h2>
            <div className="grid gap-8 md:grid-cols-3">
              <BeforeAfter name="dachrinne" title="Dachrinne" />
              <BeforeAfter name="garage" title="Garage" />
              <BeforeAfter name="balkon" title="Balkon" />
            </div>
          </section>

          <section id="kontakt" className="mx-auto max-w-6xl px-4 pb-16">
            <div className="rounded-3xl bg-white p-6 md:p-14">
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

          <footer className="mx-auto max-w-6xl px-4 pb-10 text-sm text-[#555]">
            <details>
              <summary className="cursor-pointer font-semibold text-[#111]">Impressum</summary>
              <p className="mt-3 leading-6">V.i.S.d.P. § 18 Abs. 2 MStV<br />Naweedullah Azimi<br />Birkenstraße 4<br />45721 Haltern am See</p>
            </details>
            <p className="mt-4">© {new Date().getFullYear()} Azimi Hausservice</p>
          </footer>
        </div>
      </main>
    </>
  )
}
