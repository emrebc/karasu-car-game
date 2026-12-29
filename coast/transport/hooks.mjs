import { inject } from '../../pilot184/hooks.mjs'

export function controls(html) {
  html = inject(
    html,
    'Görüntü kalitesi\n              <div id="quality"',
    `<div class="lightRow"><span>Görüntü <span id="pixels"></span></span>
    <label title="Sürüş sırasında I tuşuyla değiştir"><input type="checkbox" id="bounced" checked> Dolaylı ışık</label></div>
              <div id="quality"`,
  )
  return inject(
    html,
    '</head>',
    `<style>
    .lightRow{display:flex;align-items:center;justify-content:space-between;gap:6px}
    .lightRow label{display:flex;align-items:center;gap:6px;font-size:clamp(10px,1vw,14px);letter-spacing:0;text-transform:none;color:#e3e9ec;cursor:pointer;white-space:nowrap}
    #bounced{width:16px;height:16px;accent-color:var(--gold);cursor:pointer}
    #pixels{font-size:.92em;letter-spacing:0;font-variant-numeric:tabular-nums;color:#f2d295}
    @media(max-height:530px) and (orientation:landscape){.lightRow{flex-direction:column;align-items:start;gap:1px}.lightRow label{font-size:10px}#pixels{display:block}}
    @media(max-width:530px){#menu .controls #quality button{font-size:11px;padding:1px}}
    </style></head>`,
  )
}
export function transport(code, id) {
  if (id.endsWith('/district/terrain.ts')) {
    code = "import { applyLight } from '../coast/transport/index'\n" + code
    code = inject(
      code,
      's.vertexShader = declarations + vs',
      's.vertexShader = declarations + applyLight(s,vs)',
    )
  }
  if (id.endsWith('/src/main.ts')) {
    code = "import { illuminationGrid } from '../coast/transport/index'\n" + code
    code = inject(
      code,
      "const [{ createWorld }] = await Promise.all([import('./world'), loadMaterials(renderer)])",
      "const [{ createWorld }, lightGrid] = await Promise.all([import('./world'), illuminationGrid(renderer), loadMaterials(renderer)])",
    )
    code = inject(code, '  function resize() {', '  let nativePixels = false\n  function resize() {')
    code = inject(
      code,
      'const pixelRatio = renderDensity(',
      `const maxSize = Math.min(renderer.capabilities.maxTextureSize,renderer.getContext().getParameter(renderer.getContext().MAX_RENDERBUFFER_SIZE))
       const pixelRatio = nativePixels ? Math.min(devicePixelRatio,maxSize/innerWidth,maxSize/innerHeight) : renderDensity(`,
    )
    code = inject(
      code,
      '    if (menu.open) ui.full()',
      `    el('pixels').textContent = view.width+' × '+view.height
    if (menu.open) ui.full()`,
    )
    code = inject(
      code,
      "['Otomatik', 'Yüksek', 'Ekonomik'], (n) => {\n    quality = n",
      `['Otomatik', 'Yüksek', 'Ekonomik', 'Doğal'], (n) => {
    nativePixels=n===3
    quality = nativePixels ? 1 : n`,
    )
    code = inject(
      code,
      "    if (e.code === 'KeyC')",
      `    if(e.code==='KeyI'){ notice(lightGrid.toggle()?'Dolaylı ışık açık':'Dolaylı ışık kapalı');pipeline.reset();return }
    if (e.code === 'KeyC')`,
    )
    code = inject(
      code,
      '    renderer.info.reset()',
      `    lightGrid.update(s.x,s.z,car.root.rotation.y,signals.headlights,weather,night,t)
    renderer.info.reset()`,
    )
    code = inject(
      code,
      'inspectDrive: () => ({',
      'inspectDrive: () => ({ lighting:lightGrid.inspect(),nativePixels,',
    )
  }
  if (id.endsWith('/src/film.ts')) {
    code = "import {lightMeter} from '../coast/transport/exposure'\n" + code
    code = inject(
      code,
      'uniform float shutter, rain, bloom;',
      'uniform sampler2D kExposure; uniform float shutter, rain, bloom;',
    )
    code = inject(
      code,
      'if(!studio)c*=1.-.10',
      'if(!studio)c*=texture2D(kExposure,vec2(.5)).r; if(!studio)c*=1.-.10',
    )
    code = inject(
      code,
      '    coverage: { value: raw.texture },',
      '    kExposure:{value:raw.texture},coverage:{value:raw.texture},',
    )
    code = inject(code, '  const display = pass(', '  const adapt=lightMeter()\n  const display = pass(')
    code = inject(
      code,
      '    draw(display, null, color)',
      `    if(!studio)u.kExposure.value=adapt(renderer,color,m?.dt??0,!!window.shot)
    draw(display, null, color)`,
    )
  }
  return code
}
