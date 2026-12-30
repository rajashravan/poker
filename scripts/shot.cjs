// Drives the built app and saves screenshots: `npx vite build && npx electron scripts/shot.cjs <outDir>`
const { app, BrowserWindow } = require('electron')
const path = require('node:path')
const fs = require('node:fs')

const out = process.argv[process.argv.length - 1]
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

app.whenReady().then(async () => {
  fs.mkdirSync(out, { recursive: true })
  const win = new BrowserWindow({ width: 1440, height: 920, show: false, backgroundColor: '#07130e', paintWhenInitiallyHidden: true, webPreferences: { partition: 'shot', backgroundThrottling: false, preload: path.join(__dirname, '..', 'electron', 'preload.cjs') } })
  await win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  const js = (code) => win.webContents.executeJavaScript(code)
  const snap = async (name) => {
    await sleep(900)
    const img = await win.webContents.capturePage()
    fs.writeFileSync(path.join(out, name + '.png'), img.toPNG())
    console.log('saved', name)
  }
  const click = (sel, text) =>
    js(`(() => { const els=[...document.querySelectorAll(${JSON.stringify(sel)})]; const el=els.find(e=>!${JSON.stringify(text || '')}||e.textContent.includes(${JSON.stringify(text || '')})); if(el){el.click();return true} return false })()`)
  const heroTurn = () => js(`!!document.querySelector('.action-row')`)
  const waitTurn = async (ms = 20000) => {
    for (let t = 0; t < ms; t += 250) {
      if (await heroTurn()) return true
      if (await js(`!!document.querySelector('.btn-deal')`)) await click('.btn-deal')
      await sleep(250)
    }
    return false
  }
  const key = (k) => js(`window.dispatchEvent(new KeyboardEvent('keydown',{key:${JSON.stringify(k)}}))`)

  await js('localStorage.clear()')
  await win.reload()
  await sleep(700)
  await snap('1-welcome')
  await click('.btn-deal')
  await waitTurn()
  await snap('2-preflop-coach')

  // Play along with the coach until a decision after the flop.
  for (let i = 0; i < 40; i++) {
    if (await js(`!document.querySelector('.street-label')?.textContent.includes('Flop') && !document.querySelector('.street-label')?.textContent.includes('Turn')`)) {
      // Call or check to see flops.
      await key('c')
      await sleep(400)
      await waitTurn()
      continue
    }
    if (await heroTurn()) break
    await waitTurn()
  }
  await snap('3-postflop-coach')

  await click('.coach-head .switch')
  await sleep(300)
  await snap('4-quiz')
  await key('c')
  await sleep(600)
  await snap('5-feedback')

  // Finish the hand by checking/calling down.
  for (let i = 0; i < 30 && !(await js(`!!document.querySelector('.btn-deal')`)); i++) {
    if (await heroTurn()) await key('c')
    await sleep(700)
  }
  await sleep(800)
  await snap('6-hand-over')

  await click('.icon-btn[title="Starting hands"]')
  await snap('7-starting-hands')
  await key('Escape')
  await click('.icon-btn[title="Hand rankings"]')
  await snap('8-rankings')
  await key('Escape')
  await click('.icon-btn[title="Your progress"]')
  await snap('9-stats')
  await key('Escape')
  await click('.icon-btn[title="Settings"]')
  await snap('10-settings')
  await key('Escape')
  app.quit()
})
