import {logo,panel,body,title,bigScore,LV} from './parts.js'
import {bangla} from './pixel.js'
import {gateNext} from '../jobs/events'
import {chart} from './map'
import type {City} from '../jobs/city'
import type {Van} from '../sim/van'
import type {Traffic} from '../sim/traffic'
export const escape=(s:unknown)=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export const clock=(t:number)=>String(Math.floor(t/60)%24).padStart(2,'0')+':'+String(Math.floor(t)%60).padStart(2,'0')
export const button=(act:string,label:string,kind='ink')=>'<button data-act="'+act+'" class="btn p-'+kind+'">'+label+'</button>'
export const box=(label:string,content:string,kind='paper')=>panel(kind,[14,16],'<h2 class="t-head">'+label+'</h2>'+content,'col g12 card')
export const credit='<a class="t-body mut attribution" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">Map data © OpenStreetMap contributors</a>'
export function titleScreen(saved:any,persistent:boolean){
 return '<div class="splash"><div class="menu col g12"><span class="must">'+bangla('সাইড দেন',20,3)+'</span><h1>'+logo(innerHeight<560||innerWidth<620?4:7)+'</h1><div class="col g4 choices">'+
 (saved?button('resume','Resume · '+clock(saved.t),'mustard'):'')+button('new','New shift',saved?'ink':'mustard')+button('history','Past shifts')+button('map','City map')+button('settings','Settings')+button('credits','Credits')+
 (persistent?'':body('Storage unavailable. This shift cannot be saved.','red'))+'</div>'+credit+'</div></div>'
}
export const history=(runs:any[])=>box('Past shifts','<div class="col g6">'+(runs.length?runs.map((r,i)=>button('replay:'+i,escape(r.score)+' · '+escape(r.seed)+' · '+escape(r.km)+' km'+(r.slow?' · Slow':''))).join(''):body('Your completed shifts will appear here.'))+'</div>'+body('Export a copy before clearing your browser data. Safari may clear saves after a week away.')+'<div class="row g8">'+button('export','Export','teal')+button('import','Import')+button('title','Back')+'</div><input id="importFile" type="file" hidden><span id="importNote" class="t-body"></span>')
export function mapPage(c:City,t:Traffic,v:Van,playing:boolean,route:number[]){
 const sheet=document.querySelector('#sheet')!
 const list=c.hospitals.map((h,i)=>{const path=c.way(v,h,d=>t.seconds(d));return button('race:'+i,h.name+' · '+Math.ceil((path?.s||0)*.2)+' min')}).join('')
 sheet.innerHTML='<div class="atlas"><div class="geo"><canvas width="573" height="923"></canvas><span class="t-body">© OpenStreetMap</span></div><div class="col g8 side"><div class="row sp"><h2 class="t-head">Dhaka</h2>'+button('back','Back','teal')+'</div>'+body('Clear · Slow · Jam · Locked','mut')+body('Later today','must')+body([1,2,4].map(h=>clock(t.S.t+h*60)+' · '+Math.round(t.curve(t.S.t+h*60).v*100)+'%').join('   '),'mut')+body('Next gate closure in '+Math.ceil(Math.min(...c.rails.gates.map(g=>gateNext(g,t.S.t,t.S.seed))))+' min','mut')+title(playing?'Hospital directions':'Hospital times','must')+list+'</div></div>'
 const canvas=sheet.querySelector('canvas')!
 chart(canvas,c,v,12,3438,5538,undefined,k=>LV[Math.max(...[0,1].map(i=>['clear','slow','jam','locked'].indexOf(t.level(2*k+i))))],route)
 const g=canvas.getContext('2d')!;g.fillStyle='white';g.fillRect(v.x/12-5,v.z/12-5,10,10)
 canvas.onclick=e=>{const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*6876,z=(e.clientY-r.top)/r.height*11076
 let best=300,idx=-1;c.hospitals.forEach((h,i)=>{const d=Math.hypot(h.x-x,h.z-z);if(d<best){best=d;idx=i}})
 if(idx>=0)sheet.querySelector<HTMLButtonElement>('[data-act="race:'+idx+'"]')?.click()}
}
export const ended=(score:number,why:string,seed:string)=>box('Shift over',bigScore(score)+title(why)+body(escape(seed))+'<div class="row g8">'+button('new','New shift','mustard')+button('title','Title')+button('share','PNG')+button('export','Export')+'</div>','ink')
