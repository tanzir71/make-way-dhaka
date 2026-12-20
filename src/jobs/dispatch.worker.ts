import { fetchCity } from './city'
import { makeTraffic } from './traffic'
import { makeCall } from './calls'
let city: ReturnType<typeof fetchCity>,
  traffic: ReturnType<typeof makeTraffic>,
  session = -1
self.onmessage = async ({ data: { generation, base, run, traffic: state } }) => {
  const c = await (city ??= fetchCity(base))
  if (session !== generation) {
    session = generation
    traffic = makeTraffic(c, run)
  }
  traffic.load(state)
  postMessage({ generation, n: run.n, call: makeCall(c, traffic, { ...run, from: run.at }) })
}
