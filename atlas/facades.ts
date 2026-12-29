import * as T from 'three'
import materials from './finishes/index.json'
import selected from './looks.json'
export const palette = selected as Record<string, number[]>
const urls = import.meta.glob('./finishes/*.webp', {
  eager: true,
  import: 'default',
  query: '?url',
}) as Record<string, string>
const edge = 640
// Read a pair of images per material. Filtering stays inside one array layer even
// in coarse mip levels. This keeps mortar lines sharp without bleeding across tiles.
const load = async () => {
  const data = new Uint8Array(edge * edge * 4 * materials.length * 2)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = edge
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  await Promise.all(
    materials.flatMap(({ id }, k) =>
      ['c', 'n'].map(async (part, j) => {
        const img = new Image()
        img.src = urls['./finishes/' + id + '-' + part + '.webp']
        await img.decode()
        if (img.naturalWidth !== edge || img.naturalHeight !== edge) throw Error(id)
        ctx.setTransform(1, 0, 0, -1, 0, edge)
        ctx.drawImage(img, 0, 0)
        data.set(ctx.getImageData(0, 0, edge, edge).data, (k + j * materials.length) * edge * edge * 4)
      }),
    ),
  )
  const t = new T.DataArrayTexture(data, edge, edge, materials.length * 2)
  t.minFilter = T.LinearMipmapLinearFilter
  t.magFilter = T.LinearFilter
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.anisotropy = 6
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}
const atlas = await load()
const specification = materials.map(
  ({ mean, mm }) => new T.Vector4(...(mean as [number, number, number]), mm[0] / 1000),
)
export function scanWalls(m: T.MeshStandardMaterial) {
  const prev = m.onBeforeCompile.bind(m),
    key = m.customProgramCacheKey()
  m.customProgramCacheKey = () => key + '-atlas-finish'
  m.onBeforeCompile = (s, r) => {
    prev(s, r)
    s.uniforms.wallBook = { value: atlas }
    s.uniforms.wallScales = { value: specification }
    s.fragmentShader =
      'uniform highp sampler2DArray wallBook;uniform vec4 wallScales[16];\n' +
      s.fragmentShader.replace(
        '#include <lights_physical_fragment>',
        `
    // The material index is constant across a building, the base course
    // changes at a common height, and UVs are metres along each facade.
    float code=round(pilotPane)-2.;
    float mainScan=mod(code,12.);
    vec2 dfX=dFdx(coord184), dfY=dFdy(coord184);
    bool coat=kind184==57.||kind184==53.||kind184==31.||kind184==30.;
    if(code>=0. && abs(face184.y)<.5 && vViewPosition.z<128. && (coat || wallFinish.z>.5)){
      float salt=floor(code/12.);
      float baseLine=.45+mod(salt,3.)*.19;
      bool baseCourse=facadePoint.y<baseLine;
      bool accent=wallFinish.z>.5;
      float k=baseCourse ? 6.+mod(salt,2.) : accent ?
         (wallFinish.z<1.5?4.:wallFinish.z<2.5?6.:wallFinish.z<3.5?9.:8.):mainScan;
      vec4 info=wallScales[int(k)];
      float inv=1./max(.85,info.a);
      vec2 feature=coord184*inv+fract(vec2(.371,.612)*salt);
      vec3 albedo=textureGrad(wallBook,vec3(feature,k),dfX*inv,dfY*inv).rgb;
      vec3 response=textureGrad(wallBook,vec3(feature,k+16.),dfX*inv,dfY*inv).rgb;
      vec3 relative=clamp(pow(albedo/max(info.rgb,vec3(.15)),vec3(1.86)),.22,2.15);
      float fade=1.-smoothstep(62.,128.,vViewPosition.z);
      float weight=fade*(accent?.42:k<4.?.76:.91);
      vec3 wood=vec3(.419,.276,.175);
      vec3 body=diffuseColor.rgb;
      if(!accent && k==4.) body=mix(body,vec3(.43,.215,.135),.77);
      if(!accent && k==9.) body=mix(body,wood,.70);
      if(baseCourse)body=mix(body,vec3(.23,.218,.2),.67);
      float lip=1.-smoothstep(.006,.028+fwidth(facadePoint.y),abs(facadePoint.y-baseLine));
      diffuseColor.rgb=mix(diffuseColor.rgb,body,fade)*mix(vec3(1.),relative,weight)*(1.-.27*lip*fade);
      vec2 xy=(response.rg-.5)*weight;
      vec3 perturb=vec3(face184.z*xy.x,xy.y,-face184.x*xy.x);
      normal=normalize(normal+mat3(viewMatrix)*perturb*1.23);
      roughnessFactor=mix(roughnessFactor,clamp(response.z,.36,.99),weight);
    }
    vec2 roofAxis=normalize(vec2(face184.z,-face184.x)+.00001);
    vec2 pitched=vec2(dot(facadePoint.xz,roofAxis),dot(facadePoint.xz,vec2(-roofAxis.y,roofAxis.x)));
    vec2 rdx=dFdx(pitched),rdy=dFdy(pitched);
    if(code>=0.&&kind184==29.&&vViewPosition.z<220.){
      int ri=12+int(mod(floor(code/12.),4.));
      vec4 spec=wallScales[ri];
      vec2 point=pitched/spec.w;
      vec3 tileC=textureGrad(wallBook,vec3(point,float(ri)),rdx/spec.w,rdy/spec.w).rgb;
      vec3 tileN=textureGrad(wallBook,vec3(point,float(ri+16)),rdx/spec.w,rdy/spec.w).rgb;
      float mixRoof=1.-smoothstep(110.,220.,vViewPosition.z);
      vec3 tint=clamp(tileC/max(vec3(.12),spec.rgb),.3,1.8);
      diffuseColor.rgb*=mix(vec3(1.),tint*tint,.68*mixRoof);
      vec2 normalXZ=mat2(roofAxis,vec2(-roofAxis.y,roofAxis.x))*(tileN.rg-.5);
      normal=normalize(normal+mat3(viewMatrix)*vec3(normalXZ.x,0.,normalXZ.y)*mixRoof*.87);
      roughnessFactor=mix(roughnessFactor,tileN.z,mixRoof*.68);
    }
    #include <lights_physical_fragment>`,
      )
  }
}
