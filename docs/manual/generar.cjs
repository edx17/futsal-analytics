// Arma el PDF del manual: node docs/manual/generar.cjs
// (necesita Playwright con Chromium; las capturas están en img/)
const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright')

const aqui = __dirname
let html = fs.readFileSync(path.join(aqui, 'manual.html'), 'utf8')
html = html
  .replace('<!--CALIB-SVG-->', fs.readFileSync(path.join(aqui, 'img/calibracion.svg'), 'utf8'))
  .replace('<!--CALIB-TABLA-->', fs.readFileSync(path.join(aqui, 'img/calibracion-tabla.html'), 'utf8'))
const tmp = path.join(aqui, '.manual-armado.html')
fs.writeFileSync(tmp, html)

;(async () => {
  const b = await chromium.launch()
  const pg = await b.newPage()
  await pg.goto('file://' + tmp, { waitUntil: 'networkidle' })
  await pg.evaluate(() => document.fonts.ready)
  await pg.pdf({
    path: path.join(aqui, '..', 'Manual_Video_Analytics.pdf'),
    format: 'A4',
    printBackground: true,
    preferCSSPageSize: true,
    displayHeaderFooter: true,
    headerTemplate: '<span></span>',
    footerTemplate: '<div style="width:100%;font:8px sans-serif;color:#888;padding:0 16mm;display:flex;justify-content:space-between"><span>Video Analytics · Manual de uso</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
  })
  await b.close()
  fs.unlinkSync(tmp)
})()
