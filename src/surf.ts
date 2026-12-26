import * as T from 'three'
import { skyRadiance } from './atmosphere'

// The public beach east of the harbour is a single-valued polyline in X.
// Pack metres into RG to get linear interpolation without float extensions.
// In the multi-valued harbour polygon keep the original still water.
export function shoreline(coast: [number, number][]) {
  const bytes = new Uint8Array(4096 * 4)
  for (let j = 1; j < coast.length; j++) {
    const [a, b] = coast[j - 1],
      [x, z] = coast[j]
    if (x <= a) continue
    for (let u = Math.max(-512, Math.ceil(a)); u <= Math.min(3583, x); u++) {
      const height = Math.round((b + ((z - b) * (u - a)) / (x - a) + 2048) * 16)
      const offset = (512 + u) * 4
      bytes[offset] = height >> 8
      bytes[offset + 1] = height & 255
      bytes[offset + 2] = Math.round((255 * (x - a)) / Math.hypot(x - a, z - b))
      bytes[offset + 3] = 255
    }
  }
  const texture = new T.DataTexture(bytes, 4096, 1)
  texture.minFilter = texture.magFilter = T.LinearFilter
  texture.needsUpdate = true
  return texture
}

// Seamless, mipmapped random values. The high frequencies integrate toward
// their mean at grazing angles rather than blinking as the camera turns.
export function windField() {
  const data = new Uint8Array(256 * 256 * 4)
  let seed = 171
  for (let k = 0; k < data.length; k++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    data[k] = seed >>> 24
  }
  const tex = new T.DataTexture(data, 256, 256)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

const shoreGLSL = `
 uniform float clockSea,storm,nightSurf;
 uniform sampler2D shoreline,wind;
 vec4 turbulence(vec2 p){
    return texture2D(wind,(p+.5)/256.);
 }
 float bank(vec2 q){
   vec3 data=texture2D(shoreline,vec2((q.x+512.5)/4096.,.5)).rgb;
   float metres=dot(data.rg,vec2(256.,1.))*(255./16.)-2048.;
   return mix(150.,(metres-q.y)*data.b,smoothstep(-420.,-310.,q.x)*(1.-smoothstep(3260.,3500.,q.x)));
 }
 float wash(vec2 q,float depth,vec4 chop){
   float t=clockSea;
   float swell=depth+.68*sin(.16*q.x+t*.76)+.49*sin(.45*q.x-.24*t)+.29*chop.z;
   float phase=swell*.54+1.5*t+.43*sin(q.x*.72+q.y*.29+.38*t)+.3*sin(q.x*.43-q.y*.36);
   float streaks=sin(phase)+.24*sin(1.85*phase+chop.x);
   float crest=smoothstep(.57,1.13,streaks+chop.z*.31);
   float wash=(.17+.47*crest)*(1.-smoothstep(1.,9.+12.*storm,depth));
   wash+=crest*(1.-smoothstep(3.,30.,depth))*.40;
   return clamp(wash*(.45+smoothstep(.24,.77,chop.y*.63+chop.w*.37)),0.,1.);
 }
 // Same moving sheet across the water mesh, surveyed sand and gaps
 // between surveyed polygons. Positive distance points to open water.
 vec3 runup(vec3 colour, vec2 q, float depth) {
   vec2 a=vec2(dot(q,vec2(.899,.438)),dot(q,vec2(.438,-.899)));
   float t=clockSea;
   vec4 clumps=turbulence(a*.77);
   vec4 wake=turbulence(a*vec2(1.9,3.2)+vec2(t*.23,t*1.2)+clumps.rb);
   vec4 fine=turbulence(a*vec2(13.1,16.3)+vec2(t*.44,t*2.3)+wake.rg*2.4);
   vec4 spray=turbulence(a*vec2(47.,61.)+vec2(t*.94,t*3.2)+fine.yx*2.1);
   float edge=1.2+.48*sin(q.x*.26+t*1.55)+.58*sin(t*1.62+q.x*.071)+.49*clumps.g+.18*fine.g;
   float distanceToTip=edge+depth;
   float film=smoothstep(-.084,.08,distanceToTip)*(1.-smoothstep(.24,1.85,depth));
   float vein=1.-smoothstep(.015,.14,abs(.51-wake.r*.49-fine.g*.31-spray.z*.2));
   float f=smoothstep(.4,.72,wake.g*.41+fine.x*.28+spray.w*.31);
   float lace=clamp(.36*vein+.72*f+.69*(1.-smoothstep(.0,.36,distanceToTip)),0.,1.);
   vec3 waterTint=mix(vec3(.124,.222,.226),vec3(.77,.88,.91),lace);
   return mix(colour,waterTint*(1.-.47*storm)*mix(vec3(1.),vec3(.035,.063,.1),nightSurf),film);
 }
`
export const seaFragment =
  shoreGLSL +
  skyRadiance +
  `
 varying vec3 p;

 void main(){
   float t=clockSea;
   float d=length(cameraPosition-p);
   vec3 eye=normalize(cameraPosition-p);
   vec2 q=p.xz;
   float depth=bank(q);
   vec2 a=vec2(dot(q,vec2(.899,.438)),dot(q,vec2(.438,-.899)));
   vec4 swell=turbulence(a*vec2(.095,.26)+vec2(t*.07,t*.36));
   vec4 fine=turbulence(a*vec2(1.1,2.9)+vec2(t*.36,1.2*t)+swell.xy);
   vec4 chop=turbulence(a*vec2(.31,.78)+vec2(-t*.14,t*.84)+.77*swell.yw);
   vec4 ripple=turbulence(a*vec2(4.9,7.2)+chop.xy+vec2(t,t*2.6));
   float slope=cos(a.y*.61+t*1.74+swell.x*2.4);
   vec2 tilt=(swell.xy-.5)*.19+(chop.yw-.5)*.27+(fine.xy-.5)*.29+(ripple.wx-.5)*.23;
   tilt.y+=slope*.082*(1.-smoothstep(.25,2.,fwidth(a.y)));
   tilt*=1.+storm*.32;
   vec3 n=normalize(vec3(tilt.x+.42*tilt.y,1.,tilt.y-.42*tilt.x));
   vec3 r=reflect(-eye,n);
   // Unpolarized water/air reflectance at normal incidence, n=1.333.
   float fresnel=.02037+.97963*pow(1.-clamp(dot(eye,n),0.,1.),5.);
   vec3 sky=skyColour(vec3(r.x,abs(r.y),r.z));
   vec3 water=mix(vec3(.048,.195,.20),vec3(.009,.076,.13),smoothstep(4.,65.,depth));
   water*=.81+.32*swell.r;
   water*=mix(vec3(1.),vec3(.027,.053,.091),nightSurf);
   vec3 c=mix(water,sky,fresnel);
   float align=max(0.,dot(r,sunDir));
   c+=mix(vec3(1.,.87,.65),vec3(.051,.081,.14),nightSurf)*(pow(align,160.)*.45+pow(align,630.)*4.)*(1.-storm*.97);
   vec4 bubbles=turbulence(a*vec2(6.4,10.)+2.4*fine.xy+vec2(.4*t,1.52*t));
   vec4 spray=turbulence(a*vec2(35.,43.)+bubbles.rg*1.4+vec2(t*.64,t*4.3));
   float foam=wash(a,depth,mix(chop,fine,.57));
   float web=abs(.5-bubbles.x*.54-spray.z*.23-ripple.g*.23);
   float lace=smoothstep(.36,.68,bubbles.z*.43+ripple.y*.35+spray.w*.28);
   lace+=.47*(1.-smoothstep(.012,.102,web));
   foam*=.28+lace*.81;
   foam+=.36*lace*(1.-smoothstep(.0,1.7,depth));
   c=mix(c,mix(vec3(.82,.91,.91),vec3(.03,.054,.089),nightSurf),min(1.,foam));
   c=mix(c,c*.62+vec3(.027,.034,.046),storm*.74);
   float path=d*mix(.00112,.0049,storm);
   c=mix(c,horizonTint*mix(vec3(.78,.88,.94),vec3(1.),storm),1.-exp(-path*path));
   gl_FragColor=vec4(runup(c,q,depth),1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }`

export function tidalSand(scene: T.Scene, water: T.ShaderMaterial) {
  const sand = scene.getObjectByName('Karasu • kumsal') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  const mat = sand.material
  const original = mat.onBeforeCompile.bind(mat)
  mat.onBeforeCompile = (s, r) => {
    original(s, r)
    const { shoreline, clockSea, wind, storm, nightSurf } = water.uniforms
    Object.assign(s.uniforms, { shoreline, clockSea, wind, storm, nightSurf })
    s.vertexShader =
      'varying vec2 shoreCoord;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nshoreCoord=(modelMatrix*vec4(position,1.)).xz;',
      )
    s.fragmentShader =
      'varying vec2 shoreCoord;\n' +
      shoreGLSL +
      s.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      vec2 q=shoreCoord;
      float sandD=abs(bank(q));
      vec2 a=vec2(dot(q,vec2(.899,.438)),dot(q,vec2(.438,-.899)));
      vec4 clumps=turbulence(a*.77);
      vec4 marks=turbulence(a*vec2(.35,2.4));
      float wet=1.-smoothstep(2.1,4.8,sandD+clumps.x+.33*sin(q.x*.43));
      // Fade wind ridges as the projected wavelength falls below two pixels.
      float phase=17.*a.y+4.*marks.y+5.*clumps.b;
      float ridgeFade=(1.-smoothstep(.8,3.,fwidth(phase)))*(1.-wet);
      vec3 along=viewMatrix[0].xyz*.438-viewMatrix[2].xyz*.899;
      normal=normalize(normal+along*(.088*cos(phase)*ridgeFade));
      diffuseColor.rgb*=vec3(.91,.89,.86)*(.89+.17*clumps.b+.09*marks.x+.045*sin(phase)*ridgeFade);
      diffuseColor.rgb*=1.-wet*.54;
      roughnessFactor=mix(roughnessFactor,.24+.12*marks.g,wet);
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      outgoingLight=runup(outgoingLight,q,bank(q));
      #include <opaque_fragment>
    `,
        )
  }
}

// The open gap between beach polygons and the surveyed water line is
// grassy in the base mesh. Fade that unclassified ground into windblown sand.
// No change to the road, pavements, lots, mapped beach or collision outlines.
export function dunes(scene: T.Scene, water: T.ShaderMaterial) {
  const grass = scene.getObjectByName('Yalı • toprak') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  const sand = scene.getObjectByName('Karasu • kumsal') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  const mat = grass.material
  const original = mat.onBeforeCompile.bind(mat)
  mat.onBeforeCompile = (s, r) => {
    original(s, r)
    const { shoreline, wind, storm, clockSea, nightSurf } = water.uniforms
    Object.assign(s.uniforms, {
      shoreline,
      wind,
      storm,
      clockSea,
      nightSurf,
      sandTex: { value: sand.material.map },
      drySand: { value: sand.material.color },
    })
    s.fragmentShader =
      'uniform sampler2D sandTex; uniform vec3 drySand;\n' +
      shoreGLSL +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
     float dunesD=abs(bank(groundXZ));
     vec4 drifts=turbulence(groundXZ*.136);
     float inland=dunesD+8.*drifts.r+6.*drifts.g+3.*turbulence(groundXZ*1.14).a;
     float dune=1.-smoothstep(39.,56.,inland);
     vec3 grit=texture2D(sandTex,groundXZ/9.).rgb*drySand;
     vec3 tint=mix(vec3(1.),vec3(.9,.86,.79),smoothstep(7.,36.,dunesD));
     vec3 sandTint=grit*tint*(.73+.37*deposits+.14*grains.g)*(.82+.1*drifts.y+.08*grains.g);
     diffuseColor.rgb=mix(diffuseColor.rgb,sandTint,dune);
     #include <color_fragment>
   `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
       if (dunesD<5.) {
         outgoingLight*=.48+.52*smoothstep(2.1,4.8,dunesD+drifts.g);
         outgoingLight=runup(outgoingLight,groundXZ,bank(groundXZ));
       }
       #include <opaque_fragment>
      `,
        )
  }
}
