import { useState } from 'react'

function Picture({ src, label }) {
  const [missing, setMissing] = useState(false)
  return missing
    ? <div className={`absolute inset-0 grid place-items-center text-sm ${label === 'Vorher' ? 'bg-neutral-300' : 'bg-neutral-100'}`}>Foto folgt</div>
    : <img src={src} alt={label} draggable="false" onError={() => setMissing(true)} className="absolute inset-0 h-full w-full object-cover" />
}

export default function BeforeAfter({ name, title }) {
  const [pos, setPos] = useState(50)
  const clamp = (v) => Math.min(100, Math.max(0, v))
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    setPos(clamp(((e.clientX - r.left) / r.width) * 100))
  }
  return (
    <figure>
      <div role="slider" tabIndex={0} aria-label={`${title}: Vorher und Nachher vergleichen`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pos)}
        className="relative aspect-[4/3] cursor-ew-resize touch-pan-y select-none overflow-hidden rounded-2xl"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e) }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && move(e)}
        onKeyDown={(e) => {
          const step = { ArrowLeft: -5, ArrowRight: 5 }[e.key]
          if (step) { e.preventDefault(); setPos((p) => clamp(p + step)) }
        }}>
        <Picture src={`/images/${name}-nachher.webp`} label="Nachher" />
        <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
          <Picture src={`/images/${name}-vorher.webp`} label="Vorher" />
        </div>
        <div className="absolute inset-y-0 w-0.5 bg-white" style={{ left: `${pos}%` }}>
          <span className="absolute left-1/2 top-1/2 grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#111] text-white">↔</span>
        </div>
        {['Vorher', 'Nachher'].map((t, i) => <span key={t} className={`absolute bottom-3 rounded-full bg-white px-3 py-1 text-xs ${i ? 'right-3' : 'left-3'}`}>{t}</span>)}
      </div>
      <figcaption className="mt-3 font-semibold">{title}</figcaption>
    </figure>
  )
}
