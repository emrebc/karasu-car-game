import { curbPaint } from './seafront'
import * as T from 'three'
import { wear } from './materials'

type Point = [number, number]

// A 128 m square of ground contacts. R is sky occlusion at building edges,
// G is the swept tyre path, B the wet verge. The field follows the player
// in whole texels and the outermost 15 m blend out before the next shift.
export function groundLight(
  scene: T.Scene,
  buildings: { points: Point[] }[],
  tracks: [Point[], number][],
  rims: Point[][],
  beachEdge: T.Texture,
  sandPattern: T.Texture,
) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')!
  const texture = new T.CanvasTexture(canvas)
  texture.flipY = false
  texture.generateMipmaps = false
  texture.minFilter = T.LinearFilter
  const center = new T.Vector2(Infinity, Infinity)
  const buildingsPath = new Path2D(),
    paths = new Path2D(),
    edges = new Path2D()
  for (const { points } of buildings) {
    points.forEach(([x, z], i) => (i ? buildingsPath.lineTo(x, z) : buildingsPath.moveTo(x, z)))
    buildingsPath.closePath()
  }
  for (const line of rims) {
    line.forEach(([x, z], i) => (i ? edges.lineTo(x, z) : edges.moveTo(x, z)))
  }
  for (const [points, w] of tracks) {
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1],
        [u, v] = points[i]
      const len = Math.hypot(x - u, z - v)
      if (len < 0.01) continue
      for (const lane of [-w / 2, w / 2])
        for (const side of [-0.76, 0.76]) {
          const offset = (lane + side) / len
          const dx = (z - v) * offset,
            dz = (u - x) * offset
          paths.moveTo(x + dx, z + dz)
          paths.lineTo(u + dx, v + dz)
        }
    }
  }

  for (const ground of scene.children) {
    if (!(ground instanceof T.Mesh && ground.material instanceof T.MeshStandardMaterial)) continue
    // The park and median share a texture but need separate edge profiles.
    const lawn = ground.name === 'Yalı • sahil refüjü'
    const material = lawn ? ground.material.clone() : ground.material
    if (lawn) ground.material = material
    const road = ground.name === 'Yalı • asfalt'
    const curb = ground.name.startsWith('Yalı • bordür')
    const paver = ground.name === 'Yalı • kaldırımlar' || ground.name === 'Yalı • patikalar'
    const paint = ground.name === 'Yalı • şeritler'
    const soil = ground.name === 'Yalı • toprak'
    const sand = ground.name === 'Karasu • kumsal'
    const grass =
      ground.name === 'Yalı • yeşil alan' ||
      ground.name === 'Yalı • toprak' ||
      ground.name === 'Yalı • sahil refüjü'
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        wearMap: { value: wear },
        contactMap: { value: texture },
        contactCenter: { value: center },
      })
      if (soil)
        Object.assign(shader.uniforms, {
          beachEdge: { value: beachEdge },
          sandPattern: { value: sandPattern },
        })
      shader.vertexShader =
        'varying vec2 groundXZ;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\ngroundXZ=position.xz;',
        )
      shader.fragmentShader =
        (soil ? 'uniform sampler2D beachEdge; uniform sampler2D sandPattern;\n' : '') +
        'uniform sampler2D contactMap; uniform sampler2D wearMap; uniform vec2 contactCenter; varying vec2 groundXZ;\n' +
        shader.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
        #include <map_fragment>
        ${curb ? curbPaint : ''}
        vec2 localXZ=(groundXZ-contactCenter)/128.;
        vec3 contact=texture2D(contactMap,localXZ+.5).rgb;
        // Fade in camera space, inside the common area of consecutive tiles.
        // The texture origin jumps every 20 m, the strength never does.
        contact*=1.-smoothstep(23.,36.,length(groundXZ-cameraPosition.xz));
        vec3 wearMask=texture2D(wearMap,groundXZ*.042).rgb;
        vec3 grains=texture2D(wearMap,mat2(.299,-.186,.186,.299)*groundXZ).rgb;
        float deposits=dot(wearMask,vec3(.48,.34,.18));
        ${
          grass
            ? `
          vec3 dry=texture2D(map,mat2(.051,-.072,.072,.051)*groundXZ).rgb;
          // A second, rotated field breaks up the 24 m wear tile. Preserve
          // large patches as the fine grass detail fades into lower mips.
          vec3 field=texture2D(wearMap,mat2(.014,-.009,.009,.014)*groundXZ).rgb;
          float verge=clamp(contact.b*1.13+contact.r*.49,0.,1.);
          float patchValue=.41*wearMask.r+.21*wearMask.g+.2*grains.r+.18*field.g;
          float dirt=smoothstep(.554,.688,patchValue+verge*(.045+.105*grains.g));
          float tufts=smoothstep(.34,.65,.4*grains.g+.35*grains.r+.25*field.r);
          vec3 loam=vec3(.175,.112,.063)*(.29+grains.b*.84+wearMask.g*.52);
          vec3 meadow=diffuseColor.rgb*clamp(.58+dry*4.02,vec3(.58),vec3(1.31));
          meadow*=mix(vec3(.49,.84,.58),vec3(1.28,1.07,.77),smoothstep(.33,.66,patchValue));
          meadow*=mix(vec3(.74,.76,.72),vec3(1.21,1.3,1.),tufts);
          diffuseColor.rgb=mix(meadow,loam,dirt*${lawn ? '.48' : '.78'});
          diffuseColor.rgb*=(.74+grains.b*.51)*(.76+.45*field.r);
        `
            : ''
        }
        ${
          soil
            ? `
          float atX=clamp(groundXZ.x+4096.,0.,8190.);
          float rimZ=mix(texelFetch(beachEdge,ivec2(int(atX),0),0).r,texelFetch(beachEdge,ivec2(int(atX)+1,0),0).r,fract(atX));
          float inlandDistance=groundXZ.y-rimZ;
          float windTrace=wearMask.g*4.1+grains.r*1.71+grains.b*1.12;
          float powder=1.-smoothstep(.13+windTrace*.16,windTrace+1.52,inlandDistance);
          vec3 loose=texture2D(sandPattern,groundXZ/9.).rgb*vec3(.91,.89,.86);
          loose*=(.73+.37*deposits+.14*grains.g)*(.9+.14*wearMask.g);
          diffuseColor.rgb=mix(diffuseColor.rgb,loose,powder);
        `
            : ''
        }
        ${
          road
            ? `
          // Aggregate, polished wheel tracks, patched areas, and silty edges.
          float resurfaced=smoothstep(.594,.628,wearMask.r*.53+wearMask.g*.35+grains.g*.12);
          diffuseColor.rgb*=.89+grains.b*.12+deposits*.27-.16*resurfaced;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.177,.137,.095),min(.59,contact.b*(.48+grains.b*.58)));
        `
            : ''
        }
        ${
          curb
            ? `
          float abrasion=smoothstep(.57,.74,grains.r*.31+grains.b*.46+wearMask.g*.23);
          float silt=smoothstep(.34,.7,grains.g*.48+wearMask.g*.52)*contact.b;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.21,.192,.166),abrasion*.72);
          diffuseColor.rgb*=1.-silt*vec3(.31,.38,.45);
          float spall=smoothstep(.58,.69,grains.g*.62+wearMask.r*.38);
          diffuseColor.rgb*=1.-spall*.45;
        `
            : ''
        }
        ${
          paver
            ? `
          diffuseColor.rgb*=mix(vec3(.82,.74,.68),vec3(1.26,1.22,1.04),deposits);
          diffuseColor.rgb*=1.0-.21*contact.r-.15*contact.b*grains.g;
        `
            : ''
        }
        ${
          paint
            ? `
          float chipped=smoothstep(.335,.44,grains.b*.59+wearMask.g*.41);
          float missing=1.-smoothstep(.29,.48,grains.r*.56+wearMask.r*.44);
          diffuseColor.rgb*=mix(.19,1.,chipped)*(.75+.42*wearMask.r);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.079,.081,.085),missing*.82);
        `
            : ''
        }
        ${
          sand
            ? `
          vec2 alongWind=vec2(dot(groundXZ,vec2(.899,.438)),dot(groundXZ,vec2(.438,-.899)));
          vec3 streak=texture2D(wearMap,alongWind*vec2(.023,.107)).rgb;
          float ripple=sin(alongWind.y*37.4+grains.r*4.+streak.r*7.);
          float drift=smoothstep(.36,.65,.52*streak.r+.29*wearMask.g+.19*grains.g);
          diffuseColor.rgb*=mix(vec3(.69,.64,.61),vec3(1.14,1.13,1.12),drift);
          diffuseColor.rgb*=.73+.37*deposits+.14*grains.g+.037*ripple*(1.-smoothstep(3.,13.,length(cameraPosition.xz-groundXZ)));
        `
            : ''
        }
        `,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `
        #include <roughnessmap_fragment>
        ${grass ? 'roughnessFactor-=.055*dirt+.105*verge*grains.r;' : ''}
        ${sand ? 'roughnessFactor-=.12*(1.-drift);' : ''}
        ${curb ? 'roughnessFactor+=.088*abrasion-.14*silt;' : ''}
        `,
          )
          .replace(
            '#include <opaque_fragment>',
            `
        outgoingLight*=1.-.67*contact.r-.22*contact.b;
        ${road ? 'outgoingLight*=1.-.19*contact.g;' : ''}
        #include <opaque_fragment>
        `,
          )
    }
    material.customProgramCacheKey = () => 'city-ground-' + ground.name
  }
  function stroke(path: Path2D, width: number, color: string) {
    ctx.lineWidth = width
    ctx.strokeStyle = color
    ctx.stroke(path)
  }
  return (x: number, z: number, roots: readonly import('./city').CityPlant[]) => {
    if (Math.abs(center.x - x) < 20 && Math.abs(center.y - z) < 20) return
    center.set(Math.round(x), Math.round(z))
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = 'black'
    ctx.fillRect(0, 0, 512, 512)
    ctx.setTransform(4, 0, 0, 4, 256 - center.x * 4, 256 - center.y * 4)
    ctx.globalCompositeOperation = 'lighter'
    ctx.lineCap = ctx.lineJoin = 'round'
    for (const radius of [0.28, 0.66, 1.4, 2.6, 4.5, 7.6, 12]) {
      stroke(buildingsPath, radius * 2, radius > 3 ? '#0e0000' : radius < 0.7 ? '#460000' : '#2e0000')
    }
    for (const radius of [0.24, 0.39, 0.55, 0.8, 1.2]) stroke(paths, radius, '#002c00')
    for (const radius of [0.47, 0.87, 1.23, 2.1, 3.2]) stroke(edges, radius, '#00002b')
    for (const root of roots) {
      if (Math.abs(root.x - center.x) > 67 || Math.abs(root.z - center.y) > 67) continue
      const radius = root.kind === 'tree' ? 3.1 : 1.6
      const shade = ctx.createRadialGradient(root.x, root.z, 0, root.x, root.z, radius)
      shade.addColorStop(0, '#ff0000')
      shade.addColorStop(0.12, '#e60000')
      shade.addColorStop(0.41, '#8a0000')
      shade.addColorStop(1, '#000000')
      ctx.fillStyle = shade
      ctx.fillRect(root.x - radius, root.z - radius, 2 * radius, 2 * radius)
    }
    texture.needsUpdate = true
  }
}
