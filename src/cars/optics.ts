import * as T from 'three'

// Project onto the original lens surfaces, in the car's local frame. Paths are
// measured on orthographic half-views at 600 px/m, positive X to the outside.
// Channels are independent circuits: position/DRL, brake/beam, amber, reverse.
const width = 704,
  height = 320
function lensMap(id: string) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  const data = new Uint8Array(width * height * 4)
  c.lineCap = 'round'
  c.lineJoin = 'round'
  for (let channel = 0; channel < 4; channel++) {
    c.resetTransform()
    c.clearRect(0, 0, width, height)
    c.translate(0, 52)
    function line(circuit: number, size: number, path: string, dash: number[] = []) {
      if (circuit !== channel) return
      c.lineWidth = size
      c.setLineDash(dash)
      c.stroke(new Path2D(path))
    }
    function spot(x: number, y: number, r: number) {
      if (channel !== 1) return
      c.beginPath()
      c.arc(x, y, r, 0, Math.PI * 2)
      c.fill()
    }
    switch (id) {
      case 'mercedes':
        line(
          0,
          5,
          'M310 96 Q295 108 106 108 Q91 108 111 90 Q116 85 128 85 L295 86 Q305 86 310 96 M104 124 Q193 128 314 116 M107 131 Q150 149 184 144 Q267 139 311 131',
        )
        line(1, 9, 'M124 96 L290 96', [1, 11])
        line(2, 7, 'M194 135 Q260 131 307 125')
        line(3, 8, 'M125 130 L166 136')
        break
      case 'bmw':
        line(
          0,
          7,
          'M82 92 L263 83 Q282 82 280 70 M86 116 L254 111 Q284 110 282 98 M93 132 L272 128 Q298 126 299 105 L299 68',
        )
        line(1, 8, 'M199 70 L263 67 M108 103 L262 96', [1, 11])
        line(2, 13, 'M207 55 L279 53')
        line(3, 9, 'M107 72 L158 65')
        break
      case 'scirocco':
        line(
          0,
          7,
          'M152 119 Q171 73 269 58 Q319 53 329 114 Q267 134 171 132 Q148 132 152 119 M168 115 Q249 119 312 106',
        )
        line(1, 10, 'M183 95 Q226 71 275 73 Q307 72 311 97', [1, 12])
        line(2, 8, 'M247 102 L299 96')
        line(3, 9, 'M188 104 L231 103')
        break
      case 'ferrari':
        line(0, 7, 'M249 166a44 44 0 1 0 88 0a44 44 0 1 0 -88 0')
        line(1, 9, 'M258 166a35 35 0 1 0 70 0a35 35 0 1 0 -70 0', [1, 10])
        line(2, 8, 'M277 160 Q293 140 309 160')
        line(3, 10, 'M281 174 L305 174')
        break
      case 'aventador':
        for (let i = 0; i < 3; i++) {
          const x = 161 + 66 * i,
            y = 124 + 4 * i
          line(0, 7, `M${x - 13} ${y - 25} l15 26 -18 20 M${x + 2} ${y + 1} l50 3`)
          line(1, 10, `M${x + 9} ${y + 14} l28 1`, [1, 11])
          line(2, 10, `M${x + 8} ${y - 13} l35 4`)
        }
        line(3, 11, 'M117 112 L128 122 L120 133')
        break
      case 'porsche': {
        const guide = 'M-4 128 Q186 127 351 144'
        line(0, 5, guide)
        line(1, 6, 'M210 154 Q280 157 342 164', [1, 9])
        line(1, 4, 'M-3 50 L115 50')
        // The lower optical pocket follows the tail ribbon. Keep the red
        // running light uninterrupted when indicating or braking.
        line(2, 5, 'M210 144 Q281 148 345 155')
        line(3, 7, 'M214 163 L246 164')
        break
      }
    }
    c.translate(392, 0)
    switch (id) {
      case 'mercedes':
        line(
          0,
          6,
          'M22 114 Q57 51 101 39 L202 -6 M57 113 L96 104 Q119 97 119 65 M128 105 L160 96 Q187 86 186 34',
        )
        line(2, 9, 'M83 43 L196 0')
        spot(153, 65, 16)
        break
      case 'bmw':
        for (const x of [72, 146]) {
          line(0, 5, `M${x - 29} 72 l2 29 13 15 29 -2 14 -21 0 -30`)
        }
        line(0, 4, 'M25 77 L214 45')
        line(2, 9, 'M171 63 L216 55 L205 84')
        spot(146, 84, 17)
        break
      case 'scirocco':
        line(0, 5, 'M33 91 Q54 141 107 123 L178 106 Q196 102 205 76')
        line(2, 9, 'M115 62 L187 44')
        spot(149, 78, 19)
        break
      case 'ferrari':
        line(0, 7, 'M209 91 L249 36', [1, 10])
        line(2, 7, 'M224 94 L253 48')
        spot(175, 126, 15)
        break
      case 'aventador':
        line(0, 8, 'M115 101 L138 143 L192 109 L214 69 M138 143 L124 148')
        line(2, 8, 'M72 109 L108 132', [1, 10])
        spot(164, 104, 15)
        break
      case 'porsche':
        for (const x of [106, 167]) for (const y of [-7, 44]) line(0, 9, `M${x - 4} ${y}h8`)
        line(2, 7, 'M77 34 Q70 8 95 -19')
        spot(136, 19, 14)
        break
    }
    const pixels = c.getImageData(0, 0, width, height).data
    for (let i = 0; i < width * height; i++) data[i * 4 + channel] = pixels[i * 4 + 3]
  }
  const map = new T.DataTexture(data, width, height)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

export function vehicleOptics(body: T.Group, id: string) {
  if (id === 'juniper') return juniperOptics(body)
  const map = lensMap(id)
  const circuits = new T.Vector4()
  // Centre brake lamps are integrated into the glass or the original spoiler.
  const centre: Record<string, number> = { mercedes: 1.224, bmw: 1.307, porsche: 1.115, ferrari: 1.001 }
  const materials = new Set<T.MeshStandardMaterial>()
  body.updateMatrixWorld(true)
  const p = new T.Vector3()
  body.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh)) return
    const key = mesh.userData.optic
    if (!key) return
    const g = mesh.geometry,
      pos = g.attributes.position
    const coords = new T.BufferAttribute(new Float32Array(pos.count * 3), 3)
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld)
      coords.setXYZ(i, p.x, p.y, p.z)
    }
    g.setAttribute('opticPosition', coords)
    const m = mesh.material as T.MeshStandardMaterial
    if (materials.has(m)) return
    materials.add(m)
    m.customProgramCacheKey = () => 'optic-' + key + (key === 'windows' || key === 'lens' ? id : '')
    m.onBeforeCompile = (s) => {
      s.uniforms.lampWorld = { value: body.matrixWorld }
      s.uniforms.lampChannels = { value: circuits }
      s.uniforms.lampMask = { value: map }
      s.vertexShader =
        'attribute vec3 opticPosition; uniform mat4 lampWorld; varying float rearView; varying vec3 vLamp;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvLamp=opticPosition; rearView=dot(cameraPosition-lampWorld[3].xyz,lampWorld[2].xyz)-vLamp.z;',
        )
      s.fragmentShader =
        'uniform sampler2D lampMask; uniform vec4 lampChannels; varying float rearView; varying vec3 vLamp;\n' +
        s.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        bool rear=vLamp.z>0.;
        vec2 uvLamp=vec2(abs(vLamp.x),-vLamp.y)*600.+(rear?vec2(-165.,642.):vec2(122.,517.));
        ${id === 'porsche' && key === 'lens' ? 'uvLamp=vec2(abs(vLamp.x)*450.,672.-600.*vLamp.y);' : ''}
        vec4 mask=texture2D(lampMask,uvLamp/vec2(704.,320.));
        if(abs(vLamp.z)<1.3 || uvLamp.y<0. || uvLamp.y>320. ||
            (rear?(uvLamp.x<0.||uvLamp.x>383.):(uvLamp.x<392.||uvLamp.x>703.)))mask=vec4(0.);
        ${key === 'brake' ? 'mask=vec4(0.); if(abs(vLamp.x)<.28 && vLamp.y>.8 && vLamp.z>1.45)mask.g=1.;' : ''}
        ${key === 'windows' ? 'mask.rgb=vec3(0.); if(vLamp.z<2.2)mask.a=0.;' : ''}
        ${
          (key === 'windows' && id !== 'porsche') || (key === 'lens' && id === 'ferrari')
            ? `
          if(rearView>0. && abs(vLamp.x)<.16 && vLamp.z>.56 && abs(vLamp.y-${centre[id]})<.008)mask.g=1.;
        `
            : ''
        }
        float turn=vLamp.x<0.?lampChannels.x:lampChannels.y;
        vec3 red=vec3(1.,.0015,.004);
        vec3 white=vec3(.84,.94,1.);
        vec3 source=rear?red*(mask.r*.83+mask.g*lampChannels.z*3.2)+white*mask.a*lampChannels.w*4.:
          white*(mask.r*2.6+mask.g*headBeam*6.);
        source+=turn*mask.b*vec3(3.5,.39,.002);
        // Diffusion inside the optical guide, bounded to the active channels.
        vec4 spread=textureLod(lampMask,uvLamp/vec2(704.,320.),3.6);
        ${key === 'windows' || key === 'brake' ? 'spread=vec4(0.);' : ''}
        if(uvLamp.y>0. && uvLamp.y<320. && abs(vLamp.z)>1.3 &&
           (rear?uvLamp.x>0.&&uvLamp.x<383.:uvLamp.x>392.&&uvLamp.x<703.)){
          vec3 scatter=rear?red*(spread.r*.22+spread.g*lampChannels.z*1.2)+white*spread.a*lampChannels.w*.32:
            white*(spread.r*.24+spread.g*headBeam*.42);
          outgoingLight+=scatter+turn*spread.b*vec3(.71,.13,.001);
        }
        float power=max(source.r,source.b);
        diffuseColor.a=mix(diffuseColor.a,1.,smoothstep(.01,.45,power));
        outgoingLight=outgoingLight*(1.-.93*smoothstep(.01,.42,power)) + source;
        #include <opaque_fragment>
      `,
        )
      s.uniforms.headBeam = beam
      s.fragmentShader = 'uniform float headBeam;\n' + s.fragmentShader
    }
  })
  const beam = { value: 0 }
  body.userData.lampMap = map
  return (brake: boolean, reverse: boolean, left: boolean, right: boolean, lights: boolean) => {
    circuits.set(+left, +right, +brake, +reverse)
    beam.value = +lights
  }
}

// Juniper has independent light guides. Use their real surfaces for the
// circuits, with a side mask only where the turn signals share a guide.
function juniperOptics(body: T.Group) {
  const signals = new T.Vector4()
  const beam = { value: 0 }
  // Metre-space profiles measured across the lens meshes. Anti-alias
  // the diffuser ribs before they shrink below a pixel in chase view.
  const lamps: Record<string, string> = {
    daylight: `
      float wing=smoothstep(.50,.528,x);
      float sweep=max(x-.49,0.);
      float centre=.754+.022*x*x+.395*sweep*sweep;
      float h=(p.y-centre)/(.013+.009*wing);
      float guide=1.-smoothstep(.47,1.1+edge,abs(h));
      float edgeLine=1.-smoothstep(.06,.21+edge,abs(h+.56));
      float joint=smoothstep(.002,.006+px,abs(x-.514));
      float ribs=.91+.09*cos(760.*x+19.*h)*(1.-smoothstep(.001,.007,px));
      float spread=exp(-2.4*h*h);
      float core=guide*ribs*(.29+.49*wing)+.19*edgeLine+.19*spread;
      float power=mix(core,guide*1.4,blink)*joint;
      diffuseColor.rgb=vec3(.016,.022,.028)+vec3(.15)*guide*joint;
      totalEmissiveRadiance=power*mix(vec3(.74,.88,1.),amber,blink);
    `,
    projector: `
      vec2 q=vec2((x-.767)*.69,p.y-.642);
      float lens=length(q);
      float halo=exp(-pow(abs(lens-.020)*330.,2.));
      float hot=exp(-dot(q,q)*3900.);
      diffuseColor.rgb=vec3(.02,.03,.045)+vec3(.16)*halo;
      totalEmissiveRadiance=vec3(.66,.84,1.)*(.12*halo+.07*hot+lowBeam*(hot*9.+.68*halo+.11));
    `,
    lampGlass: `
      // Scattered light on the transparent cover forward of the projector.
      vec2 delta=vec2((x-.768)*.7,p.y-.642);
      float radius2=dot(delta,delta);
      float scatter=12.*exp(-radius2*2300.)+.98*exp(-radius2*410.);
      totalEmissiveRadiance=lowBeam*vec3(.73,.87,1.)*scatter;
    `,
    lightBar: `
      float centre=.997-.01*x*x;
      float d=p.y-centre;
      float tip=smoothstep(.53,.75,x);
      float bounce=exp(-abs(d-.003)*127.);
      float brake=circuits.z*(.25+tip*2.8);
      float running=(.12+.53*bounce+.29*tip)*(1.+.06*cos(x*540.)*(1.-smoothstep(.002,.01,px)));
      float turn=blink*smoothstep(.009,.016,d);
      diffuseColor.rgb=vec3(.047,.001,.003);
      totalEmissiveRadiance=mix(vec3(1.,.002,.004)*(running+brake),amber*1.62,turn);
    `,
    backup: 'totalEmissiveRadiance=vec3(.017)+vec3(2.9,3.3,3.6)*circuits.w;',
  }
  body.updateMatrixWorld(true)
  const v = new T.Vector3()
  body.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const expression = lamps[o.userData.finishKey]
    if (!expression) return
    const attr = o.geometry.attributes.position
    const panel = new T.BufferAttribute(new Float32Array(attr.count * 3), 3)
    for (let i = 0; i < attr.count; i++) {
      v.fromBufferAttribute(attr, i).applyMatrix4(o.matrixWorld)
      panel.setXYZ(i, v.x, v.y, v.z)
    }
    o.geometry.setAttribute('lightPoint', panel)
    const m = o.material as T.MeshStandardMaterial
    m.customProgramCacheKey = () => 'juniper-' + m.name
    m.onBeforeCompile = (s) => {
      s.uniforms.circuits = { value: signals }
      s.uniforms.lowBeam = beam
      s.vertexShader =
        'attribute vec3 lightPoint; varying vec3 guidePosition;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nguidePosition=lightPoint;',
        )
      s.fragmentShader =
        'uniform vec4 circuits; uniform float lowBeam; varying vec3 guidePosition;\n' +
        s.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `{
        vec3 p=guidePosition;
        float x=abs(p.x);
        float px=fwidth(x);
        float edge=min(.65,45.*fwidth(p.y));
        vec3 amber=vec3(2.85,.38,.003);
        float blink=(p.x<0.?circuits.x:circuits.y)*smoothstep(.52,.532,x);
        ${expression}
        }
      `,
        )
    }
  })
  // The rear strip projects down onto the painted tailgate. Preserve
  // panel reflections and the colour of the paint under the red falloff.
  const paint = body.getObjectByProperty('name', 'Body')
  paint?.traverse((o) => {
    if (!(o instanceof T.Mesh) || o.userData.finishKey !== 'bodyPaint') return
    const m = o.material as T.MeshPhysicalMaterial
    m.customProgramCacheKey = () => 'juniper-reflected-tail'
    m.onBeforeCompile = (shader) => {
      shader.uniforms.circuits = { value: signals }
      shader.fragmentShader =
        'uniform vec4 circuits;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        if(panel.z>2.11 && abs(panel.x)<.79) {
          float fall=.998-panel.y-.01*panel.x*panel.x;
          float edge=1.-smoothstep(.62,.79,abs(panel.x));
          float spill=edge*exp(-max(0.,fall)*42.)*smoothstep(-.008,.003,fall);
          outgoingLight+=vec3(1.,.002,.006)*spill*(.56+.66*circuits.z)*(.49+diffuseColor.r);
        }
        #include <opaque_fragment>
      `,
        )
    }
  })
  return (brake: boolean, reverse: boolean, left: boolean, right: boolean, lights: boolean) => {
    signals.set(+left, +right, +brake, +reverse)
    beam.value = +lights
  }
}
