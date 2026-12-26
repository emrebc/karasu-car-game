import { mobileRender } from './mobile-render'
import { curbPaint } from './seafront'
import * as T from 'three'
import { wear } from './materials'
import promenade from './promenade.json'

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
  const resolution = mobileRender ? 512 : 768
  canvas.width = canvas.height = resolution
  const ctx = canvas.getContext('2d')!
  const texture = new T.CanvasTexture(canvas)
  texture.flipY = false
  texture.generateMipmaps = false
  texture.minFilter = T.LinearFilter
  const center = new T.Vector2(Infinity, Infinity)
  // WebKit tessellates strokes outside the canvas as well. Keep complete
  // paths for joins, but submit only those touching the 128 m contact map.
  function layer() {
    const all = new Path2D()
    const pieces: { path: Path2D; left: number; right: number; top: number; bottom: number }[] = []
    return {
      add(points: Point[]) {
        if (!mobileRender) return all
        let left = Infinity,
          right = -Infinity,
          top = Infinity,
          bottom = -Infinity
        for (const [x, z] of points) {
          left = Math.min(left, x)
          right = Math.max(right, x)
          top = Math.min(top, z)
          bottom = Math.max(bottom, z)
        }
        const path = new Path2D()
        pieces.push({ path, left, right, top, bottom })
        return path
      },
      nearby() {
        if (!mobileRender) return all
        const local = new Path2D()
        // Allow 16 m beyond the texture for the widest stroke and lane offsets.
        for (const p of pieces) {
          if (
            p.left > center.x + 80 ||
            p.right < center.x - 80 ||
            p.top > center.y + 80 ||
            p.bottom < center.y - 80
          )
            continue
          local.addPath(p.path)
        }
        return local
      },
    }
  }
  const walls = layer(),
    lanes = layer(),
    curbs = layer()
  for (const { points } of buildings) {
    const buildingsPath = walls.add(points)
    points.forEach(([x, z], i) => (i ? buildingsPath.lineTo(x, z) : buildingsPath.moveTo(x, z)))
    buildingsPath.closePath()
  }
  // Sidewalk furniture shares the red contact channel with nearby roots.
  const seats = new Path2D(),
    legs = new Path2D()
  for (const [x, z, yaw] of promenade.benches) {
    const c = Math.cos(yaw),
      d = Math.sin(yaw)
    seats.moveTo(x - 0.64 * c, z - 0.64 * d)
    seats.lineTo(x + 0.64 * c, z + 0.64 * d)
    for (const u of [-0.73, 0.73]) {
      legs.moveTo(x + c * u + 0.18 * d, z + d * u - 0.18 * c)
      legs.lineTo(x + c * u - 0.17 * d, z + d * u + 0.17 * c)
    }
  }
  for (const line of rims) {
    const edges = curbs.add(line)
    line.forEach(([x, z], i) => (i ? edges.lineTo(x, z) : edges.moveTo(x, z)))
  }
  for (const [points, w] of tracks) {
    const paths = lanes.add(points)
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
    // Blades have their own instanced vertex deformation, not planar UVs.
    if (ground.geometry instanceof T.InstancedBufferGeometry) continue
    // The park and median share a texture but need separate edge profiles.
    const lawn = ground.name === 'Yalı • sahil refüjü'
    const material = lawn ? ground.material.clone() : ground.material
    if (lawn) ground.material = material
    const road = ground.name === 'Yalı • asfalt'
    const curb = ground.name.startsWith('Yalı • bordür')
    const ramp = ground.name === 'Yalı • geçiş rampası'
    const paver = [
      'Yalı • kaldırımlar',
      'Yalı • patikalar',
      'Yalı • sahil yürüyüş yolu',
      'Yalı • yürüyüş yolu kenarı',
    ].includes(ground.name)
    const repairs = ground.name === 'Yalı • rögar ve aşınma'
    const paint = ground.name === 'Yalı • şeritler'
    const soil = ground.name === 'Yalı • toprak'
    const sand = ground.name === 'Karasu • kumsal'
    const grass =
      ground.name === 'Yalı • yeşil alan' ||
      ground.name === 'Yalı • toprak' ||
      ground.name === 'Yalı • sahil refüjü'
    material.onBeforeCompile = (shader) => {
      if (road) shader.defines = { ...shader.defines, ROAD_SPLICE: 1 }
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
      if (road || ground.name === 'Yalı • otopark') {
        // A ~1.8 m scan tile keeps grains in the same size range as lane paint.
        // Scale registered color and packed data together, before interpolation.
        shader.vertexShader = shader.vertexShader.replace(
          '#include <uv_vertex>',
          `
          #include <uv_vertex>
          vMapUv*=2.;
          #ifdef USE_NORMALMAP
            vNormalMapUv*=2.;
          #endif
          `,
        )
      }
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
          ${
            lawn
              ? ''
              : `
          // Broad dry pockets and smaller grass clumps keep the open fields
          // readable beyond the distance where single blades disappear.
          vec2 turfUV=mat2(.077,-.047,.054,.09)*groundXZ+.16*field.gr+.04*wearMask.rg;
          vec3 turf=texture2D(wearMap,turfUV,-.68).rgb;
          float straw=smoothstep(.406,.615,.45*field.g+.27*patchValue+.18*turf.r+.1*field.b);
          float clump=smoothstep(.361,.637,.43*turf.g+.29*field.b+.18*turf.b+.10*grains.r);
          meadow*=mix(vec3(.60,.87,.75),vec3(1.25,1.07,.95),straw);
          meadow*=mix(vec3(.76,.74,.69),vec3(1.16,1.22,1.05),clump);
          float tips=smoothstep(.56,.72,turf.b*.53+grains.b*.32+clump*.15);
          meadow+=vec3(.098,.083,.032)*tips*(.32+.68*straw);
          dirt*=.45+.55*smoothstep(.24,.72,straw+.47*(turf.g-.5));
          `
          }
          diffuseColor.rgb=mix(meadow,loam,dirt*${lawn ? '.48' : '.78'});
          // Dry soil and pebbles collect along the planted side of a kerb.
          float eroded=smoothstep(.51,.8,verge+.33*(grains.b-.5)+.2*(wearMask.g-.5));
          diffuseColor.rgb=mix(diffuseColor.rgb,loam*.72,eroded*.75);
          diffuseColor.rgb*=(.56+grains.b*.88)*(.66+.63*field.r);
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
          vec3 loose=texture2D(sandPattern,groundXZ/9.).rgb*${sandPattern.name === 'sand' ? 'vec3(1.67,1.67,1.69)' : 'vec3(.91,.89,.86)'};
          loose*=(.73+.37*deposits+.14*grains.g)*(.9+.14*wearMask.g);
          diffuseColor.rgb=mix(diffuseColor.rgb,loose,powder);
        `
            : ''
        }
        ${
          road
            ? `
          // Aggregate, polished wheel tracks, patched areas, and silty edges.
          // Two offset samples share their phase with the packed normal/roughness.
          // Fade irregularly between them without stretching the aggregate at seams.
          vec2 secondUV=vMapUv+vec2(.371,.683);
          float splice=smoothstep(.445,.564,dot(wearMask,vec3(.57,.26,.17))+.11*(grains.r-.5));
          vec3 other=diffuse*texture2D(map,secondUV).rgb;
          diffuseColor.rgb=mix(diffuseColor.rgb,other,splice);
          // Separate mineral flecks from binder before shading the polished track.
          float mineral=dot(diffuseColor.rgb,vec3(.28,.54,.18));
          float stone=smoothstep(.028,.107,mineral);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(mineral),.26+.38*stone)*vec3(.93,1.01,1.14);
          float resurfaced=smoothstep(.51,.65,wearMask.r*.53+wearMask.g*.35+grains.g*.12);
          float tread=smoothstep(.06,.89,contact.g)*(.69+.62*grains.g);
          float gritEdge=smoothstep(.35,.93,contact.b+.36*(grains.b-.5));
          diffuseColor.rgb*=.66+grains.b*.22+deposits*.37+.103*stone-.13*resurfaced-.10*tread;
          // Loose angular grains and a narrow damp line against the gutter.
          vec3 gritNoise=texture2D(wearMap,groundXZ*.713).rgb;
          float chips=smoothstep(.58,.71,dot(gritNoise,vec3(.26,.14,.60)));
          vec3 dust=vec3(.158,.122,.088)*(.37+.93*grains.r+chips);
          diffuseColor.rgb=mix(diffuseColor.rgb,dust,gritEdge*(.15+.37*wearMask.g+.33*chips));
          diffuseColor.rgb*=1.-.33*smoothstep(.77,.94,contact.b);
        `
            : ''
        }
        ${
          curb || ramp
            ? `
          float abrasion=smoothstep(.57,.74,grains.r*.31+grains.b*.46+wearMask.g*.23);
          float silt=smoothstep(.34,.7,grains.g*.48+wearMask.g*.52)*contact.b;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.21,.192,.166),abrasion*.72);
          diffuseColor.rgb*=1.-silt*vec3(.31,.38,.45);
          float spall=smoothstep(.58,.69,grains.g*.62+wearMask.r*.38);
          vec3 pits=texture2D(wearMap,groundXZ*vec2(.79,1.12)).rgb;
          float flake=smoothstep(.54,.71,pits.g*.42+pits.b*.35+grains.b*.23);
          diffuseColor.rgb*=(1.-spall*.34)*(1.-flake*.39);
          ${ramp ? 'diffuseColor.rgb*=(.64+.42*grains.g+.18*(grains.b-.5))*(1.-.30*contact.g);' : ''}
          ${ground.name === 'Yalı • bordür yanları' ? 'diffuseColor.rgb*=1.-.42*smoothstep(.35,.94,vMapUv.y);' : ''}
        `
            : ''
        }
        ${
          paver
            ? `
          diffuseColor.rgb*=mix(vec3(.82,.74,.68),vec3(1.26,1.22,1.04),deposits);
          float joint=1.-smoothstep(.037,.132,dot(diffuseColor.rgb,vec3(.29,.58,.13)));
          diffuseColor.rgb*=1.0-.21*contact.r-.19*contact.b*grains.g-.34*joint;
          // Slightly stained joints retain fines, especially near the road.
          float sediment=joint*smoothstep(.43,.69,.50*deposits+.29*grains.g+.21*contact.b);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.7,.72,.5),sediment);
          diffuseColor.rgb*=.75+.47*grains.r;
        `
            : ''
        }
        ${
          paint
            ? `
          float flakes=texture2D(wearMap,groundXZ*.85).b;
          float chipped=smoothstep(.334,.437,grains.b*.41+wearMask.g*.24+flakes*.35);
          float missing=1.-smoothstep(.29,.45,grains.r*.56+wearMask.r*.44);
          diffuseColor.rgb*=mix(.21,1.,chipped)*(.91+.46*wearMask.r);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.072,.076,.085),missing*.8);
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
        ${road ? 'roughnessFactor+=.049*gritEdge+.048*resurfaced-.023*tread+(.088-.032*stone)*(1.-surfaceConditions.x);' : ''}
        ${grass ? 'roughnessFactor-=.055*dirt+.105*verge*grains.r;' : ''}
        ${sand ? 'roughnessFactor-=.12*(1.-drift);' : ''}
        ${curb || ramp ? 'roughnessFactor+=.088*abrasion-.14*silt;' : ''}
        `,
          )
          .replace(
            '#include <metalnessmap_fragment>',
            repairs
              ? `
            #include <metalnessmap_fragment>
            // The cast iron occupies the top-left tile in the road atlas.
            if(vMapUv.x<.5 && vMapUv.y>.5) {
              float raised=smoothstep(.038,.125,diffuseColor.g);
              metalnessFactor=mix(.31,.79,raised);
              roughnessFactor-=.095+.174*raised;
            }
            `
              : '#include <metalnessmap_fragment>',
          )
          .replace(
            '#include <lights_physical_fragment>',
            `
            #include <lights_physical_fragment>
            ${
              road
                ? `
            // Dry, porous binder scatters light between aggregate grains.
            // Damp tracks retain their grazing reflection under the film.
            float dryScatter=1.-(1.-surfaceConditions.x)*(.32-.045*tread-.055*stone);
            material.specularColor*=dryScatter;
            material.specularColorBlended*=dryScatter;
            material.specularF90*=dryScatter;
            `
                : ''
            }
            `,
          )
          .replace(
            '#include <opaque_fragment>',
            `
        outgoingLight*=1.-.67*contact.r-.22*contact.b;
        ${road ? 'outgoingLight*=1.-.158*tread-.054*resurfaced;' : ''}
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
    ctx.fillRect(0, 0, resolution, resolution)
    const scale = resolution / 128
    ctx.setTransform(scale, 0, 0, scale, (64 - center.x) * scale, (64 - center.y) * scale)
    ctx.globalCompositeOperation = 'lighter'
    ctx.lineCap = ctx.lineJoin = 'round'
    const buildingsPath = walls.nearby(),
      paths = lanes.nearby(),
      edges = curbs.nearby()
    for (const radius of [0.28, 0.66, 1.4, 2.6, 4.5, 7.6, 12]) {
      stroke(buildingsPath, radius * 2, radius > 3 ? '#0e0000' : radius < 0.7 ? '#460000' : '#2e0000')
    }
    for (const radius of [0.24, 0.39, 0.55, 0.8, 1.2]) stroke(paths, radius, '#002c00')
    for (const radius of [0.47, 0.87, 1.23, 2.1, 3.2]) stroke(edges, radius, '#00002b')
    stroke(seats, 1.13, '#240000')
    stroke(seats, 0.71, '#3c0000')
    stroke(legs, 0.41, '#3a0000')
    stroke(legs, 0.23, '#670000')
    for (const root of roots) {
      if (Math.abs(root.x - center.x) > 67 || Math.abs(root.z - center.y) > 67) continue
      const radius = root.kind === 'tree' ? 3.1 : 1.6
      const shade = ctx.createRadialGradient(root.x, root.z, 0, root.x, root.z, radius)
      shade.addColorStop(0, '#ff0000')
      shade.addColorStop(0.11, '#ff0000')
      shade.addColorStop(0.25, '#b60000')
      shade.addColorStop(0.41, '#8a0000')
      shade.addColorStop(1, '#000000')
      ctx.fillStyle = shade
      ctx.fillRect(root.x - radius, root.z - radius, 2 * radius, 2 * radius)
    }
    texture.needsUpdate = true
  }
}
