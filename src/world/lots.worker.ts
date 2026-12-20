import { fetchCity } from '../jobs/city'
import { makeStreets } from './world.js'
let streets: Promise<ReturnType<typeof makeStreets>>
self.onmessage = async ({ data }) => {
  const s = await (streets ??= fetchCity(data.base).then(makeStreets))
  for (const edge of data.edges) {
    postMessage({ edge, lots: s.lots(edge) })
    s.cache.delete(edge)
  }
}
