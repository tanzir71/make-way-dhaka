import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RAIN, MOOD, C, U, propMat, flatMat } from './look.js'
import { terrain } from './terrain.js'
import { Chunks } from '../world/chunks'
import { VIEW, ROAD } from '../tuning'
import { border, type Van } from '../sim/van'
type Entry = { name: string; file: string }
type Tile = ReturnType<typeof terrain>
type Batch = { mesh: T.InstancedMesh; local: T.Matrix4; level?: number }
export class View {
  renderer = new T.WebGLRenderer({ antialias: true })
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 900)
  scene = new T.Scene()
  sun = new T.DirectionalLight()
  hemi = new T.HemisphereLight()
  models = new Map<string, Batch[]>()
  loader = new GLTFLoader()
  files: Record<string, string> = {}
  tile?: Tile
  scenery: [string, number[][]][] = []
  ox = Infinity
  oz = Infinity
  size = VIEW.nearM
  obj = new T.Object3D()
  mat = new T.Matrix4()
  x = 0
  z = 0
  hero = 'ambulance'
  previousSafe = false
  low = false
  shake = 0
  reduced = false
  safe = false
  siren = false
  rain = RAIN({ x: 0, z: 0 }, 100, 950)
  direction = new T.Vector3()
  tint = new T.Vector3()
  target = new T.Color()
  fog = false
  night = 0
  lastMin = -1
  mood: keyof typeof MOOD = 'haze'
  previous: keyof typeof MOOD = 'haze'
  blend = 0
  climate(state: { rain: boolean; fog: boolean; mood: keyof typeof MOOD }, min: number, v: Van) {
    if (state.mood !== this.mood) {
      this.previous = this.mood
      this.mood = state.mood
      this.blend = this.lastMin < 0 ? min - 20 : min
    }
    this.lastMin = min
    this.fog = state.fog
    this.rain.visible = state.rain && !this.reduced
    this.rain.position.set(v.x, -((U.uTime.value * 12) % 26), v.z)
    const M = MOOD[this.mood],
      P = MOOD[this.previous],
      a = Math.min(1, Math.max(0, (min - this.blend) / 20))
    this.sun.color.set(P.sun).lerp(this.target.set(M.sun), a)
    this.sun.intensity = T.MathUtils.lerp(P.sunI, M.sunI, a)
    this.hemi.color.set(P.sky).lerp(this.target.set(M.sky), a)
    this.hemi.groundColor.set(P.ground).lerp(this.target.set(M.ground), a)
    this.hemi.intensity = T.MathUtils.lerp(P.hemiI, M.hemiI, a)
    U.uTint.value.fromArray(P.tint).lerp(this.tint.fromArray(M.tint), a)
    U.uFogC.value.set(P.fog).lerp(this.target.set(M.fog), a)
    this.scene.background = U.uFogC.value
    if (this.previousSafe !== this.safe) {
      this.previousSafe = this.safe
      for (let i = 1; i < 4; i++) {
        const mesh = this.models.get('guide' + i)?.[0].mesh
        if (mesh)
          (mesh.material as T.MeshBasicMaterial).color.set(
            (this.safe ? ['', '#58B0D0', '#F1EDDD', '#A3BDB5'] : ['', '#F0B32E', '#E2502F', '#9C2F18'])[i],
          )
      }
    }
    this.direction.fromArray(P.dir).lerp(this.tint.fromArray(M.dir), a).normalize()
    this.night = T.MathUtils.lerp(P.night, M.night, a)
    for (let i = 2; i < 8; i++) {
      U.uLamp.value[i].set(0, 0, 0, 0)
      U.uLampC.value[i].set('#ffe2a8')
    }
    if (this.night > 0) {
      for (const s of [-1, 1])
        U.uLamp.value[s < 0 ? 2 : 3].set(
          v.x + Math.sin(v.angle) * 6 + s * Math.cos(v.angle),
          v.z + Math.cos(v.angle) * 6 - s * Math.sin(v.angle),
          9,
          this.night * 0.72,
        )
      let n = 4
      for (const l of this.w.lots)
        if ((l.m === 'lamp_post' || l.m === 'power_pole') && Math.hypot(l.x - v.x, l.z - v.z) < 48) {
          U.uLamp.value[n++].set(l.x, l.z, 12, this.night * 0.6)
          if (n === 8) break
        }
    }
  }
  constructor(public w: Chunks) {
    const r = this.renderer
    document.body.prepend(r.domElement)
    r.shadowMap.enabled = true
    r.shadowMap.type = T.PCFShadowMap
    this.resize()
    addEventListener('resize', () => this.resize())
    const L = this.sun,
      M = MOOD.haze,
      a = VIEW.shadowM
    L.castShadow = true
    Object.assign(L.shadow.camera, { left: -a, right: a, top: a, bottom: -a, near: 1, far: 460 })
    L.shadow.mapSize.set(2048, 2048)
    L.shadow.bias = -0.0005
    L.shadow.normalBias = 0.12
    L.color.set(M.sun)
    L.intensity = M.sunI
    this.hemi.color.set(M.sky)
    this.hemi.groundColor.set(M.ground)
    this.hemi.intensity = M.hemiI
    this.scene.add(L, L.target, this.hemi, this.rain)
    this.scene.background = C(M.fog)
    U.uFogC.value.set(M.fog)
    U.uTint.value.fromArray(M.tint)
  }
  resize() {
    this.renderer.shadowMap.enabled = !this.low
    this.renderer.setSize(innerWidth, innerHeight)
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.low ? 1 : 1.5))
  }
  async init() {
    await MeshoptSimplifier.ready
    const kit: Entry[] = await fetch('./models/manifest.json').then((r) => r.json())
    this.files = Object.fromEntries(kit.map((m) => [m.name, m.file]))
    for (let i = 2; i <= 6; i++) {
      const flood = new T.InstancedMesh(
        new T.PlaneGeometry(ROAD[i].halfM * 2, 6.4).rotateX(-Math.PI / 2),
        new T.ShaderMaterial({
          transparent: true,
          uniforms: { time: U.uTime },
          vertexShader:
            'varying vec3 p;void main(){vec4 w=instanceMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
          fragmentShader:
            'varying vec3 p;uniform float time;void main(){float r=sin(p.x*4.+p.z*6.+sin(p.z*2.)+time*2.);gl_FragColor=vec4(vec3(.53,.44,.32)+smoothstep(.94,1.,r)*.08,.78);}',
        }),
        512,
      )
      flood.frustumCulled = false
      flood.count = 0
      this.scene.add(flood)
      this.models.set('flood' + i, [{ mesh: flood, local: new T.Matrix4() }])
    }
    const g = new T.BufferGeometry()
    g.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        [
          -1.4, 0, -1, 0, 0, 0.9, 0, 0, 0.1, -1.4, 0, -1, 0, 0, 0.1, -1.4, 0, -1.8, 1.4, 0, -1, 0, 0, 0.9, 0,
          0, 0.1, 1.4, 0, -1, 0, 0, 0.1, 1.4, 0, -1.8,
        ],
        3,
      ),
    )
    for (const [i, color] of ['#86C5AE', '#F0B32E', '#E2502F', '#9C2F18'].entries()) {
      const mesh = new T.InstancedMesh(g, new T.MeshBasicMaterial({ color, side: T.DoubleSide }), 512)
      mesh.frustumCulled = false
      mesh.count = 0
      this.scene.add(mesh)
      this.models.set('guide' + i, [{ mesh, local: new T.Matrix4() }])
    }
    await this.load(this.hero)
  }
  async load(name: string) {
    const list: Batch[] = []
    this.models.set(name, list)
    if (!this.files[name]) return
    const root = (await this.loader.loadAsync('./models/' + this.files[name])).scene
    root.updateMatrixWorld(true)
    const parts: T.BufferGeometry[] = []
    root.traverse((o) => {
      if (!(o instanceof T.Mesh) || ['lower_sit', 'hat_mathal'].includes(o.name)) return
      parts.push(o.geometry.clone().applyMatrix4(o.matrixWorld))
    })
    const geo = parts.length === 1 ? parts[0] : mergeGeometries(parts)
    if (!geo) return
    const mesh = new T.InstancedMesh(geo, propMat, 512)
    mesh.count = 0
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false
    this.scene.add(mesh)
    const full: Batch = { mesh, local: new T.Matrix4() }
    list.push(full)

    const attr = geo.getAttribute('position')
    if (
      !/^(ambulance|man_|woman_|boy|worker|girl_|helper|doctor|driver_|nurse|paramedic|traffic_officer)/.test(
        name,
      ) &&
      attr.count > 150 &&
      MeshoptSimplifier.supported
    ) {
      const points = new Float32Array(attr.count * 3)
      for (let i = 0; i < attr.count; i++) {
        points[i * 3] = attr.getX(i)
        points[i * 3 + 1] = attr.getY(i)
        points[i * 3 + 2] = attr.getZ(i)
      }
      const indices = geo.index
        ? Uint32Array.from(geo.index.array)
        : Uint32Array.from({ length: attr.count }, (_, i) => i)
      full.level = 0
      for (let j = 1; j <= 2; j++) {
        const [idx] = MeshoptSimplifier.simplify(
          indices,
          points,
          3,
          Math.max(36, 3 * Math.floor(indices.length * (j === 1 ? 0.16 : 0.052))),
          j === 1 ? 0.045 : 0.135,
          ['Permissive', 'Prune'],
        )
        const g = new T.BufferGeometry()
        for (const key of Object.keys(geo.attributes)) g.setAttribute(key, geo.attributes[key])
        g.setIndex(new T.BufferAttribute(idx.length ? idx : indices, 1))
        const lod = new T.InstancedMesh(g, propMat, 512)
        lod.instanceMatrix.setUsage(T.DynamicDrawUsage)
        lod.castShadow = false
        lod.receiveShadow = true
        lod.count = 0
        lod.frustumCulled = false
        this.scene.add(lod)
        list.push({ mesh: lod, local: full.local, level: j })
      }
    }
  }
  add = (name: string, x: number, y: number, z: number, ry = 0, s = 1, rx = 0) => {
    const a = x - this.x,
      b = z - this.z
    const tall = name.startsWith('flat') || name.includes('tower') || name === 'hospital_block'
    if (
      Math.abs(a - b) > this.size * Math.max(1, innerWidth / innerHeight) * 0.71 + 14 ||
      a + b > this.size * 1.24 + (tall ? 74 : 16) ||
      a + b < -this.size * 1.24 - 16
    )
      return
    const d2 = a * a + b * b,
      level = d2 < (this.low ? 400 : 1156) ? 0 : d2 < (this.low ? 1521 : 3364) ? 1 : 2
    const list = this.models.get(name)
    if (!list) {
      void this.load(name)
      return
    }
    this.obj.position.set(x, y, z)
    this.obj.rotation.set(rx, ry, 0, 'YXZ')
    this.obj.scale.setScalar(s)
    this.obj.updateMatrix()
    for (const batch of list) {
      if (batch.level !== undefined && level !== batch.level) continue
      const mesh = batch.mesh
      if (mesh.count < 512)
        mesh.setMatrixAt(mesh.count++, this.mat.multiplyMatrices(this.obj.matrix, batch.local))
    }
  }
  rebuild(x: number, z: number) {
    if (this.tile) {
      this.scene.remove(this.tile.scene)
      this.tile.scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose()
          if (o instanceof T.InstancedMesh) o.dispose()
          if (o.material !== propMat && o.material !== flatMat) {
            for (const u of Object.values<any>(o.material.uniforms || {}))
              if (u.value?.isTexture) u.value.dispose()
            o.material.dispose()
          }
        }
      })
    }
    this.ox = x
    this.oz = z
    this.w.update(x, z)
    const tile = (this.tile = terrain(
      this.w.city,
      this.w.streets,
      { x, z },
      this.low ? 132 : 152,
      MOOD[this.mood],
    ))
    this.scene.add(tile.scene)
    this.w.obstacles = tile.solid.filter((l: any) => !l.m)
    this.scenery = Object.entries<number[][]>(tile.inst)
    for (const [m, poses] of this.scenery)
      if (m.startsWith('divider') || m.endsWith('_pier'))
        for (const [x, , z, ry] of poses)
          this.w.obstacles.push({ m, x, z, ry, solid: m.startsWith('divider') ? [0.6, 6] : [1.6, 1.6] })
  }
  draw(v: Van, prev: Van, alpha: number, dt: number, extras: (add: View['add']) => void) {
    const x = T.MathUtils.lerp(prev.x, v.x, alpha),
      z = T.MathUtils.lerp(prev.z, v.z, alpha),
      a = T.MathUtils.lerp(prev.angle, v.angle, alpha)
    const first = !this.tile
    if (Math.max(Math.abs(this.ox - x), Math.abs(this.oz - z)) > VIEW.chunkM) this.rebuild(x, z)
    if (first) {
      this.x = x
      this.z = z
    }
    const dx = Math.sin(a),
      dz = Math.cos(a),
      aspect = innerWidth / innerHeight
    this.size = T.MathUtils.damp(
      this.size,
      VIEW.nearM +
        (VIEW.farM - VIEW.nearM) * Math.min(1, Math.abs(v.speed) / ROAD[1].freeMps) ** VIEW.zoomExponent,
      3,
      dt,
    )
    const view = this.size / Math.min(1, aspect),
      cam = this.camera
    const p = this.w.city.point(v.edge, v.at),
      lean = Math.min(VIEW.leanM, Math.hypot(x - p.x, z - p.z) * 0.6)
    this.x = T.MathUtils.damp(this.x, x + dx * v.speed * VIEW.leadS + p.dz * lean * v.side, 5, dt)
    this.z = T.MathUtils.damp(this.z, z + dz * v.speed * VIEW.leadS - p.dx * lean * v.side, 5, dt)
    cam.right = (view * aspect) / 2
    cam.left = -cam.right
    cam.top = view / 2
    cam.bottom = -cam.top
    cam.updateProjectionMatrix()
    cam.position.set(this.x + 185, 185 + v.y, this.z + 185)
    cam.lookAt(this.x, v.y, this.z)
    const L = this.sun
    L.target.position.set(Math.round(this.x * 8) / 8, 0, Math.round(this.z * 8) / 8)
    L.position.copy(this.direction).multiplyScalar(160).add(L.target.position)
    U.uTime.value += dt
    U.uFocus.value.set(x, 0, z)
    U.uFog.value.set(
      Math.min(view * (this.fog ? 0.56 : 2), border(v)),
      Math.min(view * (this.fog ? 1.8 : 4), border(v) + 55),
    )
    for (const list of this.models.values()) for (const b of list) b.mesh.count = 0
    const tile = this.tile!
    const deck = tile.scene.getObjectByName('deck') as T.Mesh<T.BufferGeometry, T.Material>
    if (deck) deck.material.opacity = v.level ? 1 : 0.25
    for (const [m, poses] of this.scenery)
      for (const q of poses) this.add(m, q[0], q[1], q[2], q[3], q[4], q[5])
    for (const l of this.w.lots) if (!l.plot) this.add(l.m, l.x, 0.02, l.z, l.ry, l.s)
    this.add(this.hero, x, v.y + 0.14, z, a)
    extras(this.add)
    for (const list of this.models.values())
      for (const b of list)
        if ((b.mesh.visible = b.mesh.count > 0)) {
          b.mesh.instanceMatrix.needsUpdate = true
        }
    if (this.shake > 0 && !this.reduced) {
      cam.position.x += Math.sin(this.shake * 88) * this.shake
      this.shake = Math.max(0, this.shake - dt)
    }
    this.renderer.render(this.scene, cam)
  }
}
