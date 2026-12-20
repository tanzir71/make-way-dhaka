import { newSession, type Session, type Destination } from './jobs/session'
import { Sound } from './audio/sound'
import { share } from './ui/share'
import { watchOffline } from './ui/offline'
import { settingsPage, creditsPage, optionsDefault, styleSettings } from './ui/settings'
import { defaults, setupPage, SEASONS } from './ui/setup'
import { Events, weather } from './sim/weather'
import { options, recheck, timeOf, type Route } from './jobs/routes'
import { gateDown, incident } from './jobs/events'
import { guides, trafficBar, train } from './sim/roads'
import { ahead } from './ui/parts.js'
import { act, rightOfWay, minutesLeft, vitalAt, dwellOf, summary, siren, vanOf } from './jobs/shift'
import { heatAt, bedFree, doorsFor, doorQueue, ifFirst, type Call, type Patient } from './jobs/calls'
import { CONDITION_TEXT, textOf } from './ui/text.en'
import { trip, face, tri, panel, vital } from './ui/parts.js'
import { stopAt, serviceCard, garageCard, stallCard, work } from './sim/needs'
import { hash } from './world/world.js'
import { STOP, VANS, PRICE } from './tuning'
import { chart } from './ui/map'
import { Timer } from 'three'
import { CLOCK, DRIVE, FLOW, SAVE } from './tuning'
import { fetchCity, roadName, type Place } from './jobs/city'
import { makeTraffic } from './jobs/traffic'
import { makeSaves } from './jobs/save'
import { newSeed } from './jobs/rng'
import { View } from './render/view'
import { U } from './render/look.js'
import { Chunks } from './world/chunks'
import { drive, spawn, type Bump } from './sim/van'
import { Street, type Add } from './sim/traffic'
import { $, bind, hud, input, phone } from './ui/hud'
import { box, button, clock, ended, history, mapPage, titleScreen } from './ui/pages'
import { body, title, chip } from './ui/parts.js'
import './ui/style.css'
async function boot() {
  const c = await fetchCity(),
    world = new Chunks(c),
    view = new View(world)
  await Promise.all([view.init(), document.fonts.load('700 18px "Anek Bangla"')])
  const v = spawn(c, c.hospitals[4]),
    prev = { ...v },
    saves = makeSaves(),
    sheet = $('#sheet')
  const sound = new Sound(),
    prefs = { ...optionsDefault, ...saves.settings() } as typeof optionsDefault
  let remap = '',
    lastScreen = 'title'
  function apply() {
    styleSettings(prefs)
    sound.enabled = prefs.sound
    sound.music = prefs.music
    sound.volume = prefs.volume / 100
    view.low = prefs.low
    view.reduced = prefs.reduced
    view.safe = prefs.safe
    view.resize()
  }
  apply()
  let offline = 'Preparing offline copy…'
  const held = input.held
  let run: Session,
    t: ReturnType<typeof makeTraffic>,
    street: Street,
    screen = '',
    playing = false,
    persistent = saves.persistent
  const dispatch = new Worker(new URL('./jobs/dispatch.worker.ts', import.meta.url), { type: 'module' })
  const events = new Events()
  let setup = defaults()
  let generation = 0,
    pending = false,
    selected = 0,
    ring = '',
    ringEnd = 0
  let ui = 0,
    saveIn = SAVE.everyS,
    cooldown = 0,
    flash = '',
    until = 0
  function start(data?: Session | null, seed = newSeed()) {
    generation++
    pending = false
    ring = ''
    selected = 0
    cooldown = gate = until = 0
    ramp = false
    flash = ''
    events.alert = ''
    events.water = events.block = false
    run = data?.board
      ? data
      : newSession(
          { seed, season: setup.season, driver: setup.driver, at: c.hospitals[setup.park] },
          prefs.slow,
          setup.park,
        )
    run.arcs ??= []
    run.path ??= []
    run.logs ??= []
    run.offerAfter = 0
    run.offerEnd = 0
    run.suggestion = null
    run.progressM ??= 0
    const pose = run.pose || spawn(c, run.at)
    Object.assign(
      v,
      run.safePose && c.open(pose.x, pose.z, pose.level) < -DRIVE.radiusM ? run.safePose : pose,
    )
    Object.assign(prev, v)
    t = makeTraffic(c, run)
    if (data?.traffic) t.load(data.traffic)
    else t.settle(run.t)
    events.minute(t)
    street = new Street(world, t)
    view.ox = Infinity
    view.x = v.x
    view.z = v.z
    playing = true
    show('')
    if (run.receipt) show('receipt')
    if (run.doctor) show('doctor')
    if (ready) save()
  }
  function save() {
    if (playing && !run.over) {
      persistent = saves.saveRun({ ...run, pose: v, traffic: t.save() }) && saves.persistent
      saveIn = SAVE.everyS
    }
  }
  function pop(text: string, duration = 1.5) {
    flash = text
    until = street.age + duration
    ui = 0
  }
  function finish(reason: string) {
    playing = false
    run.over = { place: reason }
    saves.addRun({ ...summary(run, Date.now()), park: run.park ?? 4, slow: !!run.slow })
    saves.clearRun()
    show('over')
  }
  function show(name: string) {
    screen = name
    ui = 0
    held.clear()
    sheet.innerHTML = ''
    $('#hud').hidden = !!name
    sheet.className = name
    if (name) sound.quiet()
    if (name === 'settings') {
      sheet.innerHTML = settingsPage(prefs, remap)
      const vol = $<HTMLInputElement>('#volume')
      if (vol)
        vol.oninput = () => {
          prefs.volume = Number(vol.value)
          apply()
          saves.saveSettings(prefs)
        }
    }
    if (name === 'credits') sheet.innerHTML = creditsPage()
    if (name === 'setup') sheet.innerHTML = setupPage(c, setup)
    if (name === 'title') {
      playing = false
      sheet.innerHTML = titleScreen(saves.loadRun(), persistent)
    }
    if (name === 'pause') {
      save()
      sheet.innerHTML = box(
        'Paused',
        title(clock(run.t) + ' · ' + run.marks + ' marks') +
          '<span id="offline" class="t-body teal" role="status">' +
          offline +
          '</span>' +
          button('back', 'Resume', 'mustard') +
          button('map', 'City map') +
          button('settings', 'Settings') +
          button('share', 'Save PNG') +
          button('export', 'Export') +
          button('title', 'Save and quit'),
      )
    }
    if (name === 'history') sheet.innerHTML = history(saves.runs())
    if (name === 'roads') roads()
    if (name === 'triage') triage()
    if (name === 'garage') sheet.innerHTML = garageCard(run)
    if (name === 'stall') sheet.innerHTML = stallCard(run)
    if (name === 'board') board()
    if (name === 'doors') doors()
    if (name === 'receipt') receipt()
    if (name === 'doctor')
      sheet.innerHTML = box(
        'A doctor takes over',
        body(run.doctor + ' is with the doctor now.') +
          title(run.marks + ' marks left') +
          button('continue', 'Continue', 'mustard'),
      )
    if (name === 'map') mapPage(c, t, v, playing && !run.aboard.length && !run.taken, run.arcs)
    if (name === 'over') ended(c, v, run)
  }
  function action(key: string): void {
    const [cmd, val] = key.split(':'),
      i = Number(val)
    if (cmd === 'settings') {
      lastScreen = screen
      remap = ''
      show('settings')
      return
    }
    if (cmd === 'credits') {
      show('credits')
      return
    }
    if (cmd === 'share') {
      void share(c, v, run)
      return
    }
    if (screen === 'settings') {
      if (cmd === 'done' || cmd === 'pause' || cmd === 'title') {
        show(lastScreen)
        return
      }
      if (cmd === 'opt') {
        const key = val as keyof typeof prefs
        if (typeof prefs[key] === 'boolean') Object.assign(prefs, { [key]: !prefs[key] })
      }
      if (cmd === 'remap') remap = remap ? '' : 'list'
      if (cmd === 'key') remap = val
      if (cmd === 'reset') prefs.keys = {}
      apply()
      saves.saveSettings(prefs)
      show('settings')
      return
    }
    if (cmd === 'new') {
      setup = defaults()
      show('setup')
      return
    }
    if (cmd === 'replay') {
      const past = saves.runs()[i]
      setup = {
        ...defaults(),
        seed: String(past.seed).slice(0, 36),
        season: SEASONS.includes(past.season) ? past.season : 'winter',
        park: c.hospitals[past.park] ? Number(past.park) : 4,
      }
      return show('setup')
    }
    if (screen === 'setup') {
      setup.seed =
        $<HTMLInputElement>('#seed')
          .value.trim()
          .replace(/[^\p{L}\p{N}\p{M} _-]/gu, '') || newSeed()
      setup.park = Number($<HTMLSelectElement>('#park').value)
      if (cmd === 'seed') setup.seed = newSeed()
      if (cmd === 'driver') setup.driver = i ? 'rima' : 'rahim'
      if (cmd === 'season') setup.season = SEASONS[i]
      if (cmd === 'begin') {
        start(null, setup.seed)
        return
      }
      if (cmd !== 'title') return show('setup')
    }
    if (cmd === 'resume') return start(saves.loadRun())
    if (cmd === 'title' || cmd === 'history') return show(cmd)
    if (cmd === 'back')
      return show(playing ? (run.receipt ? 'receipt' : run.doctor ? 'doctor' : '') : 'title')
    if (cmd === 'map' && (run.doctor || run.receipt) && playing) return
    if (cmd === 'map') return show(screen === 'map' ? (playing ? '' : 'title') : 'map')
    if (cmd === 'pause' && playing) return screen ? action('back') : show('pause')
    if (cmd === 'export') {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([saves.exportAll()], { type: 'text/plain' }))
      a.download = 'make-way-dhaka.txt'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      return
    }
    if (cmd === 'import') {
      const f = $<HTMLInputElement>('#importFile')
      f.onchange = async () => {
        const file = f.files?.[0]
        if (!file) return
        const result = saves.importAll(await file.text())
        show('history')
        $('#importNote').textContent = result.ok ? result.added + ' shifts added' : 'Could not read this save'
      }
      f.click()
      return
    }
    if (cmd === 'person') {
      const call = active()
      if (!call) return
      const ids: string[] = run.chosen || [],
        p = call.people[i]
      if (ids.includes(p.id)) run.chosen = ids.filter((id) => id !== p.id)
      else if (canTake(call, p)) run.chosen = [...ids, p.id]
      triage()
      return
    }
    if (cmd === 'carry') {
      const call = active()
      if (call && run.chosen?.length) {
        beginLoad(call)
        show('')
      }
      return
    }
    if (cmd === 'engine') {
      run.engineOff = !run.engineOff
      pop(run.engineOff ? 'Engine off' : 'Engine on')
      return
    }
    if (cmd === 'bottle' && !run.needs.fuel) {
      pop(act.buy(run, 'fuelCan') ? 'Petrol added' : 'Tk 260 needed')
      save()
      return
    }
    if (cmd === 'garage' || cmd === 'stall') {
      const stop = stopAt(world, v)
      if (
        Math.abs(v.speed) < STOP.stopMps &&
        (cmd === 'garage'
          ? stop === 'hospital' && !run.aboard.length
          : stop === 'tea' || stop === 'coconut' || stop === 'hospital')
      )
        show(cmd)
      return
    }
    if (cmd === 'van' || cmd === 'buy') {
      const old = screen
      if (val === 'meal' && run.money >= PRICE.meal) {
        run.work = { kind: 'meal', left: STOP.mealS }
        show('')
        return
      }
      const ok =
        cmd === 'van'
          ? act.drive(run, val as keyof typeof VANS)
          : !run.upgrades.includes(val) && act.buy(run, val)
      if (ok) {
        save()
        show(old)
      } else {
        const n = $('#shopNote')
        if (n) n.textContent = 'Not enough taka'
      }
      return
    }
    if (cmd === 'pump') {
      let best = Infinity,
        target = c.pumps[0]
      for (const h of c.pumps) {
        const d = Math.hypot(h.x - v.x, h.z - v.z)
        if (d < best) {
          best = d
          target = h
        }
      }
      if (!run.aboard.length && !run.taken) plan(target)
      return
    }
    if (cmd === 'roads') {
      if (run.suggestion) {
        run.arcs = run.suggestion.arcs
        run.eta = run.suggestion.bestMin
        run.incident = null
        run.suggestion = null
        run.stats.reroutes++
        pop('New road selected')
        save()
        return
      }
      if (run.dest) show('roads')
      return
    }
    if (cmd === 'stay') {
      run.suggestion = null
      return
    }
    if (cmd === 'route' && choices[i]) {
      const q = choices[i]
      run.arcs = q.arcs
      run.expected = run.eta = q.nowS * CLOCK.minPerS
      run.sent = run.t
      if (run.aboard[0]?.escort && !run.escort) {
        run.escort = { until: run.t + 35, arcs: q.arcs }
        t.hold(
          q.arcs.map((d) => d >> 1),
          run.escort.until,
        )
        street.clearRoads(q.arcs)
        pop('Green corridor · 35 min', 4)
      }
      run.incident = incident(c, run.seed, ++run.trips, q.arcs, run.t, run.season, heatAt(run.n))
      run.planM = q.m
      run.progressM = 0
      run.suggestion = null
      show('')
      save()
      return
    }
    if (cmd === 'ramp') {
      v.up = !v.up
      return
    }
    if (['doctor', 'receipt'].includes(screen) && ['board', 'map', 'doors'].includes(cmd)) return
    if (cmd === 'board' && (run.loading || run.work || screen === 'settings')) return
    if (cmd === 'board') return show(screen === 'board' ? '' : 'board')
    if (cmd === 'continue') {
      if (run.receipt && run.queueEnd > run.t) return
      if (run.over) return finish(run.over.place)
      run.receipt = null
      run.doctor = null
      nextDoor()
      save()
      return
    }
    if (cmd === 'select') {
      selected = i
      board()
      return
    }
    if (cmd === 'pass' || cmd === 'take') {
      const call: Call = run.board[selected]
      if (!call) return
      ring = ''
      if (cmd === 'pass') {
        act.passOn(run, call.id)
        if (!run.taken && !run.aboard.length) clearPlan()
        board()
        save()
        return
      }
      if (run.aboard.length || run.loading) return
      run.chosen = null
      act.take(run, call.id)
      plan({ ...call.pick, name: call.area })
      show('roads')
      save()
      return
    }
    if (cmd === 'wait') {
      ring = ''
      return
    }
    if (cmd === 'answer') {
      selected = Math.max(
        0,
        run.board.findIndex((q: Call) => q.id === ring),
      )
      show('board')
      return
    }
    if (cmd === 'doors' && run.aboard.length) return show('doors')
    if (cmd === 'oxygen') {
      pop(act.oxygen(run) ? 'Oxygen on' : 'Oxygen unavailable')
      return
    }
    if (cmd === 'door') {
      plan(c.hospitals[i])
      show('roads')
      save()
      return
    }
    if (cmd === 'race') {
      if (!playing || run.aboard.length || run.taken) {
        const way = c.way(v, c.hospitals[i], (d) => t.seconds(d))
        mapPage(c, t, v, false, way?.arcs || [], i)
        return
      }
      plan(c.hospitals[i])
      show('')
      save()
    }
    if (!playing) return
    if (cmd === 'siren') run.siren = !run.siren
  }
  document.addEventListener('click', (e) => {
    sound.wake()
    const el = e.target as Element,
      k = el.closest<HTMLElement>('[data-act]')?.dataset.act
    if (k) action(k)
    else if (el.closest('[data-name="Helm"],[data-name="Meters"]')) action('engine')
    else if (el.closest('[data-name="Place sign"]')) action('board')
    else if (el.closest('[data-name="Trip"]')) action('roads')
    else if (el.closest('[data-name="Chart window"]')) action('map')
  })
  const keyCode = (physical: string) =>
    Object.keys(prefs.keys).find((k) => prefs.keys[k] === physical) || (prefs.keys[physical] ? '' : physical)
  addEventListener('keydown', (e) => {
    sound.wake()
    if (screen === 'settings' && remap && remap !== 'list') {
      e.preventDefault()
      if (e.code !== 'Escape') {
        const other = keyCode(e.code)
        if (other && other !== remap) prefs.keys[other] = prefs.keys[remap] || remap
        prefs.keys[remap] = e.code
        saves.saveSettings(prefs)
      }
      remap = 'list'
      show('settings')
      return
    }
    const code = keyCode(e.code)
    if ((e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) && code !== 'Escape')
      return
    if (code === 'Space' && !screen) e.preventDefault()
    held.add(code)
    if (e.repeat) return
    if (code === 'Escape') action(!playing ? 'title' : 'pause')
    if (code === 'Enter' && document.activeElement?.tagName !== 'BUTTON')
      sheet.querySelector<HTMLButtonElement>('.p-mustard,.p-pick')?.click()
    if (playing && code === 'Tab' && (!screen || screen === 'board')) {
      e.preventDefault()
      action('board')
    }
    if (screen === 'board' && code === 'KeyX') action('pass')
    if (screen === 'board' && /^Digit[1-4]$/.test(code)) action('select:' + (Number(e.key) - 1))
    if (!screen && code === 'KeyB') action('bottle')
    if (!screen && code === 'KeyQ') action('engine')
    if (!screen && code === 'KeyG') action('garage')
    if (!screen && code === 'KeyC') action('stall')
    if (!screen && code === 'KeyO') action('oxygen')
    if (!screen && code === 'KeyR') action('roads')
    if (!screen && code === 'KeyF') action('stay')
    if (!screen && code === 'KeyU') action('ramp')
    if (screen === 'roads' && code === 'KeyD') action('doors')
    if (screen === 'roads' && /^Digit[1-3]$/.test(code)) action('route:' + (Number(e.key) - 1))
    if (code === 'KeyM' && playing) action('map')
    if (!screen && code === 'KeyH') action('siren')
  })
  addEventListener('keyup', (e) => held.delete(keyCode(e.code)))
  addEventListener('blur', () => held.clear())
  addEventListener('pagehide', save)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && playing) {
      save()
      show('pause')
    }
  })
  function clearPlan() {
    run.suggestion = null
    run.incident = null
    run.dest = null
    run.arcs = []
    run.eta = 0
  }
  function plan(dest: Destination) {
    const route = c.way(v, dest, (d) => t.seconds(d, { aboard: rightOfWay(run), siren: siren(run) }))
    if (!route) {
      pop('No road found')
      return
    }
    clearPlan()
    run.planM = route.m
    run.progressM = 0
    run.dest = dest
    run.arcs = route.arcs
    run.sent = run.t
    run.eta = run.expected = route.s * CLOCK.minPerS
  }
  function distance() {
    if (!run.dest) return Infinity
    const q = c.point(run.dest.edge, run.dest.at)
    return Math.hypot(v.x - q.x, v.z - q.z)
  }
  function logTrip() {
    run.logs.push({ now: run.expected, actual: run.t - run.sent })
    if (run.logs.length > 50) run.logs.shift()
  }
  let choices: Route[] = [],
    gate = 0,
    ramp = false
  function who() {
    return { aboard: rightOfWay(run), siren: siren(run) }
  }
  function roads() {
    if (!run.dest) return show('')
    choices = options(c, t, v, run.dest, who())
    const radio = run.upgrades.includes('radio')
    sheet.innerHTML =
      '<div class="atlas"><div class="geo"><canvas width="420" height="396"></canvas><span class="t-body">© OpenStreetMap</span></div><div class="side col g12"><div class="row sp"><h2 class="t-head">Roads</h2>' +
      button('back', 'Back') +
      '</div>' +
      title(run.dest.name, 'must') +
      choices
        .map(
          (r, i) =>
            '<button class="callback col g6 p-' +
            (i ? 'line' : 'pick') +
            '" data-act="route:' +
            i +
            '">' +
            title(i + 1 + ' · ' + r.via.join(' / ')) +
            body(
              (r.m / 500).toFixed(1) +
                ' km · ' +
                r.nowMin +
                ' min now' +
                (radio ? ' · ' + r.likelyMin + ' likely' : '') +
                (r.toll ? ' · Toll Tk ' + PRICE.toll : ''),
            ) +
            ahead(trafficBar(t, r.arcs, 22)) +
            body(r.worst ? r.worst.name + ' · ' + r.worst.level + ' · ' + r.worst.way : 'Clear') +
            '</button>',
        )
        .join('') +
      (run.aboard.length && !run.aboard[0].home ? button('doors', 'Other hospitals') : '') +
      body('Taller blocks mean heavier traffic. A mark above means filling, below means clearing.', 'mut') +
      '</div></div>'
    const p = c.point(run.dest.edge, run.dest.at),
      canvas = $<HTMLCanvasElement>('.geo canvas')
    const scale = Math.max(3, Math.abs(p.x - v.x) / 300, Math.abs(p.z - v.z) / 300),
      cx = (p.x + v.x) / 2,
      cz = (p.z + v.z) / 2
    const preview = (i: number) => {
      chart(canvas, c, v, scale, cx, cz, undefined, undefined, choices[i]?.arcs)
      const g = canvas.getContext('2d')!
      for (const a of [v, p]) {
        g.fillStyle = a === v ? 'white' : '#86C5AE'
        g.fillRect((a.x - cx) / scale + 206, (a.z - cz) / scale + 194, 8, 8)
      }
    }
    preview(0)
    sheet
      .querySelectorAll('.callback')
      .forEach((el, i) => el.addEventListener('pointerenter', () => preview(i)))
  }
  function roadTick() {
    const nearest = c.nearest(v.x, v.z, 1)
    ramp = !v.level && !!nearest && nearest.d < 32 && c.deckY(nearest.edge, nearest.s) < 2
    gate = 0
    for (const g of c.rails.gates)
      if (v.edge === g.edge && Math.abs(v.at - g.at) < 48) {
        gate = gateDown(g, run.t, run.seed)
        if (gate && Math.abs(v.at - g.at) < 10.5) {
          const p = c.point(v.edge, v.at)
          if ((g.at - v.at) * v.speed * (p.dx * Math.sin(v.angle) + p.dz * Math.cos(v.angle)) > 0) v.speed = 0
        }
      }
    if (run.escort && run.t > run.escort.until) run.escort = null
    if (!run.dest) return
    if (run.arcs.length > 1 && run.arcs[1] >> 1 === v.edge && run.arcs[0] >> 1 !== v.edge) run.arcs.shift()
    run.progressM += Math.abs(v.speed) * DRIVE.stepS
    if (run.incident && run.progressM >= run.planM * run.incident.atShare) {
      const ev = t.add(run.incident.event)
      run.incident = null
      run.lastEvent = ev
      pop('Road blocked near ' + ev.area + ' until ' + clock(ev.t1), 4)
    }
    if (run.suggestion && street.age >= run.offerEnd) run.suggestion = null
  }
  function replan() {
    if (!run.dest) return
    const result = recheck(c, t, run, v, run.dest, who())
    if (!result) return
    const index = run.arcs.findIndex((d: number) => d >> 1 === v.edge)
    if (index > 0) run.arcs = run.arcs.slice(index)
    run.eta = result.offRoute ? result.bestMin : timeOf(c, t, run.arcs, v, run.dest, who()) * CLOCK.minPerS
    if (result.ask && street.age >= (run.offerAfter || 0) && distance() > 60) {
      let before = 0
      for (let j = 0; j < result.arcs.length && result.arcs[j] === run.arcs[j]; j++) {
        const d = result.arcs[j],
          m = c.E[d >> 1].m
        before += j ? m : d & 1 ? v.at : m - v.at
      }
      if (result.offRoute || before >= 60) {
        run.suggestion = result
        run.offerAfter = street.age + 20
        run.offerEnd = street.age + 9
      }
    }
  }
  function board() {
    const calls: Call[] = run.board
    selected = Math.max(0, Math.min(selected, calls.length - 1))
    const pick = calls[selected],
      spare = pick ? ifFirst(c, t, calls, pick.id, v, run.t, run.seed) : {}
    const rows = calls
      .map((q, i) => {
        const txt = textOf(q, c),
          mins = Math.ceil(q.hold + q.t - run.t),
          left = spare[q.id]
        return (
          '<button class="callback row g12 p-' +
          (i === selected ? 'pick' : 'line') +
          '" data-act="select:' +
          i +
          '">' +
          title(i + 1) +
          tri(q.triage, 56) +
          face(q.people[0].sex === 'f' ? 'woman_sari' : 'man_shirt', 'slot') +
          '<span class="col">' +
          title(txt.title) +
          body(txt.who + ' · ' + q.area) +
          body(
            left < 0 ? 'Too late after this one' : left + ' min to spare' + (i === selected ? '' : ' after'),
            left < 0 ? 'red' : 'teal',
          ) +
          '</span><span class="col">' +
          title(Math.max(0, mins) + ' min') +
          body(q.goMin + ' there') +
          '</span></button>'
        )
      })
      .join('')
    const txt = pick ? textOf(pick, c) : null
    sheet.innerHTML =
      '<div class="atlas"><div class="geo"><canvas width="420" height="396"></canvas><span class="t-body">© OpenStreetMap</span></div><div class="side col g8"><div class="row sp"><h2 class="t-big">Calls</h2>' +
      title(clock(run.t), 'must') +
      button('back', 'Back') +
      '</div>' +
      rows +
      (txt
        ? body([txt.where, txt.line, txt.note, ...txt.twists].join(' · '), 'mut') +
          '<div class="row g8">' +
          (run.aboard.length
            ? run.aboard[0].home
              ? button('back', 'Drive home', 'mustard')
              : button('doors', 'Hospital doors', 'mustard')
            : button('take', 'Go to ' + (pick.people[0].name || pick.area), 'mustard')) +
          button('pass', 'Pass on') +
          '</div>'
        : title('No calls waiting')) +
      '</div></div>'
    const canvas = $<HTMLCanvasElement>('.geo canvas'),
      g = canvas.getContext('2d')!
    const scale = Math.max(
      4,
      ...calls.map((q) => Math.max(Math.abs(q.pick.x - v.x), Math.abs(q.pick.z - v.z)) / 180),
    )
    chart(canvas, c, v, scale)
    g.fillStyle = 'white'
    g.fillRect(206, 194, 8, 8)
    calls.forEach((q, i) => {
      const x = (q.pick.x - v.x) / scale + 210,
        z = (q.pick.z - v.z) / scale + 198
      g.fillStyle = i === selected ? '#F0B32E' : '#F1EDDD'
      g.fillRect(x - 8, z - 8, 16, 16)
      g.fillStyle = '#0E2A2E'
      g.font = '18.667px "Jersey 10"'
      g.fillText(String(i + 1), x, z + 5)
    })
  }
  function hospitalChoices(p: Patient) {
    const mode = who()
    return (p.to || doorsFor(c, p.care))
      .map((d) => {
        const i = c.hospitals.findIndex((h) => h.id === d.id),
          h = c.hospitals[i]
        const open = p.escort || p.cond === 'blood' || bedFree(c, h, run.t, run.seed)
        const way = c.way(v, h, (d) => t.seconds(d, mode))
        const minutes = way ? Math.ceil(way.s * CLOCK.minPerS) : Infinity
        const queue = doorQueue(h, run.t, run.seed) + (run.twists?.includes('queue') ? STOP.extraQueueMin : 0)
        return {
          i,
          h,
          open,
          fit: d.fit,
          km: way ? (way.m / 500).toFixed(1) : '',
          minutes,
          queue,
          cost: minutes + queue + (d.fit === 'right' ? 0 : STOP.generalMin),
        }
      })
      .filter((d) => isFinite(d.minutes))
      .sort((a, b) => Number(b.open) - Number(a.open) || a.cost - b.cost)
  }
  function doors() {
    const p: Patient = run.aboard[0]
    if (!p || p.home) return show('')
    const links = hospitalChoices(p),
      scroll = $('.doors .card')?.scrollTop || 0
    sheet.innerHTML = box(
      'Hospital doors',
      title(p.name || 'Blood delivery') +
        vital(vitalAt(p, run.t), minutesLeft(p, run.t)) +
        links
          .map(({ i, h, open, fit, km, minutes, queue }, idx) => {
            const detail = fit === 'right' ? 'Right care' : 'General care'
            return (
              '<div class="col g4">' +
              button('door:' + i, h.name, open ? (idx ? 'teal' : 'mustard') : 'ink') +
              body(
                detail +
                  ' · ' +
                  km +
                  ' km · ' +
                  minutes +
                  ' min · ' +
                  (open
                    ? queue + ' min queue'
                    : 'No bed until ' + clock((Math.floor(run.t / 120) + 1) * 120)),
              ) +
              '</div>'
            )
          })
          .join('') +
        button('back', 'Back'),
    )
    $('.doors .card').scrollTop = scroll
  }
  function nextDoor() {
    clearPlan()
    const p: Patient = run.aboard[0]
    show('')
    if (!p) return
    if (p.home) {
      plan({ ...p.home, name: p.home.area })
      show('roads')
      return
    }
    const door = hospitalChoices(p)[0]
    if (door) plan(door.h)
    show('doors')
  }
  function receipt() {
    const r = run.receipt!,
      wait = Math.ceil(run.queueEnd - run.t)
    sheet.innerHTML = box(
      r.name || 'Delivery',
      title(r.state + ' · ' + r.minutes + ' min') +
        body(r.fit + ' door · ' + (r.smooth ? 'Smooth ride' : 'Handed over')) +
        title('+' + r.points + ' points · Tk ' + r.pay, 'teal') +
        body('Balance Tk ' + run.money) +
        (wait > 0 ? title('In line · ' + wait + ' min') : button('continue', 'Continue', 'mustard')),
    )
  }
  function active(): Call | undefined {
    return run.board.find((q: Call) => q.id === run.taken)
  }
  function canTake(call: Call, p: Patient) {
    const group = call.people.filter((q) => run.chosen?.includes(q.id) || q === p)
    return group.length <= run.seats + 1 && group.filter((q) => !q.sit).length <= 1
  }
  function triage() {
    const call = active()
    if (!call) return show('')
    const n = run.chosen?.length || 0
    sheet.innerHTML = box(
      'Room for ' + (run.seats + 1),
      body(
        textOf(call, c).title +
          ' · One stretcher, ' +
          run.seats +
          ' seated. Another ambulance takes the rest in 45 minutes.',
      ) +
        call.people
          .map((p, i) => {
            const on = run.chosen?.includes(p.id)
            return (
              '<div class="col g4">' +
              button(
                'person:' + i,
                (on ? 'Selected · ' : '') + p.name + ' · ' + CONDITION_TEXT[p.cond].title,
                on ? 'mint' : 'ink',
              ) +
              body(
                minutesLeft(p, run.t) +
                  ' min left · ' +
                  (p.sit ? 'Can sit' : 'Stretcher') +
                  (on || canTake(call, p) ? '' : ' · No room'),
              ) +
              '</div>'
            )
          })
          .join('') +
        (n ? button('carry', 'Load ' + n, 'mustard') : '') +
        button('back', 'Back'),
    )
  }
  function beginLoad(call: Call) {
    run.loading = { left: dwellOf(run, call) / CLOCK.minPerS }
    run.twists = call.twists
    logTrip()
    save()
  }
  function service(dt: number) {
    const d = distance()
    if (run.loading) {
      run.loading.left -= dt
      if (run.loading.left <= 0) {
        if (run.taken) act.load(run, run.taken, run.chosen || null)
        run.chosen = null
        run.loading = null
        nextDoor()
        save()
      }
      return
    }
    if (d > STOP.bayM) run.fullDoor = null
    if (d > 24 || v.level || Math.abs(v.speed) > STOP.stopMps) return
    const call = run.board.find((q: Call) => q.id === run.taken),
      p: Patient = run.aboard[0]
    if (call && d < STOP.pickupM && held.has('KeyE')) {
      if (call.scene) show('triage')
      else beginLoad(call)
    } else if (!call && d < STOP.bayM) {
      if (!p) {
        clearPlan()
        return
      }
      const h = run.dest as Place
      if (!p.home && !p.escort && p.cond !== 'blood' && !bedFree(c, h, run.t, run.seed)) {
        if (run.fullDoor !== h.id) {
          run.fullDoor = h.id
          show('doors')
        }
        return
      }
      logTrip()
      run.receipt = act.deliver(
        run,
        p.id,
        p.home || p.escort || p.cond === 'blood' || h.care.includes(p.care) ? 'right' : 'general',
      )
      run.queueEnd =
        run.t +
        (p.home
          ? 1
          : doorQueue(h, run.t, run.seed) + (run.twists?.includes('queue') ? STOP.extraQueueMin : 0))
      clearPlan()
      show('receipt')
      save()
    }
  }
  dispatch.onmessage = ({ data }) => {
    if (data.generation !== generation) return
    pending = false
    if (!playing || data.n !== run.n) return
    const changes = act.tick(run, c, t, null, () => data.call)
    for (const ev of changes)
      if (ev.type === 'ring' && 'call' in ev) {
        sound.ring()
        ring = ev.call!.id
        ringEnd = street.age + 9
      }
    if (screen === 'board') {
      const y = $('.side').scrollTop
      board()
      $('.side').scrollTop = y
    }
    save()
  }
  function minute() {
    if (v.inside > DRIVE.radiusM && cooldown <= 0 && !events.block && !events.water && !gate)
      run.safePose = { ...v, speed: 0 }
    run.path.push([Math.round(v.x), Math.round(v.z)])
    if (run.path.length > 3000) run.path.shift()
    if (run.dest) replan()
    if (screen === 'roads') {
      const y = $('.side').scrollTop
      roads()
      if ($('.side')) $('.side').scrollTop = y
    }
    const due = run.nextCallAt
    run.nextCallAt = Infinity
    const changes = act.tick(run, c, t)
    run.nextCallAt = due
    for (const ev of changes)
      if (ev.type === 'handover' && 'person' in ev) {
        const who = ev.person!
        act.handover(run, who.id, roadName(c, v.edge))
        run.doctor = who.name
        clearPlan()
        show('doctor')
        save()
        break
      }
    if (!pending && run.t >= due && !run.over) {
      pending = true
      dispatch.postMessage({
        generation,
        base: new URL('./world/', document.baseURI).href,
        run: { ...run, traffic: undefined, path: undefined },
        traffic: t.save(),
      })
    }
    if (screen === 'board') {
      const y = $('.side').scrollTop
      board()
      $('.side').scrollTop = y
    }
    if (screen === 'receipt') receipt()
    if (screen === 'doors') doors()
    if (screen === 'triage') triage()
  }
  function bump(b: Bump, tyre = 0) {
    if (tyre && hash(v.edge, Math.round(v.at), run.n) < tyre) act.puncture(run, tyre > 0.3)
    if (cooldown > 0) return
    cooldown = FLOW.graceS
    act.jolt(run, b)
    if (prefs.shake && b === 'crash') view.shake = 0.32
    pop(b === 'crash' ? 'Crash · ' + run.marks + ' marks left' : b)
  }
  function near(gap: number) {
    const pts = act.near(run, 1 - gap)
    pop('+' + pts + ' Close pass')
  }
  function scare() {
    run.streak = 1
    pop('Slow down for people')
  }
  const pressed = (a: string, b: string) => Number(held.has(a) || held.has(b))
  function tick() {
    const dt = DRIVE.stepS
    run.t += dt * CLOCK.minPerS * (run.slow ? 2 / 3 : 1)
    cooldown -= dt
    saveIn -= dt
    if (run.t >= t.S.t + 1) {
      t.step()
      events.minute(t)
      minute()
      if (screen === 'map') {
        const y = $('.side').scrollTop
        show('map')
        $('.side').scrollTop = y
      }
    }
    if (saveIn <= 0) save()
    const fuel = run.needs.fuel
    act.wear(run, 0, dt, { hot: run.season === 'storms' })
    if (run.engineOff) run.needs.fuel = fuel
    if (screen) return
    view.hero = vanOf(run).model
    if (run.work) {
      v.speed = 0
      const message = work(run, dt)
      if (message) {
        pop(message)
        save()
      }
      return
    }
    if (held.has('KeyE') && Math.abs(v.speed) < STOP.stopMps && (!run.taken || distance() >= STOP.pickupM)) {
      const stop = stopAt(world, v)
      if (stop === 'pump' && run.needs.fuel < 0.999)
        run.work = { kind: 'fuel', left: STOP.fillS * (1 - run.needs.fuel) }
      else if (stop === 'patch' && run.leak && run.money >= PRICE.patch)
        run.work = { kind: 'patch', left: STOP.patchS }
      else if (run.leak && run.spares) run.work = { kind: 'spare', left: STOP.spareS }
    }
    events.step(c, v, rightOfWay(run))
    if (run.drowned > 0) {
      run.drowned -= dt
      v.speed = 0
      return
    }
    if (events.water && Math.abs(v.speed) > STOP.floodMps) {
      run.drowned = STOP.restartS
      v.speed = 0
      bump('pothole')
      return
    }
    if (events.block) {
      v.speed = 0
      return
    }
    const handle = act.handling(run)
    if (!run.needs.tyre && Math.abs(v.speed) > 0 && (run.rim = (run.rim || 0) + dt) >= STOP.rimS) {
      run.rim = 0
      bump('pothole')
    }
    const gas = run.engineOff
      ? 0
      : held.has('Space')
        ? -1
        : pressed('KeyS', 'ArrowDown')
          ? -1
          : pressed('KeyW', 'ArrowUp') || Number(input.go) || input.y
    if (gate && Math.abs(v.speed) < 0.1) gate = 0
    if (run.loading || run.receipt || run.doctor) {
      v.speed = 0
      service(dt)
      return
    }
    const toll = c.E[v.edge].c === 1 && v.level
    const dir = c.point(v.edge, v.at),
      wrong =
        !rightOfWay(run) &&
        v.side * (dir.dx * Math.sin(v.angle) + dir.dz * Math.cos(v.angle)) > 0.5 &&
        v.inside > 0
    drive(
      v,
      world,
      gas,
      (pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft') || input.x) + handle.pull,
      bump,
      Math.min(handle.mps ?? Infinity, wrong ? 5 : Infinity),
      handle.turn,
      handle.speed,
    )
    if (!toll && v.level && c.E[v.edge].c === 1) {
      run.money -= PRICE.toll
      pop('Expressway · Tk ' + PRICE.toll)
    }
    street.step(v, run.siren, rightOfWay(run), bump, near, scare, vanOf(run).halfM, siren(run))
    run.at = { edge: v.edge, at: v.at }
    roadTick()
    service(dt)
    act.wear(run, Math.abs(v.speed) * dt, 0)
  }
  function draw(add: Add) {
    if (!run.needs.fuel)
      for (let i = 0; i < 3; i++)
        add(
          ['helper', 'man_lungi', 'worker'][i],
          v.x - Math.sin(v.angle) * 3.4 + Math.cos(v.angle) * (i - 1),
          0.15,
          v.z - Math.cos(v.angle) * 3.4 - Math.sin(v.angle) * (i - 1),
          v.angle,
        )
    if (run.work?.kind === 'spare' || run.work?.kind === 'patch') add('pickup_tyre', v.x + 2, 0.15, v.z)
    street.draw(add)
    events.draw(c, v, add, rightOfWay(run))
    if (run.work) add(run.driver === 'rima' ? 'driver_f' : 'driver_m', v.x + 2, 0.14, v.z, v.angle)
    if (run.doctor) add('doctor', v.x + 2, 0.14, v.z, v.angle)
    train(c, v, run.t, run.seed, add)
    if (run.escort && run.t < run.escort.until) {
      for (const side of [-1, 1])
        add(
          'police_bike',
          v.x + Math.sin(v.angle) * 8 + side * Math.cos(v.angle) * 2,
          0.14 + v.y,
          v.z + Math.cos(v.angle) * 8 - side * Math.sin(v.angle) * 2,
          v.angle,
        )
    }
    if (run.dest) guides(c, t, v, run.arcs, run.dest, add)
    if (run.dest && (run.taken || run.aboard.length)) {
      const p = c.point(run.dest.edge, run.dest.at)
      const call = active()
      if (call?.scene) {
        const model = (
          { bus: 'bus_blue', ghat: 'barrier', site: 'sand_pile', fire: 'truck' } as Record<string, string>
        )[call.scene]
        add(model, p.x - p.dz * 6, 0.12, p.z + p.dx * 6, Math.atan2(p.dx, p.dz))
        for (let j = 0; j < call.people.length; j++)
          add(
            ['man_shirt', 'woman_sari', 'boy', 'man_old', 'worker'][j],
            p.x + p.dx * (j - 2) * 2 + p.dz * 5,
            0.14,
            p.z + p.dz * (j - 2) * 2 - p.dx * 5,
            v.angle,
          )
        add('paramedic', p.x + 2, 0.14, p.z + 1)
      }
      add(call?.cargo ? 'pickup_blood' : run.taken ? 'helper' : 'nurse', p.x, 0.14, p.z, street.age * 0.5)
      if (run.loading) add('stretcher', p.x + 2, 0.14, p.z, v.angle)
    }
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1
      U.uLamp.value[i].set(
        v.x + s * Math.cos(v.angle),
        v.z - s * Math.sin(v.angle),
        run.siren && !prefs.reduced ? 8 : 0,
        Math.floor(street.age * 2) % 2 === i ? 0.8 : 0.05,
      )
      U.uLampC.value[i].set(i ? '#396eef' : '#ed3e26')
    }
  }
  function update() {
    const people: Patient[] = run.aboard,
      p = people[0],
      q = run.board.find((x: Call) => x.id === ring),
      loading = run.loading
    hud(
      c,
      v,
      clock(run.t),
      run.score,
      +run.streak.toFixed(1),
      [run.needs.fuel, run.needs.water, run.needs.food, run.needs.tyre],
      run.engineOff ? 'Engine off' : (run.siren ? 'Siren · ' : '') + run.marks + ' · Tk ' + run.money,
      [
        ['Tab', 'Calls'],
        ['H', 'Siren'],
        ['M', 'Map'],
        ...(p ? [['O', 'Air']] : []),
        ...(run.dest ? [['R', 'Roads']] : []),
        ['Esc', 'Pause'],
      ],
      run.arcs,
      run.board.map((b: Call) => [b.triage, Math.max(0, Math.ceil(b.hold - run.t + b.t))]),
    )
    sound.update(
      p?.triage === 'red' ? 2 : t.q[v.edge * 2] > 0.9 ? 1 : view.night > 0.45 ? 3 : 0,
      run.siren,
      view.rain.visible,
      gate > 0,
      t.q[v.edge * 2] > 0.75,
    )
    $('#touch [data-act="siren"]').className = 'btn ' + (run.siren ? 'p-teal' : 'p-ink')
    $('#air').hidden = !p
    $('#air').textContent = 'Air ' + run.oxygen
    const dist = distance()
    const warning = street.warning
    if (warning !== lastWarning) {
      $('#warning').textContent = warning
      lastWarning = warning
    }
    const tripHtml = run.dest
      ? trip({
          min: Math.max(0, Math.round(run.eta || 0)),
          title: run.dest.name,
          line:
            run.escort && run.escort.until > run.t
              ? 'Green corridor · ' + Math.ceil(run.escort.until - run.t) + ' min'
              : loading
                ? 'Loading · ' + Math.ceil(loading.left) + ' s'
                : (run.taken ? 'Pickup · ' : '') + Math.round(dist * 2) + ' m away',
          ahead: trafficBar(t, run.arcs, phone() ? 12 : 20),
          vital: p ? [vitalAt(p, run.t), minutesLeft(p, run.t)] : null,
        })
      : ''
    if (lastTrip !== tripHtml) {
      $('#trip').innerHTML = tripHtml
      lastTrip = tripHtml
    }
    const sug = run.suggestion,
      stop = serviceCard(world, v, run)
    const prompt = gate
      ? chip('red', title('Rail gate · ' + Math.ceil(gate) + ' min'))
      : sug
        ? panel(
            'paper',
            [4, 8],
            title(sug.offRoute ? 'Off route' : 'Save ' + sug.gainMin + ' min') +
              button('roads', 'R · Turn', 'mustard') +
              button('stay', 'F · Stay'),
          )
        : ramp
          ? button('ramp', v.up ? 'U · Go up' : 'U · Stay below', 'mustard')
          : loading
            ? chip('ink', title('Loading · ' + Math.ceil(loading.left) + ' s'))
            : run.fullDoor && run.dest?.id === run.fullDoor
              ? button('doors', 'No bed · Change hospital', 'mustard')
              : run.dest && dist < 24 && (run.taken || p)
                ? chip(
                    'ink',
                    title(run.taken ? 'Stop and hold E' : 'Stop at the door') +
                      (run.taken ? button('hold', 'Load', 'mustard') : ''),
                  )
                : run.drowned > 0
                  ? chip('red', title('Restart · ' + Math.ceil(run.drowned) + ' s'))
                  : events.alert
                    ? chip(events.water ? 'red' : 'ink', title(events.alert))
                    : stop && (!q || street.age >= ringEnd || !!run.work)
                      ? stop
                      : until > street.age
                        ? chip('ink', title(flash))
                        : q && street.age < ringEnd
                          ? panel(
                              'paper',
                              [4, 8],
                              tri(q.triage) +
                                title(textOf(q, c).title) +
                                button('answer', 'Calls', 'mustard') +
                                button('wait', 'Wait'),
                            )
                          : ''
    if (lastPrompt !== prompt) {
      $('#prompt').innerHTML = prompt
      lastPrompt = prompt
    }
  }
  let lastPrompt = '',
    lastTrip = '',
    lastWarning = ''
  let ready = false
  bind()
  start()
  ready = true
  show('title')
  addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('[data-act="hold"]')) held.add('KeyE')
  })
  for (const event of ['pointerup', 'pointercancel']) addEventListener(event, () => held.delete('KeyE'))
  $('#touch').insertAdjacentHTML(
    'beforeend',
    '<div class="tapbar row g4">' +
      '<button id="air" class="btn p-ink" data-act="oxygen">Air</button>' +
      button('siren', 'Siren') +
      button('pause', 'Ⅱ') +
      '</div>',
  )
  addEventListener(
    'touchstart',
    (e) => {
      if (
        !screen &&
        e.touches.length === 2 &&
        [...e.touches].every((t) => (t.target as Element).tagName === 'CANVAS')
      )
        show('pause')
    },
    { passive: true },
  )
  const timer = new Timer()
  timer.connect(document)
  let remaining = 0
  let gamepadKeys = 0
  function controller() {
    const pad = navigator.getGamepads?.()[0]
    if (!pad) return
    const actions = [
      'hold',
      'stay',
      'roads',
      'board',
      'engine',
      'oxygen',
      '',
      '',
      'map',
      'pause',
      'siren',
      '',
      'bottle',
      'stall',
    ]
    let mask = 0
    for (let i = 0; i < actions.length; i++)
      if (pad.buttons[i]?.pressed) {
        mask |= 1 << i
        if (!(gamepadKeys & (1 << i))) {
          if (screen && i === 0)
            (document.activeElement instanceof HTMLButtonElement && sheet.contains(document.activeElement)
              ? document.activeElement
              : sheet.querySelector<HTMLButtonElement>('.p-mustard') ||
                sheet.querySelector<HTMLButtonElement>('button')
            )?.click()
          else if (screen && i === 1) action('back')
          else if (screen && (i === 12 || i === 13)) {
            const buttons = Array.from(sheet.querySelectorAll('button'))
            const idx = buttons.indexOf(document.activeElement as HTMLButtonElement)
            buttons[(idx + (i === 12 ? -1 : 1) + buttons.length) % buttons.length]?.focus()
          } else if (screen === 'board' && i === 2) action('pass')
          else if (screen === 'roads' && (i === 4 || i === 5)) action('doors')
          else if (screen === 'receipt' && i === 9 && run.queueEnd <= run.t && !run.aboard.length) {
            action('continue')
            action('garage')
          } else if (!screen && actions[i]) action(actions[i])
        }
      }
    if (mask & 1) held.add('KeyE')
    else if (gamepadKeys & 1) held.delete('KeyE')
    gamepadKeys = mask
    input.x = Math.abs(pad.axes[0]) > 0.1 ? pad.axes[0] : 0
    input.y = (pad.buttons[7]?.value || 0) - (pad.buttons[6]?.value || 0)
  }
  function frame() {
    controller()
    timer.update()
    const dt = Math.min(0.1, timer.getDelta())
    remaining += dt
    while (remaining >= DRIVE.stepS) {
      Object.assign(prev, v)
      if (playing && screen !== 'pause' && screen !== 'settings' && screen !== 'doctor') tick()
      remaining -= DRIVE.stepS
    }
    if (!screen || !view.tile) view.climate(weather(run.season, run.t, t.q[v.edge * 2] > 0.9), run.t, v)
    if (!screen || !view.tile) view.draw(v, prev, remaining / DRIVE.stepS, dt, draw)
    ui -= dt
    if (!screen && ui <= 0) {
      update()
      ui = 0.15
    }
    requestAnimationFrame(frame)
  }
  frame()
  watchOffline((message) => {
    offline = message
    const line = $('#offline')
    if (line) line.textContent = offline
  })
}
boot().catch((e) => {
  console.error(e)
  $('#sheet').innerHTML =
    '<div class="boot t-title">Could not load Dhaka. Enable WebGL 2 and reload the page.</div>'
})
