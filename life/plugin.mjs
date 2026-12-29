import { inject } from '../pilot184/hooks.mjs'

// Keep the archival Atlas and the flat reference build reproducible.
export function lifePlugin(code, id, options) {
  if (id.endsWith('/src/world.ts')) {
    code = "import {refugeMedian,refugePaving} from '../life/routes/index'\n" + code
    code = inject(
      code,
      "load<Baked>('surfaces')])",
      `load<Baked>('surfaces')])
   const offset=baked.walk[0].length/2
   baked.median=refugeMedian
   baked.walk=[baked.walk[0].concat(refugePaving[0]),baked.walk[1].concat(refugePaving[1].map(i=>offset+i))]`,
    )
  }
  if (!id.endsWith('/src/main.ts')) return code
  code = inject(code, "'../atlas/street/index'", "'../life/street'")
  code = inject(code, 'newStreet(s.x,s.z,t,night,weather)', 'newStreet(s.x,s.z,t)')
  code = inject(code, 'atlasCounts:atlasCounts(),', 'life:newStreet.inspect(),atlasCounts:atlasCounts(),')
  code = inject(
    code,
    '    traffic.reset()\n    s.reset(p)',
    '    traffic.reset()\n    newStreet.reset()\n    s.reset(p)',
  )
  const updating = options.capture ? '!window.shot' : 'true'
  code = inject(
    code,
    'starter.step(s, input, 1 / 120, road.onRoad)',
    `if(${updating})newStreet.step(s,model.spec,traffic.agents,1/120,night,weather)
      starter.step(s, input, 1 / 120, road.onRoad)`,
  )
  if (options.capture) {
    code = inject(
      code,
      'window.shot={pose,count:0',
      `for(let i=0;i<1020;i++)newStreet.step(s,model.spec,[],1/120,n,w)
        window.shot={pose,count:0`,
    )
  }
  return code
}
