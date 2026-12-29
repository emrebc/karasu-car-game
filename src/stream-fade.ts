import type * as T from 'three'

// Screen-space coverage keeps ordinary depth writes and opaque draw order.
// The extra band lies outside the normal viewing range.
export function fadeAtDistance(m: T.MeshStandardMaterial, full: number, end: number) {
  const before = m.onBeforeCompile.bind(m)
  const key = m.customProgramCacheKey()
  m.customProgramCacheKey = () => key + '-distance-' + full + '-' + end
  m.onBeforeCompile = (shader, r) => {
    before(shader, r)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      `
      #include <clipping_planes_fragment>
      float streamFade = smoothstep(${full.toFixed(1)},${end.toFixed(1)},length(vViewPosition));
      if(streamFade>0. && fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))) < streamFade) discard;
      `,
    )
  }
}

// Each group owns its timestamp. Keep the source's wind, material and cache
// key, share maps and programs, and never edit the shared plant geometry.
export function plantTransition(source: T.Material, now: {value:number}, stamp: {value:number}, duration: number) {
  const m = source.clone()
  const key = source.customProgramCacheKey()
  m.customProgramCacheKey = () => key + '-plant-coverage'
  m.onBeforeCompile = (shader, renderer) => {
    source.onBeforeCompile(shader, renderer)
    shader.uniforms.plantStamp = stamp
    shader.uniforms.plantTime = now
    shader.fragmentShader =
      'uniform float plantStamp, plantTime;\n' +
      shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        `
        #include <clipping_planes_fragment>
        float age = plantTime-abs(plantStamp);
        if(age < ${duration} || plantStamp<0.){
          float d=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
          float f=smoothstep(0.,${duration},age);
          if(plantStamp<0. ? d<f : d>=f) discard;
        }
        `,
      )
  }
  return m
}
