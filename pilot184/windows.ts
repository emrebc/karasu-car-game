import * as T from 'three'
import { glslCore } from 'three-fenestra'
import backUrl from 'three-fenestra/starter/rooms.webp'
import veilUrl from 'three-fenestra/starter/overlay.webp'

const loader = new T.TextureLoader()
export const rooms = await Promise.all(
  [backUrl, veilUrl].map(async (url) => {
    const t = await loader.loadAsync(url)
    t.colorSpace = T.SRGBColorSpace
    t.anisotropy = 8
    return t
  }),
)
type Shader = T.WebGLProgramParametersWithUniforms
export function patch(m: T.MeshStandardMaterial, key: string, fn: (s: Shader) => void, marked = true) {
  m.name = '184:' + key
  const base = m.onBeforeCompile.bind(m),
    cache = m.customProgramCacheKey()
  m.customProgramCacheKey = () => cache + '-184-' + key
  m.onBeforeCompile = (s, r) => {
    base(s, r)
    if (marked) {
      s.vertexShader =
        'attribute float is184; varying float pilotPane;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npilotPane=is184;')
      s.fragmentShader = 'varying float pilotPane;\n' + s.fragmentShader
    }
    fn(s)
  }
  m.needsUpdate = true
}
export function finishGlass(m: T.MeshStandardMaterial) {
  patch(m, 'fenestra', (s) => {
    s.uniforms.flat184 = { value: rooms[0] }
    s.uniforms.veil184 = { value: rooms[1] }
    s.fragmentShader =
      glslCore +
      '\nuniform sampler2D flat184,veil184;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      // Re-use the packed game quads, no parallel glass mesh or transparent sorting.
      vec2 tile184=floor(vMapUv*8.);
      float number184=8.*(7.-tile184.y)+tile184.x;
      if(pilotPane>.5 && (number184<=16. || (number184>=40.&&number184<=50.))) {
        vec2 q=clamp((fract(vMapUv*8.)-.013)/.974, .001, .999);
        vec3 id=vec3(floor(room*255.),floor(room*151.),number184);
        vec3 e=normalize(vViewPosition), up=viewMatrix[1].xyz;
        vec3 f=normalize(vNormal)* (gl_FrontFacing?1.:-1.);
        vec2 slope=vec2(dot(e,normalize(cross(up,f))),dot(e,up));
        float cosine=max(.045,abs(dot(e,f)));
        float boxDepth=mix(.83,1.26,fract(room*31.65));
        vec2 thru=imRoomBoxUV(vec3(q-.5+slope+vec2(.0001),cosine),q-.5,boxDepth,.49);
        vec2 rear=imAtlasUV(.014+thru*.972,id,4.,4.,7.83);
        vec2 clothPoint=clamp(q-.058*slope/max(.26,cosine),.01,.99);
        vec4 fabric=texture2D(veil184,imAtlasUV(.008+clothPoint*.984,id,4.,4.,12.83));
        vec3 lights=imWindowEmissive(id,.54,vec3(4.8,2.65,.95),vec3(1.65,2.06,2.85),.16,vec2(.61,.92),vec3(.029,.033,.048));
        vec3 room184=texture2D(flat184,rear).rgb*mix(vec3(.26,.285,.30),lights,nightPower);
        float fresnel=pow(1.-cosine,3.);
        vec3 roomTone=mix(room184,fabric.rgb*mix(vec3(.22),lights*.26,nightPower)+room184*.39,fabric.a*.89);
        vec2 border=min(q,1.-q);
        float aa=max(.003,fwidth(q.x)*.56);
        float rim=min(border.x,border.y);
        // The structural bars and perimeter are now real solids. Leave a
        // thin dark gasket on the inner edge, without an extra painted sash.
        vec3 g=roomTone*mix(.52,1.,smoothstep(.024,.106,rim));
        g+=mix(vec3(.032,.049,.066),vec3(.003,.006,.01),nightPower)*(.7+fresnel*2.8);
        g+=min(reflection,vec3(.61))*(.35+.46*fresnel);
        float seal=1.-smoothstep(.041,.049+aa,rim);
        g*=1.-.53*seal;
        outgoingLight=mix(outgoingLight,g,1.-smoothstep(55.,105.,vViewPosition.z));
      }
      #include <opaque_fragment>`,
      )
  })
}
