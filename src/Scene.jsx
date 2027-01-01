import { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, Environment, useGLTF } from '@react-three/drei'
import * as THREE from 'three'

// rot: Modell drehen (z. B. Math.PI / 2), falls die offene Seite nicht nach vorn zeigt
const MODELS = {
  house: { url: '/house.glb', rot: 0 },
  garage: { url: '/garage.glb', rot: 0 },
  renovation: { url: '/renovation.glb', rot: -Math.PI / 2 },
  cleaning: { url: '/cleaning.glb', rot: 0 },
}
Object.values(MODELS).forEach((m) => useGLTF.preload(m.url))

// Eine Einstellung pro Abschnitt: [Position x,y,z, Blickziel x,y,z]
// house = Ersatzeinstellung, falls das eigene Modell fehlt
export const SHOTS = [
  { model: 'house', view: [13, 8, 16, 0, 2, 0] },                                   // Start
  { model: 'house', view: [1, 3, 12, 0, 2, 2] },                                    // Hausmeisterdienst
  { model: 'cleaning', view: [10, 8, 14, 0, 3.5, 0], house: [-7, 7, 10, -2, 4, 1] },  // Reinigung
  { model: 'house', view: [-9, 4, 13, -3, 0.5, 4] },                                // Gartenpflege
  { model: 'garage', view: [8, 6, 15, 0, 2, 0], house: [11, 3.5, 11, 4, 1.5, 2] },    // Entrümpelung
  { model: 'renovation', view: [-10, 8, 13, 0, 2, 0], house: [-14, 4, -3, -3, 2, -1] }, // Schönheitsreparaturen
  { model: 'house', view: [8, 7, 15, 3, 0, 5] },                                    // Winterdienst
  { model: 'house', view: [0, 14, 20, 0, 1, 0] },                                   // Zusätzliche Leistungen
]

// Wird von App.jsx beim Scrollen gesetzt
export const goal = { index: 0 }

const isPhone = window.matchMedia('(max-width: 767px)').matches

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

class Boundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error) { console.warn('3D-Datei nicht geladen:', error.message) }
  render() { return this.state.failed ? this.props.fallback ?? null : this.props.children }
}

function Model({ id, visible, onReady }) {
  const { url, rot } = MODELS[id]
  const { scene } = useGLTF(url)
  const gl = useThree((state) => state.gl)
  const fit = useMemo(() => {
    const anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy())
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

function World() {
  const [ready, setReady] = useState({})
  const [shown, setShown] = useState('house')
  const onReady = useCallback((id) => setReady((r) => ({ ...r, [id]: true })), [])
  const group = useRef()
  const fade = useRef(0)
  const look = useRef(null)
  const frame = useRef(0)
  const calm = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])

  useFrame(({ camera, size, gl }, delta) => {
    const dt = Math.min(delta, 0.05)
    const shot = SHOTS[goal.index]
    const wanted = ready[shot.model] ? shot.model : 'house'
    const swapping = wanted !== shown

    // Ausblenden, Modell wechseln, wieder einblenden
    fade.current = THREE.MathUtils.clamp(fade.current + (swapping ? -dt : dt) / (calm ? 0.01 : 0.28), 0, 1)
    if (swapping && fade.current === 0) {
      setShown(wanted)
      look.current = null // Kamera unsichtbar neu setzen
    }
    const t = THREE.MathUtils.smoothstep(fade.current, 0, 1)
    gl.domElement.style.opacity = t
    group.current.scale.setScalar(0.92 + 0.08 * t)
    gl.shadowMap.autoUpdate = false
    if (fade.current < 1 || frame.current++ % 30 === 0) gl.shadowMap.needsUpdate = true

    const { width: w, height: h } = size
    if (!swapping) {
      const [x, y, z, tx, ty, tz] = shot.model === shown ? shot.view : shot.house ?? shot.view
      const far = THREE.MathUtils.clamp(1.15 / (w / h), 1, 1.9) // Hochformat: weiter weg
      const target = new THREE.Vector3(tx, ty, tz)
      const pos = new THREE.Vector3(x, y, z).sub(target).multiplyScalar(far).add(target)
      const a = calm ? 1 : 1 - Math.exp(-3.5 * dt) // bildratenunabhängiges Damping
      if (!look.current) {
        look.current = target.clone()
        camera.position.copy(pos).multiplyScalar(calm ? 1 : 1.08)
      }
      for (const k of ['x', 'y', 'z']) {
        camera.position[k] = THREE.MathUtils.lerp(camera.position[k], pos[k], a)
        look.current[k] = THREE.MathUtils.lerp(look.current[k], target[k], a)
      }
    }
    if (look.current) camera.lookAt(look.current)
    const desk = w >= 768
    camera.setViewOffset(w, h, desk ? -w * 0.18 : 0, desk ? 0 : h * 0.2, w, h)
  })

  return (
    <>
      <group ref={group}>
        {Object.keys(MODELS).map((id) => (
          <Boundary key={id} fallback={id === 'house' ? <Placeholder /> : null}>
            <Suspense fallback={null}>
              <Model id={id} visible={shown === id} onReady={onReady} />
            </Suspense>
          </Boundary>
        ))}
      </group>
      {/* key: Bodenschatten nach jedem Wechsel neu berechnen */}
      <ContactShadows key={`${shown}-${!!ready[shown]}`} position={[0, 0.01, 0]} scale={18} far={4} blur={2.2} opacity={0.5} resolution={512} frames={60} />
    </>
  )
}

export default function Scene() {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 h-[100lvh]" aria-hidden="true">
      <Canvas shadows="soft" dpr={[1, 1.5]} camera={{ fov: 35, position: [13, 8, 16] }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}>
        <hemisphereLight args={['#eef4ff', '#b8ad9c', 0.25]} />
        {/* Warme Sonne mit Schatten */}
        <directionalLight color="#ffedd5" position={[9, 13, 8]} intensity={2.2} castShadow
          shadow-mapSize={isPhone ? [1024, 1024] : [2048, 2048]} shadow-bias={-0.0002} shadow-normalBias={0.035}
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
        <World />
      </Canvas>
    </div>
  )
}
