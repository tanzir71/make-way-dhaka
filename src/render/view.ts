import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MOOD,C,U,propMat,flatMat} from './look.js'
import {terrain} from './terrain.js'
import {Chunks} from '../world/chunks'
import {VIEW,ROAD} from '../tuning'
import {border,type Van} from '../sim/van'
type Entry={name:string;file:string}
type Tile=ReturnType<typeof terrain>
type Batch={mesh:T.InstancedMesh;local:T.Matrix4}
export class View{
 renderer=new T.WebGLRenderer({antialias:true})
 camera=new T.OrthographicCamera(-1,1,1,-1,1,900)
 scene=new T.Scene()
 sun=new T.DirectionalLight()
 hemi=new T.HemisphereLight()
 models=new Map<string,Batch[]>()
 loader=new GLTFLoader()
 files:Record<string,string>={}
 tile?:Tile
 ox=Infinity;oz=Infinity
 size=VIEW.nearM
 obj=new T.Object3D()
 mat=new T.Matrix4()
 x=0;z=0
 hero='ambulance'
 siren=false
 constructor(public w:Chunks){
 const r=this.renderer
 document.body.prepend(r.domElement)
 r.shadowMap.enabled=true;r.shadowMap.type=T.PCFShadowMap
 this.resize();addEventListener('resize',()=>this.resize())
 const L=this.sun,M=MOOD.haze,a=VIEW.shadowM
 L.castShadow=true;Object.assign(L.shadow.camera,{left:-a,right:a,top:a,bottom:-a,near:1,far:460})
 L.shadow.mapSize.set(2048,2048);L.shadow.bias=-.0005;L.shadow.normalBias=.12
 L.color.set(M.sun);L.intensity=M.sunI
 this.hemi.color.set(M.sky);this.hemi.groundColor.set(M.ground);this.hemi.intensity=M.hemiI
 this.scene.add(L,L.target,this.hemi)
 this.scene.background=C(M.fog);U.uFogC.value.set(M.fog);U.uTint.value.fromArray(M.tint)
 }
 resize(){this.renderer.setSize(innerWidth,innerHeight);this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.5))}
 async init(){
 const kit:Entry[]=await fetch('./models/manifest.json').then(r=>r.json())
 this.files=Object.fromEntries(kit.map(m=>[m.name,m.file]))
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute([-1.4,0,-1,0,0,.9,0,0,.1,-1.4,0,-1,0,0,.1,-1.4,0,-1.8,1.4,0,-1,0,0,.9,0,0,.1,1.4,0,-1,0,0,.1,1.4,0,-1.8],3))
 for(const [i,color] of ['#86C5AE','#F0B32E','#E2502F','#9C2F18'].entries()){
 const mesh=new T.InstancedMesh(g,new T.MeshBasicMaterial({color,side:T.DoubleSide}),512)
 mesh.frustumCulled=false;mesh.count=0;this.scene.add(mesh)
 this.models.set('guide'+i,[{mesh,local:new T.Matrix4()}])
 }
 await this.load(this.hero)
 }
 async load(name:string){
 const list:Batch[]=[]
 this.models.set(name,list)
 if(!this.files[name])return
 const root=(await this.loader.loadAsync('./models/'+this.files[name])).scene
 root.updateMatrixWorld(true)
 root.traverse(o=>{
 if(!(o instanceof T.Mesh)||['lower_sit','hat_mathal'].includes(o.name))return
 const mesh=new T.InstancedMesh(o.geometry,propMat,512)
 mesh.count=0;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false
 this.scene.add(mesh);list.push({mesh,local:o.matrixWorld.clone()})
 })
 }
 add=(name:string,x:number,y:number,z:number,ry=0,s=1,rx=0)=>{
 const a=x-this.x,b=z-this.z
 if(Math.abs(a-b)>this.size*innerWidth/innerHeight*.71+24||Math.abs(a+b)>this.size*1.24+40)return
 const list=this.models.get(name)
 if(!list){void this.load(name);return}
 this.obj.position.set(x,y,z);this.obj.rotation.set(rx,ry,0,'YXZ');this.obj.scale.setScalar(s);this.obj.updateMatrix()
 for(const batch of list){const mesh=batch.mesh;if(mesh.count<512)mesh.setMatrixAt(mesh.count++,this.mat.multiplyMatrices(this.obj.matrix,batch.local))}
 }
 rebuild(x:number,z:number){
 if(this.tile){
 this.scene.remove(this.tile.scene)
 this.tile.scene.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();if(o instanceof T.InstancedMesh)o.dispose();if(o.material!==propMat&&o.material!==flatMat){for(const u of Object.values<any>(o.material.uniforms||{}))if(u.value?.isTexture)u.value.dispose();o.material.dispose()}}})
 }
 this.ox=x;this.oz=z;this.w.update(x,z)
 const tile=this.tile=terrain(this.w.city,this.w.streets,{x,z},152,MOOD.haze)
 this.scene.add(tile.scene)
 this.w.obstacles=tile.solid.filter((l:any)=>!l.m)
 for(const [m,poses] of Object.entries<number[][]>(tile.inst))if(m.startsWith('divider')||m.endsWith('_pier'))for(const [x,,z,ry] of poses)this.w.obstacles.push({m,x,z,ry,solid:m.startsWith('divider')?[.6,6]:[1.6,1.6]})
 }
 draw(v:Van,prev:Van,alpha:number,dt:number,extras:(add:View['add'])=>void){
 const x=T.MathUtils.lerp(prev.x,v.x,alpha),z=T.MathUtils.lerp(prev.z,v.z,alpha),a=T.MathUtils.lerp(prev.angle,v.angle,alpha)
 const first=!this.tile
 if(Math.max(Math.abs(this.ox-x),Math.abs(this.oz-z))>VIEW.chunkM)this.rebuild(x,z)
 if(first){this.x=x;this.z=z}
 const dx=Math.sin(a),dz=Math.cos(a),aspect=innerWidth/innerHeight
 this.size=T.MathUtils.damp(this.size,VIEW.nearM+(VIEW.farM-VIEW.nearM)*Math.min(1,Math.abs(v.speed)/ROAD[1].freeMps),3,dt)
 const view=this.size/Math.min(1,aspect),cam=this.camera
 const p=this.w.city.point(v.edge,v.at),lean=Math.min(VIEW.leanM,Math.hypot(x-p.x,z-p.z)*.6)
 this.x=T.MathUtils.damp(this.x,x+dx*v.speed*VIEW.leadS+p.dz*lean*v.side,5,dt)
 this.z=T.MathUtils.damp(this.z,z+dz*v.speed*VIEW.leadS-p.dx*lean*v.side,5,dt)
 cam.right=view*aspect/2;cam.left=-cam.right;cam.top=view/2;cam.bottom=-cam.top;cam.updateProjectionMatrix()
 cam.position.set(this.x+185,185+v.y,this.z+185);cam.lookAt(this.x,v.y,this.z)
 const L=this.sun,M=MOOD.haze
 L.target.position.set(Math.round(this.x*8)/8,0,Math.round(this.z*8)/8)
 L.position.fromArray(M.dir).multiplyScalar(160).add(L.target.position)
 U.uTime.value+=dt;U.uFocus.value.set(x,0,z);U.uFog.value.set(Math.min(view*2,border(v)),Math.min(view*4,border(v)+55))
 for(const list of this.models.values())for(const b of list)b.mesh.count=0
 const tile=this.tile!
 const deck=tile.scene.getObjectByName('deck') as T.Mesh<T.BufferGeometry,T.Material>
 if(deck)deck.material.opacity=v.level?1:.25
 for(const [m,poses] of Object.entries<number[][]>(tile.inst))for(const q of poses)this.add(m,q[0],q[1],q[2],q[3],q[4],q[5])
 for(const l of this.w.lots)if(!l.plot)this.add(l.m,l.x,.02,l.z,l.ry,l.s)
 this.add(this.hero,x,v.y+.14,z,a)
 extras(this.add)
 for(const list of this.models.values())for(const b of list)if(b.mesh.visible=b.mesh.count>0){b.mesh.instanceMatrix.needsUpdate=true}
 this.renderer.render(this.scene,cam)
 }
}

