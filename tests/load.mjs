import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { makeCity } from '../src/jobs/city.ts'
export function loadCity(dir = 'public/world') {
  const f = (name) => readFileSync(dir + '/' + name)
  return makeCity(
    ...['graph.json', 'places.json', 'rails.json'].map((name) => JSON.parse(f(name))),
    gunzipSync(f('ground.bin')),
  )
}
