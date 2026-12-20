import {Timer} from 'three'
import {CLOCK,DRIVE,FLOW,SAVE} from './tuning'
import {fetchCity,roadName,type Place} from './jobs/city'
import {makeTraffic} from './jobs/traffic'
import {makeSaves} from './jobs/save'
import {newSeed} from './jobs/rng'
import {View} from './render/view'
import {U} from './render/look.js'
import {Chunks} from './world/chunks'
import {drive,spawn,type Bump} from './sim/van'
import {Street,type Add} from './sim/traffic'
import {$,bind,hud,input,phone} from './ui/hud'
import {box,button,clock,ended,history,mapPage,titleScreen} from './ui/pages'
import {body,title,job,chip} from './ui/parts.js'
import './ui/style.css'
async function boot(){
 const c=await fetchCity(),world=new Chunks(c),view=new View(world)
 await Promise.all([view.init(),document.fonts.load('700 18px "Anek Bangla"')])
 const v=spawn(c,c.hospitals[4]),prev={...v},saves=makeSaves(),sheet=$('#sheet')
 const held=input.held
 let run:any,t:ReturnType<typeof makeTraffic>,street:Street,screen='',playing=false,persistent=saves.persistent
 let ui=0,saveIn=SAVE.everyS,cooldown=0,flash='',until=0
 function start(data?:any,seed=newSeed()){
 run=data||{seed,season:'winter',t:CLOCK.startMin,marks:3,score:0,streak:1,km:0,siren:false,arcs:[],logs:[]}
 Object.assign(v,run.pose||spawn(c,c.hospitals[4]));Object.assign(prev,v)
 t=makeTraffic(c,run);if(data)t.load(data.traffic);else t.settle(run.t)
 street=new Street(world,t);view.ox=Infinity;view.x=v.x;view.z=v.z
 playing=true;show('');if(ready)save()
 }
 function save(){
 if(playing&&!run.over){persistent=saves.saveRun({...run,pose:v,traffic:t.save()})&&saves.persistent;saveIn=SAVE.everyS}
 }
 function pop(text:string,duration=1.5){flash=text;until=street.age+duration;ui=0}
 function finish(reason:string){
 playing=false;run.over={place:reason}
 saves.addRun({id:run.seed+':'+Date.now(),when:Date.now(),seed:run.seed,score:run.score,km:Math.round(run.km),season:run.season})
 saves.clearRun();show('over')
 }
 function show(name:string){
 screen=name;ui=0;held.clear();sheet.innerHTML='';$('#hud').hidden=!!name;sheet.className=name
 if(name==='title'){playing=false;sheet.innerHTML=titleScreen(saves.loadRun(),persistent)}
 if(name==='pause'){save();sheet.innerHTML=box('Paused',title(clock(run.t)+' · '+run.marks+' marks')+button('back','Resume','mustard')+button('map','City map')+button('export','Export')+button('title','Save and quit'))}
 if(name==='history')sheet.innerHTML=history(saves.runs())
 if(name==='map')mapPage(c,t,v,playing,run.arcs)
 if(name==='over')sheet.innerHTML=ended(run.score,run.over.place,run.seed)
 }
 function action(key:string){
 const [cmd,val]=key.split(':'),i=Number(val)
 if(cmd==='new'||cmd==='replay')return start(null,cmd==='replay'?String(saves.runs()[i].seed):newSeed())
 if(cmd==='resume')return start(saves.loadRun())
 if(cmd==='title'||cmd==='history')return show(cmd)
 if(cmd==='back')return show(playing?'':'title')
 if(cmd==='map')return show(screen==='map'?(playing?'':'title'):'map')
 if(cmd==='pause'&&playing)return show(screen?'':'pause')
 if(cmd==='export'){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([saves.exportAll()],{type:'text/plain'}));a.download='make-way-dhaka.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);return
 }
 if(cmd==='import'){
 const f=$<HTMLInputElement>('#importFile');f.onchange=async()=>{const file=f.files?.[0];if(!file)return
 const result=saves.importAll(await file.text());show('history');$('#importNote').textContent=result.ok?result.added+' shifts added':'Could not read this save'};f.click();return
 }
 if(cmd==='race'){
 if(!playing)start()
 const dest=c.hospitals[i],route=c.way(v,dest,d=>t.seconds(d));if(!route)return
 run.dest=dest;run.arcs=route.arcs;run.sent=run.t;run.expected=Math.max(1,Math.ceil(route.s*CLOCK.minPerS));show('');save()
 }
 if(!playing)return
 if(cmd==='siren')run.siren=!run.siren
 }
 document.addEventListener('click',e=>{
 const el=e.target as Element,k=el.closest<HTMLElement>('[data-act]')?.dataset.act
 if(k)action(k)
 else if(el.closest('[data-name="Chart window"]'))action('map')
 })
 addEventListener('keydown',e=>{
 held.add(e.code)
 if(e.repeat)return
 if(e.code==='Escape')action(!playing?'title':'pause')
 if(e.code==='Enter'&&document.activeElement?.tagName!=='BUTTON')sheet.querySelector<HTMLButtonElement>('.p-mustard')?.click()
 if(e.code==='KeyM'&&playing)action('map')
 if(!screen&&e.code==='KeyH')action('siren')
 })
 addEventListener('keyup',e=>held.delete(e.code))
 addEventListener('blur',()=>held.clear())
 addEventListener('pagehide',save)
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing){save();show('pause')}})
 function bump(b:Bump,tyre=0){
 if(cooldown>0)return
 cooldown=FLOW.graceS
 if(b==='crash'){run.streak=1;if(!--run.marks)return finish('Three crashes')}
 pop(b==='crash'?'Crash · '+run.marks+' marks left':b)
 }
 function near(gap:number){const pts=Math.round((40-30*gap)*run.streak);run.score+=pts;run.streak=Math.min(3,run.streak+.005);pop('+'+pts+' Close pass')}
 function scare(){run.streak=1;pop('Slow down for people')}
 const pressed=(a:string,b:string)=>Number(held.has(a)||held.has(b))
 function tick(){
 const dt=DRIVE.stepS
 run.t+=dt*CLOCK.minPerS;cooldown-=dt;saveIn-=dt
 if(run.t>=t.S.t+1){t.step();if(screen==='map')show('map')}
 if(saveIn<=0)save()
 if(screen)return
 const gas=held.has('Space')?-1:(pressed('KeyS','ArrowDown')?-1:pressed('KeyW','ArrowUp')||Number(input.go)||input.y)
 drive(v,world,gas,pressed('KeyD','ArrowRight')-pressed('KeyA','ArrowLeft')||input.x,bump)
 street.step(v,run.siren,false,bump,near,scare)
 run.km+=Math.abs(v.speed)*dt*.002
 if(run.dest){
 const h:Place=run.dest,p=c.point(h.edge,h.at)
 if(Math.hypot(v.x-p.x,v.z-p.z)<18||run.t-run.sent>run.expected){
 const win=run.t-run.sent<=run.expected
 run.logs.push({now:run.expected,actual:run.t-run.sent,win})
 if(win){run.score+=300;pop('+300 · '+h.name)}else pop('Time up')
 run.dest=null;run.arcs=[];save()
 }
 }
 }
 function draw(add:Add){
 street.draw(add)
 for(let i=0;i<2;i++){
 const s=i?1:-1
 U.uLamp.value[i].set(v.x+s*Math.cos(v.angle),v.z-s*Math.sin(v.angle),run.siren?8:0,Math.floor(street.age*2)%2===i?.8:.05)
 U.uLampC.value[i].set(i?'#396eef':'#ed3e26')
 }
 }
 function update(){
 hud(c,v,clock(run.t),run.score,+run.streak.toFixed(1),[1,1,1,1],run.siren?'Siren on':run.marks+' marks',[['H','Siren'],['M','Map'],['Esc','Pause']],run.arcs)
 $('#trip').innerHTML=run.dest?job(Math.ceil(run.expected-run.t+run.sent),run.dest.name,'Minutes left'):''
 $('#prompt').innerHTML=until>street.age?chip('ink',title(flash)):''
 }
 let ready=false;bind();start();ready=true;show('title')
 $('#touch').insertAdjacentHTML('beforeend','<div class="tapbar row g4">'+button('siren','Siren')+button('pause','Ⅱ')+'</div>')
 const timer=new Timer();timer.connect(document)
 let remaining=0
 function frame(){
 timer.update()
 const dt=Math.min(.1,timer.getDelta())
 remaining+=dt
 while(remaining>=DRIVE.stepS){
 Object.assign(prev,v)
 if(playing&&screen!=='pause')tick()
 remaining-=DRIVE.stepS
 }
 if(!screen||!view.tile)view.draw(v,prev,remaining/DRIVE.stepS,dt,draw)
 ui-=dt;if(!screen&&ui<=0){update();ui=.15}
 requestAnimationFrame(frame)
 }
 frame()
}
boot().catch(e=>{console.error(e);$('#sheet').innerHTML='<div class="boot t-title">Could not load Dhaka. Enable WebGL 2 and reload the page.</div>'})
