import {Timer} from 'three'
import {DRIVE} from './tuning'
import {fetchCity} from './jobs/city'
import {View} from './render/view'
import {Chunks} from './world/chunks'
import {drive,spawn} from './sim/van'
import {$,bind,hud,input} from './ui/hud'
import './ui/style.css'
async function boot(){
 const c=await fetchCity(),world=new Chunks(c),view=new View(world)
 await Promise.all([view.init(),document.fonts.load('700 18px "Anek Bangla"')])
 const v=spawn(c,c.hospitals[4]),prev={...v}
 bind()
 $('#sheet').innerHTML=''
 const held=input.held
 addEventListener('keydown',e=>held.add(e.code))
 addEventListener('keyup',e=>held.delete(e.code))
 addEventListener('blur',()=>held.clear())
 const timer=new Timer();timer.connect(document)
 let remaining=0,ui=0
 const pressed=(a:string,b:string)=>Number(held.has(a)||held.has(b))
 const empty=()=>{}
 function frame(){
 timer.update()
 const dt=Math.min(.1,timer.getDelta())
 remaining+=dt
 while(remaining>=DRIVE.stepS){
 Object.assign(prev,v)
 const gas=held.has('Space')?-1:(pressed('KeyS','ArrowDown')?-1:pressed('KeyW','ArrowUp')||Number(input.go)||input.y)
 drive(v,world,gas,pressed('KeyD','ArrowRight')-pressed('KeyA','ArrowLeft')||input.x,empty)
 remaining-=DRIVE.stepS
 }
 view.draw(v,prev,remaining/DRIVE.stepS,dt,empty)
 ui-=dt;if(ui<=0){hud(c,v);ui=.15}
 requestAnimationFrame(frame)
 }
 frame()
}
boot().catch(e=>{console.error(e);$('#sheet').innerHTML='<div class="boot t-title">Could not load Dhaka. Enable WebGL 2 and reload the page.</div>'})
