import { Component, Suspense, useMemo } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'

// Falls die Hausfront nicht zur Kamera zeigt: z. B. Math.PI / 2 oder Math.PI
const ROTATION_Y = 0

// Kamerafahrt: [Position x,y,z, Blickziel x,y,z]. Haus = 10 Einheiten breit, Front = +Z
export const SHOTS = [
  [13, 8, 16, 0, 2, 0],      // Start
  [1, 3, 12, 0, 2, 2],       // Eingang & Fassade
  [-7, 7, 10, -2, 4, 1],     // Dachrinne & Fenster
  [-9, 4, 13, -3, 0.5, 4],   // Vorgarten
  [11, 3.5, 11, 4, 1.5, 2],  // Garage
  [-14, 4, -3, -3, 2, -1],   // Außenwand / Terrasse
  [8, 7, 15, 3, 0, 5],       // Einfahrt
  [0, 14, 20, 0, 1, 0],      // Übersicht
]
export const toCam = ([x, y, z, tx, ty, tz]) => ({ x, y, z, tx, ty, tz })
export const cam = toCam(SHOTS[0])

function Rig() {
  useFrame(({ camera, size }) => {
    const { width: w, height: h } = size
    const far = Math.max(1, Math.min(1.9, 1.15 / (w / h))) // Hochformat: weiter weg
    camera.position.set(cam.tx + (cam.x - cam.tx) * far, cam.ty + (cam.y - cam.ty) * far, cam.tz + (cam.z - cam.tz) * far)
    camera.lookAt(cam.tx, cam.ty, cam.tz)
    // Haus neben (Desktop) bzw. über (Handy) die Textkarte schieben
    const desk = w >= 768
    camera.setViewOffset(w, h, desk ? -w * 0.18 : 0, desk ? 0 : h * 0.18, w, h)
  })
  return null
}

function Model() {
  const { scene } = useGLTF('/house.glb')
  const fit = useMemo(() => {
    const model = scene.clone(true)
    model.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true })
    model.rotation.y = ROTATION_Y
    const box = new THREE.Box3().setFromObject(model)
    const size = box.getSize(new THREE.Vector3())
    const c = box.getCenter(new THREE.Vector3())
    const s = 10 / Math.max(size.x, size.z)
    return { model, s, pos: [-c.x * s, -box.min.y * s, -c.z * s] }
  }, [scene])
  return <primitive object={fit.model} scale={fit.s} position={fit.pos} />
}

const Box = ({ p, s, c, r }) => (
  <mesh position={p} rotation={r} castShadow receiveShadow>
    <boxGeometry args={s} />
    <meshStandardMaterial color={c} />
  </mesh>
)

// Ersatzhaus, solange public/house.glb fehlt
const Placeholder = () => (
  <group>
    <Box p={[-1, 2, 0]} s={[6, 4, 5]} c="#ffffff" />
    <Box p={[-1, 4.3, 0]} s={[6.4, 0.5, 5.4]} c="#333333" />
    <Box p={[3.5, 1.3, 0.5]} s={[3, 2.6, 4]} c="#e4e4e1" />
    <Box p={[3.5, 1, 2.55]} s={[2.2, 2, 0.1]} c="#555555" />
    <Box p={[-1, 1.1, 2.55]} s={[1.1, 2.2, 0.1]} c="#111111" />
    {[-3, 1].map((x) => <Box key={x} p={[x, 2.2, 2.55]} s={[1.3, 1.2, 0.1]} c="#8fa3b0" />)}
    <Box p={[3.5, 0.03, 4.5]} s={[3, 0.06, 4]} c="#bdbdb8" />
    <Box p={[-2.5, 0.03, 4.5]} s={[4, 0.06, 3]} c="#9aab85" />
  </group>
)

class Fallback extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <Placeholder /> : this.props.children }
}

export default function Scene() {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 h-[100lvh]" aria-hidden="true">
      <Canvas shadows dpr={[1, 1.75]} camera={{ fov: 35 }}>
        <color attach="background" args={['#F5F5F3']} />
        <hemisphereLight args={['#ffffff', '#b9b5ad', 1.6]} />
        <directionalLight position={[8, 14, 10]} intensity={2.2} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0005}
          shadow-camera-left={-12} shadow-camera-right={12} shadow-camera-top={12} shadow-camera-bottom={-12} />
        <Fallback><Suspense fallback={null}><Model /></Suspense></Fallback>
        <mesh rotation-x={-Math.PI / 2} position-y={-0.01} receiveShadow>
          <planeGeometry args={[80, 80]} />
          <shadowMaterial opacity={0.16} />
        </mesh>
        <Rig />
      </Canvas>
    </div>
  )
}
