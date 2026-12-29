import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// Measure the previous exposure and current HDR image entirely on the GPU.
// Keep the centre-weighted adaptation restrained and exclude bright sky edges.
export function lightMeter() {
  const target = () => new T.WebGLRenderTarget(1, 1, { depthBuffer: false, type: T.HalfFloatType })
  let prev = target(),
    next = target(),
    first = true
  const u = {
    last: { value: prev.texture },
    frame: { value: null as T.Texture | null },
    dt: { value: 0 },
    locked: { value: false },
    initial: { value: true },
  }
  const locked = new URLSearchParams(location.search).has('fixedLight')
  const quad = new FullScreenQuad(
    new T.ShaderMaterial({
      uniforms: u,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `
      uniform sampler2D frame,last;
      uniform float dt;
      uniform bool locked,initial;
      void main(){
        float sum=0.;
        for(int y=0;y<5;y++)for(int x=0;x<7;x++){
          vec2 uv=(vec2(x,y)+.5)/vec2(7.,5.);
          vec3 c=texture2D(frame,.12+.76*uv).rgb;
          sum+=log2(clamp(dot(c,vec3(.2126,.7152,.0722)),.018,2.8));
        }
        float goal=clamp(exp2((-2.3-sum/35.)*.092),.81,1.17);
        float old=initial?1.:texture2D(last,vec2(.5)).r;
        float gain=mix(old,goal,1.-exp(-dt*(goal<old?3.8:1.15)));
        gl_FragColor=vec4(locked?1.:gain,0.,0.,1.);
      }`,
    }),
  )
  return (renderer: T.WebGLRenderer, image: T.Texture, dt: number, lock: boolean) => {
    u.frame.value = image
    u.last.value = prev.texture
    u.dt.value = dt
    u.locked.value = locked || lock
    u.initial.value = first
    const prior = renderer.getRenderTarget()
    renderer.setRenderTarget(next)
    quad.render(renderer)
    renderer.setRenderTarget(prior)
    first = false
    const swap = prev
    prev = next
    next = swap
    return prev.texture
  }
}
