import { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, Environment, useGLTF } from '@react-three/drei'
import * as THREE from 'three'

const isMobile = typeof window !== 'undefined' && window.innerWidth < 768

// rot dreht das Modell. ?v=2 ist ein Cache-Buster: Zahl erhöhen, wenn eine Datei ersetzt wurde
const MODELS = {
  house: { url: '/house.glb', rot: 0 },
  garage: { url: '/garage.glb', rot: 0 },
  renovation: { url: '/renovation.glb?v=2', rot: -Math.PI / 2 },
  cleaning: { url: '/cleaning.glb', rot: 0 },
}
if (typeof window !== 'undefined') {
  const early = isMobile ? [MODELS.house] : Object.values(MODELS)
  early.forEach((m) => useGLTF.preload(m.url))
}

// Eine Einstellung pro Abschnitt: [Position x,y,z, Blickziel x,y,z]
// zoom = Nahaufnahme am Haus vor dem Wechsel ins Innere
// house = Totale, falls das Innenraum-Modell nicht geladen werden kann
export const SHOTS = [
  { model: 'house', view: [13, 8, 16, 0, 2, 0] },          // Start
  { model: 'house', view: [1, 3, 12, 0, 2, 2] },           // Hausmeisterdienst
  { model: 'cleaning', view: [10, 8, 14, 0, 3.5, 0], house: [-7, 7, 10, -2, 4, 1],
    zoom: [0, 1.8, 8, 0, 1.4, 2.5] },                      // Reinigung: Haustür
  { model: 'house', view: [-9, 4, 13, -3, 0.5, 4] },       // Gartenpflege
  { model: 'garage', view: [8, 6, 15, 0, 2, 0], house: [11, 3.5, 11, 4, 1.5, 2],
    zoom: [4, 1.8, 8.5, 3.5, 1.3, 2.5] },                  // Entrümpelung: Garagentor
  { model: 'renovation', view: [-10, 8, 13, 0, 2, 0], house: [-14, 4, -3, -3, 2, -1],
    zoom: [-3, 2.8, 8, -2.5, 2.4, 2.5] },                  // Renovierung: Fenster
  { model: 'house', view: [8, 7, 15, 3, 0, 5] },           // Winterdienst
  { model: 'house', view: [0, 14, 20, 0, 1, 0] },          // Zusätzliche Leistungen
]

// Wird von App.jsx beim Scrollen gesetzt
export const goal = { index: 0 }

// Materialien kopieren (Cache bleibt unverändert), Glanz dämpfen, Texturen schärfen
function tune(source, anisotropy) {
  const m = source.clone()
  for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) {
    if (m[key]) { m[key].anisotropy = anisotropy; m[key].needsUpdate = true }
  }
  const glass = m.transparent || m.transmission > 0
  // Nur matte Baustoffe anrauen, Glas und Metall bleiben wie modelliert
  if (m.isMeshStandardMaterial && !glass && m.metalness < 0.5) m.roughness = Math.max(m.roughness, 0.6)
  return m
}

// Versucht einen fehlgeschlagenen Download einmal erneut
class Boundary extends Component {
  state = { failed: false }
  tries = 0
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error) {
    console.warn('3D-Datei nicht geladen:', error.message)
    const { url, onFail } = this.props
    if (url && this.tries++ < 1) {
      this.timer = setTimeout(() => { useGLTF.clear(url); this.setState({ failed: false }) }, 1500)
    } else onFail?.()
  }
  componentWillUnmount() { clearTimeout(this.timer) }
  render() { return this.state.failed ? this.props.fallback ?? null : this.props.children }
}

function Model({ id, visible, onReady }) {
  const { url, rot } = MODELS[id]
  const { scene } = useGLTF(url)
  const gl = useThree((state) => state.gl)
  const fit = useMemo(() => {
    const anisotropy = Math.min(isMobile ? 4 : 8, gl.capabilities.getMaxAnisotropy())
    const model = scene.clone(true)
    model.traverse((o) => {
      if (!o.isMesh) return
      const list = [o.material].flat()
      o.castShadow = !list.some((m) => m.transparent || m.transmission > 0) // Glas wirft keinen harten Schatten
      o.receiveShadow = true
      const tuned = list.map((m) => tune(m, anisotropy))
      o.material = Array.isArray(o.material) ? tuned : tuned[0]
    })
    model.rotation.y = rot
    const box = new THREE.Box3().setFromObject(model)
    const size = box.getSize(new THREE.Vector3())
    const c = box.getCenter(new THREE.Vector3())
    const s = 10 / Math.max(size.x, size.z, id === 'house' ? 0 : size.y)
    return { model, s, pos: [-c.x * s, -box.min.y * s, -c.z * s] }
  }, [scene, rot, id, gl])
  useEffect(() => onReady(id), [id, onReady])
  return <primitive object={fit.model} scale={fit.s} position={fit.pos} visible={visible} />
}

const Block = ({ p, s, c }) => (
  <mesh position={p} castShadow receiveShadow>
    <boxGeometry args={s} />
    <meshStandardMaterial color={c} />
  </mesh>
)

// Nur falls sogar house.glb fehlt
const Placeholder = () => (
  <group>
    <Block p={[-1, 2, 0]} s={[6, 4, 5]} c="#ffffff" />
    <Block p={[-1, 4.3, 0]} s={[6.4, 0.5, 5.4]} c="#333333" />
    <Block p={[3.5, 1.3, 0.5]} s={[3, 2.6, 4]} c="#e4e4e1" />
    <Block p={[-1, 1.1, 2.55]} s={[1.1, 2.2, 0.1]} c="#111111" />
  </group>
)

// Kameraposition und Blickziel; im Hochformat weiter weg, bei Nahaufnahmen weniger
function frameShot([x, y, z, tx, ty, tz], aspect, close) {
  let far = THREE.MathUtils.clamp(1.15 / aspect, 1, 1.9)
  if (close) far = Math.sqrt(far)
  const target = new THREE.Vector3(tx, ty, tz)
  return { target, pos: new THREE.Vector3(x, y, z).sub(target).multiplyScalar(far).add(target) }
}
const scaled = ({ pos, target }, f) => ({ target, pos: pos.clone().sub(target).multiplyScalar(f).add(target) })

// Jahreszeit nach Datum. Zum Testen an die Adresse anhängen: ?season=sommer
const SEASONS = {
  winter:   { colors: ['#a9bdd3', '#bfd0e2', '#93a9c2'], size: 0.07,  fall: 0.6,  sway: 0.35, spin: 0 },
  fruehling:{ colors: ['#f2a7bd', '#f7c6d3', '#e98ea9'], size: 0.11,  fall: 0.4,  sway: 0.7,  spin: 1.4 },
  sommer:   { colors: ['#e9b949', '#f3cf72', '#d9a441'], size: 0.045, fall: 0.06, sway: 0.5,  spin: 0 },
  herbst:   { colors: ['#c8641e', '#a4471b', '#d98c2b'], size: 0.17,  fall: 0.75, sway: 0.9,  spin: 2 },
}
const seasonName = (() => {
  const test = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('season')
  if (test && Object.hasOwn(SEASONS, test)) return test
  return ['winter', 'fruehling', 'sommer', 'herbst'][Math.floor(((new Date().getMonth() + 1) % 12) / 3)]
})()

function leafGeometry(r) {
  const leaf = new THREE.Shape()
  leaf.moveTo(0, -r)
  leaf.quadraticCurveTo(r, -r * 0.2, 0, r)
  leaf.quadraticCurveTo(-r, -r * 0.2, 0, -r)
  return new THREE.ShapeGeometry(leaf, 5)
}

function Season({ outside }) {
  const cfg = SEASONS[seasonName]
  const count = isMobile ? 50 : 150
  const mesh = useRef()
  const material = useRef()
  const opacity = useRef(0)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const camera = useThree((state) => state.camera)
  const geometry = useMemo(() => (cfg.spin ? leafGeometry(cfg.size) : new THREE.CircleGeometry(cfg.size, 8)), [cfg])
  const items = useMemo(() => Array.from({ length: count }, () => ({
    x: THREE.MathUtils.randFloatSpread(24), y: Math.random() * 12, z: THREE.MathUtils.randFloatSpread(24),
    phase: Math.random() * Math.PI * 2, speed: 0.6 + Math.random() * 0.8, scale: 0.6 + Math.random() * 0.7,
  })), [count])

  useEffect(() => {
    // Ebene 1: Partikel erscheinen nicht in den Kontaktschatten
    camera.layers.enable(1)
    mesh.current.layers.set(1)
    const color = new THREE.Color()
    items.forEach((_, i) => mesh.current.setColorAt(i, color.set(cfg.colors[i % cfg.colors.length])))
    mesh.current.instanceColor.needsUpdate = true
  }, [camera, cfg, items])

  useFrame(({ camera, clock }, delta) => {
    const dt = Math.min(delta, 0.05)
    const visible = outside && SHOTS[goal.index].model === 'house'
    opacity.current = THREE.MathUtils.damp(opacity.current, visible ? 0.85 : 0, 4, dt)
    material.current.opacity = opacity.current
    mesh.current.visible = opacity.current > 0.01
    if (!mesh.current.visible) return
    const time = clock.elapsedTime
    items.forEach((p, i) => {
      p.y -= cfg.fall * p.speed * dt
      if (p.y < 0) p.y += 12
      const wave = time * p.speed + p.phase
      dummy.position.set(p.x + Math.sin(wave) * cfg.sway, p.y + (cfg.fall < 0.1 ? Math.sin(wave * 0.7) * 0.4 : 0), p.z + Math.cos(wave * 0.8) * cfg.sway)
      if (cfg.spin) dummy.rotation.set(wave * cfg.spin * 0.6, wave * cfg.spin * 0.4, wave * cfg.spin * 0.3)
      else dummy.quaternion.copy(camera.quaternion)
      dummy.scale.setScalar(p.scale)
      dummy.updateMatrix()
      mesh.current.setMatrixAt(i, dummy.matrix)
    })
    mesh.current.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, count]} frustumCulled={false}>
      <meshBasicMaterial ref={material} transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
    </instancedMesh>
  )
}

function World({ calm }) {
  const [requested, setRequested] = useState(() =>
    isMobile ? { house: true } : { house: true, garage: true, renovation: true, cleaning: true })
  const [ready, setReady] = useState({})
  const [failed, setFailed] = useState({})
  const [shown, setShown] = useState('house')
  const onReady = useCallback((id) => setReady((r) => ({ ...r, [id]: true })), [])
  const group = useRef()
  const fade = useRef(0)
  const look = useRef(null)
  const lastRoom = useRef(null) // zuletzt betretener Innenraum-Abschnitt
  const frame = useRef(0)

  useFrame(({ camera, size, gl }, delta) => {
    const dt = Math.min(delta, 0.05)
    // Reduzierte Bewegung: immer das Haus in der Totale
    const shot = calm ? SHOTS[0] : SHOTS[goal.index]
    const { model } = shot
    const aspect = size.width / size.height
    if (!requested[model]) setRequested((r) => ({ ...r, [model]: true }))

    const inside = shown !== 'house'
    const leaving = inside && shown !== model // erst raus aufs Haus
    let aim
    if (leaving) aim = scaled(frameShot(lastRoom.current.view, aspect), 1.3)
    else if (inside || model === 'house') aim = frameShot(shot.view, aspect)
    else if (failed[model]) aim = frameShot(shot.house, aspect)
    else aim = frameShot(shot.zoom, aspect, true) // ans Haus heranfahren (und dort ggf. aufs Laden warten)

    const entering = !inside && model !== 'house' && ready[model] && look.current && camera.position.distanceTo(aim.pos) < 1.5
    const swapping = leaving || entering

    fade.current = THREE.MathUtils.clamp(fade.current + (swapping ? -dt : dt) / (calm ? 0.01 : 0.35), 0, 1)
    if (swapping && fade.current === 0) {
      let start
      if (leaving) {
        start = frameShot(lastRoom.current.zoom, aspect, true)
        setShown('house')
      } else {
        lastRoom.current = shot
        start = scaled(frameShot(shot.view, aspect), 1.3)
        setShown(model)
      }
      camera.position.copy(start.pos)
      look.current.copy(start.target)
    } else {
      if (!look.current) {
        look.current = aim.target.clone()
        camera.position.copy(aim.pos).multiplyScalar(calm ? 1 : 1.08)
      }
      const a = calm ? 1 : 1 - Math.exp(-3.5 * dt)
      camera.position.lerp(aim.pos, a)
      look.current.lerp(aim.target, a)
    }
    camera.lookAt(look.current)

    const t = THREE.MathUtils.smoothstep(fade.current, 0, 1)
    gl.domElement.style.opacity = t
    group.current.scale.setScalar(isMobile ? 1 : 0.96 + 0.04 * t)
    gl.shadowMap.autoUpdate = false
    if (fade.current < 1 || frame.current++ % 30 === 0) gl.shadowMap.needsUpdate = true

    const { width: w, height: h } = size
    const desk = w >= 768
    camera.setViewOffset(w, h, desk ? -w * 0.18 : 0, desk ? 0 : h * 0.2, w, h)
  })

  return (
    <>
      <group ref={group}>
        {Object.keys(MODELS).filter((id) => requested[id]).map((id) => (
          <Boundary key={id} url={MODELS[id].url} fallback={id === 'house' ? <Placeholder /> : null}
            onFail={() => setFailed((f) => ({ ...f, [id]: true }))}>
            <Suspense fallback={null}>
              <Model id={id} visible={shown === id} onReady={onReady} />
            </Suspense>
          </Boundary>
        ))}
      </group>
      {!calm && <Season outside={shown === 'house'} />}
      <ContactShadows key={`${shown}-${!!ready[shown]}`} position={[0, 0.01, 0]} scale={18} far={4} blur={2.2} opacity={0.5}
        resolution={isMobile ? 256 : 512} frames={isMobile ? 1 : Infinity} />
    </>
  )
}

export default function Scene({ calm }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 h-[100lvh]" aria-hidden="true">
      <Canvas shadows={isMobile ? 'percentage' : 'soft'} dpr={isMobile ? [1, 1.25] : [1, 2]} camera={{ fov: 35, position: [13, 8, 16] }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}>
        <hemisphereLight args={['#eef4ff', '#b8ad9c', 0.25]} />
        {/* Warme Sonne mit Schatten */}
        <directionalLight color={seasonName === 'sommer' ? '#ffe2b0' : '#ffedd5'} position={[9, 13, 8]} intensity={2.2} castShadow
          shadow-mapSize={isMobile ? [512, 512] : [2048, 2048]} shadow-bias={-0.0002} shadow-normalBias={0.035}
          shadow-camera-left={-11} shadow-camera-right={11} shadow-camera-top={11} shadow-camera-bottom={-11}
          shadow-camera-near={1} shadow-camera-far={40} />
        {/* Kühles Aufhelllicht ohne Schatten */}
        <directionalLight color="#cfe0ff" position={[-10, 6, -4]} intensity={0.5} />
        <mesh rotation-x={-Math.PI / 2} position-y={-0.01} receiveShadow>
          <planeGeometry args={[60, 60]} />
          <shadowMaterial opacity={0.16} />
        </mesh>
        <Boundary fallback={<ambientLight intensity={0.8} />}>
          <Suspense fallback={null}>
            <Environment preset="city" environmentIntensity={0.8} />
          </Suspense>
        </Boundary>
        <World calm={calm} />
      </Canvas>
    </div>
  )
}
