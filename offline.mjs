import { readdirSync, writeFileSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const paths = readdirSync('docs', { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== 'sw.js' && !f.name.startsWith('.'))
  .map((f) => './' + (f.parentPath + '/' + f.name).replaceAll('\\', '/').replace(/^docs\//, ''))
const revision = createHash('sha256')
for (const p of paths) revision.update(readFileSync('docs/' + p))
writeFileSync(
  'docs/sw.js',
  `const prefix='make-way-dhaka-',version=prefix+'${revision.digest('hex').slice(0, 12)}'
const files=${JSON.stringify(paths)}
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(version)
 for(let i=0;i<files.length;i+=8)await cache.addAll(files.slice(i,i+8))
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==version)await caches.delete(name)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url)
 if(e.request.method!=='GET'||!url.href.startsWith(self.registration.scope))return
 e.respondWith((async()=>{
 const cache=await caches.open(version)
 if(e.request.mode==='navigate'){
 try{return await fetch(e.request)}catch{return await cache.match('./index.html',{ignoreVary:true})}
 }
 return await cache.match(e.request,{ignoreVary:true})||fetch(e.request)
 })())
})
`,
)
