import * as T from 'three'
import { patch } from './windows'
import data from './data.json'
import roadGrammar from './asphalt.glsl?raw'
// Read the shader chunk only. Importing the JS entry would overwrite the global
// standard and physical material callbacks, including the body paint pipeline.
import hexSource from 'three-hex-tiling?raw'
const hex = hexSource.match(/\x60(#define rnd22[\s\S]*?)\x60/)?.[1]
if (!hex) throw new Error('three-hex-tiling shader not found')
const urls = import.meta.glob('./assets/*.webp', { eager: true, import: 'default', query: '?url' }) as Record<
  string,
  string
>
const loader = new T.TextureLoader()
const maps: Record<string, T.Texture> = {}
await Promise.all(
  Object.entries(urls).map(async ([file, url]) => {
    const map = await loader.loadAsync(url)
    const key = file.split('/').pop()!.split('.')[0]
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.anisotropy = 8
    if (!key.endsWith('surface')) map.colorSpace = T.SRGBColorSpace
    maps[key] = map
  }),
)
export function finishWalls(m: T.MeshStandardMaterial) {
  patch(m, 'wall', (s) => {
    s.uniforms.cracked = { value: maps.worn_cracked_plaster }
    s.uniforms.plaster184 = { value: maps.worn_cracked_plaster_surface }
    s.fragmentShader =
      'uniform sampler2D plaster184,cracked;\n' +
      s.fragmentShader.replace(
        '#include <lights_physical_fragment>',
        `
      vec2 atlas184=floor(vMapUv*8.);
      float kind184=(7.-atlas184.y)*8.+atlas184.x;
      vec3 face184=normalize(vNormal * mat3(viewMatrix));
      vec2 coord184=vec2(dot(normalize(face184.zx*vec2(1.,-1.)+vec2(.00001)),facadePoint.xz),facadePoint.y);
      vec2 uvWall=coord184/2.36;
      vec2 dx=dFdx(uvWall),dy=dFdy(uvWall);
      if(pilotPane>.5 && vViewPosition.z<100.){
        float visible184=1.-smoothstep(52.,100.,vViewPosition.z);
        if(kind184==57.||kind184==53.||kind184==30.||kind184==24.||kind184==31.){
          vec3 paint=textureGrad(cracked,uvWall,dx,dy).rgb;
          vec3 surface=textureGrad(plaster184,uvWall,dx,dy).rgb;
          float porous=smoothstep(.33,.65,streaks.r*.5+streaks.g*.5);
          float scuff=(1.-smoothstep(.0,1.15,facadePoint.y))*.54+.46*porous;
          float presence=visible184*(kind184==24.?.25:.97);
          float rough=clamp(dot(paint,vec3(.27,.60,.13))/.42,.25,1.32);
          diffuseColor.rgb*=mix(vec3(1.),mix(vec3(1.),vec3(.97,.95,.9)*rough,.18+.59*scuff),presence);
          vec3 detail=vec3(face184.z*(surface.x-.5),surface.y-.5,-face184.x*(surface.x-.5));
          normal=normalize(normal+mat3(viewMatrix)*detail*presence*.87);
          roughnessFactor=mix(roughnessFactor,surface.z,presence*.58);
        }
        // Garden pavement across several atlas quads, metric local UVs.
        if(kind184==55. && abs(face184.y)>.9){
          vec2 uv=mat2(.9088,-.41724,.41724,.9088)*(facadePoint.xz-vec2(745.605,325.325));
          vec2 id=uv/vec2(.49,.26);
          id.x+=.5*mod(floor(id.y),2.);
          float l=fract(sin(dot(floor(id),vec2(32.3,78.32)))*1734.237);
          vec2 e=min(fract(id),1.-fract(id))*vec2(.49,.26);
          float edge=1.-smoothstep(.002,.010+vViewPosition.z*.00055,min(e.x,e.y));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.342,.277)*(.76+.23*l)*(.72+.5*streaks.g)*(1.-.55*edge),visible184*.81);
          roughnessFactor=.8;
        }
        if(kind184==17.){
          vec2 q=fract(vMapUv*8.);
          float rim=min(min(q.x,1.-q.x),min(q.y,1.-q.y));
          float frame=1.-smoothstep(.025,.043,min(rim,abs(q.x-.5)));
          float joiner=1.-smoothstep(.009,.022,min(abs(q.y-.72),abs(q.y-.23)));
          float low=1.-smoothstep(.213,.23,q.y);
          vec3 lacquer=vec3(.126,.103,.082)*(.77+.33*streaks.r);
          float glow=smoothstep(.05,.35,q.y)*(1.-smoothstep(.69,.92,q.y));
          float ribs=sin(98.*q.x+streaks.g*.71)*.035*(1.-smoothstep(5.,12.,vViewPosition.z));
          vec3 frosted=mix(vec3(.026,.048,.064),vec3(.119,.165,.178),glow+ribs);
          float inset=1.-smoothstep(.155,.182,abs(fract(2.*q.x)-.5)*.36);
          float panel=1.-smoothstep(.066,.073,abs(q.y-.132));
          lacquer*=1.-inset*panel*.28;
          frosted*=.81+.25*streaks.r;
          
          diffuseColor.rgb=mix(mix(frosted,lacquer,low),vec3(.228,.197,.161),max(frame,joiner));
          roughnessFactor=.18;
        }
      }
      #include <lights_physical_fragment>`,
      )
  })
}
const segments = data.roads
  .flatMap((r) =>
    r.points.slice(1).map(([u, v], i) => {
      const [x, z] = r.points[i],
        len = Math.hypot(u - x, v - z)
      return (
        'matchSegment(groundXZ,vec2(' +
        x +
        ',' +
        z +
        '),vec2(' +
        ((u - x) / len).toFixed(8) +
        ',' +
        ((v - z) / len).toFixed(8) +
        '),' +
        len.toFixed(4) +
        ',' +
        (r.width * 0.5).toFixed(3) +
        ',lane184);'
      )
    }),
  )
  .join('\n')
const localRoad = `
void matchSegment(vec2 pos,vec2 start,vec2 tangent,float len,float halfRoad,inout vec4 best){
 vec2 diff=pos-start;
 float along=clamp(dot(diff,tangent),0.,len);
 float across=length(diff-along*tangent);
 if(across<best.x)best=vec4(across,along,len,halfRoad);
}`
export function finishGround(scene: T.Scene, district = false) {
  for (const [name, key] of [
    ['asfalt', 'road_damaged'],
    ['toprak', 'grass_path_2'],
  ] as const) {
    const ground = scene.getObjectByName('Yalı • ' + name) as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
    const road = name === 'asfalt'
    patch(
      ground.material,
      key,
      (s) => {
        Object.assign(s.uniforms, {
          ...(road ? { local184: { value: maps[key] } } : {}),
          relief184: { value: maps[key + '_surface'] },
          hexTilingUseContrastCorrectedBlending: { value: false },
          hexTilingPatchScale: { value: 2.5 },
          hexTilingLookupSkipThreshold: { value: 0.01 },
          hexTilingTextureSampleCoefficientExponent: { value: 4 },
        })
        const graft = road
          ? `
        vec4 lane184=vec4(10000.);
        ${
          district
            ? `
        // Existing light field was rasterized from all road centrelines and
        // kerbs. The curb channel is the distance proxy for the JakSim verge.
        lane184=vec4(3.3*clamp(gritEdge+.16*contact.b,0.,1.),8.,16.,3.3);`
            : segments
        }
        float ac=lane184.x + lane184.w, wR=2.*lane184.w, al=lane184.y, Lr=lane184.z;
        float a184=${district ? '1.' : '1.-smoothstep(lane184.w-.04,lane184.w+.04,lane184.x)'};
        if(a184>.0){
          vec3 c=diffuseColor.rgb;
          float fgRoad=a184,fgMain=.18,fgSide=.82, muteNeg=0.,mutePos=0.,acFw=.016;
          float _rdN=grains.r,_rdBroad=wearMask.b,detW=1.,wheelWear=tread,bk=1.;
          float fgSurface=0.,fgBinder=0.,fgDryR=.85,fgWetR=.49;
          ${roadGrammar}
          float old=clamp((patch184.r*.65+patch184.g*.35)*6.,.51,1.65);
          float wear184=smoothstep(.33,.69,.54*wearMask.r+.46*grains.g);
          c*=mix(1.,old,.18+.39*wear184);
          c*=vec3(1.28,1.16,1.055);
          float edge184=smoothstep(2.73,3.25,lane184.x)*(.34+.66*grains.g);
          c=mix(c,vec3(.126,.103,.078),edge184*.35);
          diffuseColor.rgb=mix(diffuseColor.rgb,c,a184);
          roughnessFactor=mix(roughnessFactor,mix(fgDryR,fgWetR,surfaceConditions.x)+.18*(bump184.b-.68),.31*fgSurface);
          normal=normalize(normal+mat3(viewMatrix)*vec3(bump184.r-.5,0.,bump184.g-.5)*.26*a184);
        }`
          : `
        vec2 garden184=mat2(.9088,-.41724,.41724,.9088)*(groundXZ-vec2(745.605,325.325));
        float gardenWeight=(1.-smoothstep(10.,13.,abs(garden184.x)))*(1.-smoothstep(16.,19.,abs(garden184.y+16.)));
        ${district ? 'gardenWeight=max(gardenWeight,(1.-smoothstep(50.,115.,vViewPosition.z))*.45*smoothstep(0.,4.,inlandDistance));' : ''}
        float soil184=pow(bump184.a,2.2);
        vec3 fresh=mix(vec3(.061,.116,.023),vec3(.186,.23,.061),smoothstep(.06,.33,soil184));
        diffuseColor.rgb=mix(diffuseColor.rgb, fresh*(.59+.77*wearMask.g)*(.73+grains.b*.5),gardenWeight*.66);
        normal=normalize(normal+mat3(viewMatrix)*vec3(bump184.r-.5,0.,bump184.g-.5)*.27*gardenWeight);
      `
        s.fragmentShader =
          hex +
          '\n#undef C\n#undef rnd22\n#undef srgb2rgb\n#undef rgb2srgb\n' +
          localRoad +
          '\nuniform sampler2D local184,relief184;\n' +
          s.fragmentShader.replace(
            '#include <lights_physical_fragment>',
            `
        vec2 metric184=groundXZ/${road ? '1.07' : '.83'};
        ${road ? 'vec3 patch184=textureNoTileNeyret(local184,metric184).rgb;' : ''}
        vec4 bump184=textureNoTileNeyret(relief184,metric184);
        ${graft}
        #include <lights_physical_fragment>`,
          )
      },
      false,
    )
  }
}
