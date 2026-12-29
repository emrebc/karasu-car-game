import { mobileRender } from './mobile-render'
import { trafficJitter } from './plates'
import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// Render linear radiance throughout. Only the final pass maps to the display.
// Each sample is tied to the physical drawing buffer, not the CSS viewport.
const vertexShader = `
varying vec2 vUv;
void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`
const common = `
varying vec2 vUv;
uniform sampler2D image, zBuffer;
uniform vec2 pixel;
uniform vec2 rangeZ;
float viewDepth(float z) {
  return rangeZ.x * rangeZ.y / (rangeZ.y * (1.-z) + rangeZ.x * z);
}
float depthAt(vec2 uv){ return viewDepth(texture2D(zBuffer,uv).r); }
float lightness(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
`

// Depth-only hemisphere occlusion. Choose derivatives from the nearer surface
// at discontinuities so a car silhouette doesn't project a dark halo into sky.
const occlusion =
  common +
  `
uniform vec2 lens;
uniform float phase;
vec3 positionAt(vec2 uv){
  return vec3((uv*2.-1.)*lens,-1.)*depthAt(uv);
}
void main(){
  vec2 uv=(floor(vUv/pixel)+.5)*pixel;
  vec3 p=positionAt(uv);
  float z=-p.z;
  if(z>85.){gl_FragColor=vec4(1.,z,0.,1.);return;}
  vec2 dx=vec2(pixel.x,0.),dy=vec2(0.,pixel.y);
  vec3 r=positionAt(uv+dx)-p,l=p-positionAt(uv-dx);
  vec3 t=positionAt(uv+dy)-p,b=p-positionAt(uv-dy);
  vec3 normal=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
  float theta=6.2831853*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))+phase);
  vec2 angle=vec2(cos(theta),sin(theta));
  float radius=clamp(.12+z*.023,.16,.68);
  float pixels=clamp(radius/(2.*lens.y*z*pixel.y),3.,48.);
  float occ=0.;
  for(int i=0;i<10;i++){
    vec2 offset=angle*(1.5+pixels*(float(i)+.5)*.096);
    vec3 delta=positionAt(uv+floor(offset+.5)*pixel)-p;
    float d2=dot(delta,delta);
    float projected=max(0.,dot(delta,normal)-.002-.0005*z);
    occ+=projected*inversesqrt(.00001+d2)*max(0.,1.-d2/(radius*radius));
    angle=mat2(-.73737,.67549,-.67549,-.73737)*angle;
  }
  gl_FragColor=vec4(1.-min(.38,occ*.14)*(1.-smoothstep(36.,85.,z)),z,0.,1.);
}`

// Current clip -> world -> previous clip. The rigid car has a separate
// transform, otherwise chase-camera motion drags its paint across the road.
const reprojection = `
uniform mat4 clipWorld, oldVP, objectInverse, oldObjectVP;
uniform vec3 boxMin, boxMax;
uniform bool valid;
uniform vec2 jitterDelta;
vec3 previous(vec2 uv,float depth,out bool vehicle){
  vec4 w=clipWorld*vec4(uv*2.-1.,depth*2.-1.,1.);
  w/=w.w;
  vec4 local=objectInverse*w;
  vehicle=all(greaterThan(local.xyz,boxMin)) && all(lessThan(local.xyz,boxMax));
  vec4 p=vehicle?oldObjectVP*local:oldVP*w;
  return vec3(p.xy/max(.001,p.w)*.5+.5,p.w);
}`
const temporal =
  common +
  reprojection +
  `
uniform sampler2D history, contact;
uniform float contactGain;
vec3 encode(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),c.r-c.b,c.g-.5*(c.r+c.b));}
vec3 decode(vec3 c){return vec3(c.x+.5*(c.y-c.z),c.x+.5*c.z,c.x-.5*(c.y+c.z));}
// Five bilinear fetches approximate the separable Catmull-Rom kernel.
// Never sharpen the stored depth, which is used for occlusion rejection.
vec3 cubicHistory(vec2 uv) {
  vec2 p=uv/pixel-.5, f=fract(p), g=1.-f;
  vec2 start=(floor(p)+.5)*pixel;
  vec2 left=-.5*f*g*g, right=-.5*f*f*g;
  vec2 mid=1.-left-right, t=f*f*(1.5-f)+.5*f;
  vec2 m=start+pixel*t/mid;
  vec3 sum=texture2D(history,m).rgb*(mid.x*mid.y);
  sum+=texture2D(history,vec2(start.x-pixel.x,m.y)).rgb*(left.x*mid.y);
  sum+=texture2D(history,vec2(start.x+2.*pixel.x,m.y)).rgb*(right.x*mid.y);
  sum+=texture2D(history,vec2(m.x,start.y-pixel.y)).rgb*(left.y*mid.x);
  sum+=texture2D(history,vec2(m.x,start.y+2.*pixel.y)).rgb*(right.y*mid.x);
  return max(vec3(0.),sum/(mid.x+mid.y-mid.x*mid.y));
}
float contactAt(float z) {
  if(contactGain<=0.||z>85.)return 1.;
  float sum=0.,weight=0.;
  for(int i=0;i<4;i++){
    vec2 d=vec2(i%2,i/2)*2.-1.;
    vec2 a=texture2D(contact,vUv+d*pixel).rg;
    float w=1./(1.+abs(z-a.y)*45./max(1.,z*.15));
    weight+=w;sum+=a.x*w;
  }
  return mix(1.,(sum+.15)/(weight+.15),contactGain);
}
void main(){
  float depth=texture2D(zBuffer,vUv).r;
  float z=viewDepth(depth);
  vec4 rawPixel=texture2D(image,vUv);
  vec3 c=rawPixel.rgb;
  // Traffic moves independently of both the camera and the player. The
  // opaque pass tags its coverage so it cannot accumulate road history.
  float trafficCoverage=clamp(4.*(1.-rawPixel.a),0.,1.);
  float ao=contactAt(z);
  vec3 result=c*ao;
  if(valid){
    bool vehicle;
    vec3 prev=previous(vUv,depth,vehicle);
    vec4 h=texture2D(history,prev.xy);
    vec2 velocity=(prev.xy-vUv-jitterDelta)/pixel;
    float diff=abs(prev.z-h.a);
    float accept=1.-smoothstep(.012+.008*z,.045+.045*z,diff);
    if(depth>=1. && h.a>rangeZ.y*.94)accept=1.;
    if(prev.z<=0.||any(greaterThan(abs(prev.xy-.5),vec2(.499))))accept=0.;
    // With subpixel motion a bilinear history depth spans unrelated surfaces
    // along silhouettes. Keep bounded colour history for these coverage samples.
    float still=1.-smoothstep(.45,1.8,length(velocity));
    if(prev.z>0. && all(lessThan(abs(prev.xy-.5),vec2(.499))))accept=max(accept,.86*still);
    if(accept>.2 && contactGain>0. && (vehicle || still>.1))
      h.rgb=mix(h.rgb,cubicHistory(prev.xy),contactGain*.86);
    vec3 base=encode(c);
    vec3 lo=base,hi=base;
    for(int i=0;i<4;i++){
      vec2 dir=i<2?vec2(1.,0.):vec2(0.,1.);
      vec3 tap=encode(texture2D(image,vUv+dir*pixel*(i%2==0?1.:-1.)).rgb);
      lo=min(lo,tap);hi=max(hi,tap);
    }
    vec3 margin=(hi-lo)*.035+vec3(.003);
    vec3 hist=decode(clamp(encode(h.rgb),lo*ao-margin,hi*ao+margin));
    float reactive=abs(lightness(h.rgb-result))/(.09+lightness(h.rgb+result));
    float weight=mix(.89,vehicle?.60:.50,smoothstep(.2,9.,length(velocity)));
    weight*=1.-mix(.69,.17,still)*smoothstep(.13,.74,reactive);
    result=mix(result,hist,weight*accept*(1.-trafficCoverage));
  }
  gl_FragColor=vec4(max(result,vec3(0.)),z);
}`
// Soft-knee highlights and two separable, linearly filtered Gaussian passes.
const bright =
  common +
  `
void main(){
  vec3 sum=vec3(0.);
  for(int i=0;i<4;i++){
    vec3 c=texture2D(image,vUv+pixel*(vec2(i%2,i/2)*2.-1.)).rgb;
    float l=lightness(c);
    sum+=min(c,vec3(12.))*smoothstep(.75,2.2,l);
  }
  gl_FragColor=vec4(sum*.25,1.);
}`
const blur =
  common +
  `
uniform vec2 stepUV;
void main(){
  // Pair adjacent taps of a 13-tap Gaussian. No holes between pairs.
  vec3 c=texture2D(image,vUv).rgb*.17397;
  for(int i=0;i<3;i++){
    vec2 d=stepUV*(i==0?1.4296:i==1?3.3404:5.2612);
    c+=(texture2D(image,vUv+d).rgb+texture2D(image,vUv-d).rgb)*(i==0?.27719:i==1?.11272:.023105);
  }
  gl_FragColor=vec4(c,1.);
}`
const output =
  common +
  reprojection +
  `
uniform sampler2D glow;
uniform float shutter, rain, bloom;
uniform sampler2D coverage;
uniform bool studio;
void main(){
  vec4 center=texture2D(image,vUv);
  vec3 c=center.rgb;
  float mask=studio?1.:texture2D(coverage,vUv).a;
  if(shutter>0. && valid && mask>.94){
    bool vehicle;
    vec3 prev=previous(vUv,texture2D(zBuffer,vUv).r,vehicle);
    vec2 motion=(prev.xy-vUv-jitterDelta)*shutter;
    float distancePx=length(motion/pixel);
    if(!vehicle && prev.z>0. && distancePx>.65){
      motion*=min(1.,16./distancePx);
      float weight=1.;
      for(int i=0;i<6;i++){
        vec4 s=texture2D(image,vUv+motion*((float(i)-2.5)/5.));
        float k=1.-smoothstep(.02,.15,abs(s.a-center.a)/max(.1,center.a));
        c+=s.rgb*k;weight+=k;
      }
      c/=weight;
    }
  }
  if(!studio){
    vec3 north=texture2D(image,vUv+vec2(0.,pixel.y)).rgb;
    vec3 south=texture2D(image,vUv-vec2(0.,pixel.y)).rgb;
    vec3 east=texture2D(image,vUv+vec2(pixel.x,0.)).rgb;
    vec3 west=texture2D(image,vUv-vec2(pixel.x,0.)).rgb;
    vec3 lo=min(center.rgb,min(min(north,south),min(east,west)));
    vec3 hi=max(center.rgb,max(max(north,south),max(east,west)));
    float contrast=lightness(hi-lo)/(.08+lightness(hi+lo));
    vec3 residual=center.rgb-(north+south+east+west)*.25;
    // Recover local material contrast, keeping high-contrast edges unsharpened.
    float sharp=.41*(1.-smoothstep(.26,.70,contrast))+.33*(1.-smoothstep(.08,.30,contrast));
    c=max(vec3(0.),c+clamp(residual*sharp,-c*.22,c*.22));
    // Soften subpixel power lines where depth rejection is unavoidable.
    if(mask<.61){
      c=max(vec3(.0001),center.rgb+clamp(residual*.12,-.10,.10));
    }else if(contrast>.56){
      vec2 diagonal=pixel*vec2(1.,-1.);
      vec3 a=texture2D(image,vUv+pixel).rgb;
      vec3 b=texture2D(image,vUv-pixel).rgb;
      vec3 d=texture2D(image,vUv+diagonal).rgb;
      vec3 e=texture2D(image,vUv-diagonal).rgb;
      // Minimise the sum of luminance errors along the candidate tangent.
      vec3 tangent=east+west;
      float score=lightness(abs(east-center.rgb)+abs(west-center.rgb));
      float y=lightness(abs(north-center.rgb)+abs(south-center.rgb));
      if(y<score){score=y;tangent=north+south;}
      float u=lightness(abs(a-center.rgb)+abs(b-center.rgb));
      if(u<score){score=u;tangent=a+b;}
      if(lightness(abs(d-center.rgb)+abs(e-center.rgb))<score)tangent=d+e;
      vec3 filtered=.38*tangent+.06*(north+south+east+west);
      c=mix(c,filtered,.34*smoothstep(.56,.95,contrast));
    }
  }
  float alpha=studio?center.a:1.;
  if(studio)c/=max(.001,alpha);
  if(bloom>0.)c+=bloom*texture2D(glow,vUv).rgb;
  float l=lightness(c);
  c=mix(c,vec3(l),rain*.21)*mix(vec3(1.),vec3(.86,.91,.96),rain);
  vec2 r=vUv-.5;
  if(!studio)c*=1.-.10*smoothstep(.11,.52,dot(r,r));
  gl_FragColor=vec4(c,alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <dithering_fragment>
  gl_FragColor.rgb*=alpha;
}`

interface Motion {
  root: T.Object3D
  spec: { front: number; length: number; width: number; height: number }
  speed: number
  dt: number
  mode: number
  weather: number
  quality: number
}

function buffer(depth = false) {
  return new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthBuffer: depth,
    depthTexture: depth ? new T.DepthTexture(1, 1, T.UnsignedIntType) : null,
  })
}

export function film(renderer: T.WebGLRenderer, studio = false) {
  const supported =
    renderer.extensions.has('EXT_color_buffer_float') ||
    renderer.extensions.has('EXT_color_buffer_half_float')
  const raw = buffer(true),
    contact = buffer(),
    lightA = buffer(),
    lightB = buffer()
  let previous = buffer(),
    next = buffer()
  const size = new T.Vector2(),
    lastJitter = new T.Vector2(),
    jitter = new T.Vector2()
  const lastObject = new T.Matrix4(),
    lastVP = new T.Matrix4(),
    vp = new T.Matrix4()
  const uniforms = {
    pixel: { value: new T.Vector2() },
    rangeZ: { value: new T.Vector2() },
    lens: { value: new T.Vector2() },
    image: { value: raw.texture },
    coverage: { value: raw.texture },
    zBuffer: { value: raw.depthTexture },
    history: { value: previous.texture },
    contact: { value: contact.texture },
    glow: { value: lightA.texture },
    stepUV: { value: new T.Vector2() },
    phase: { value: 0 },
    valid: { value: false },
    contactGain: { value: 1 },
    studio: { value: studio },
    boxMin: { value: new T.Vector3() },
    boxMax: { value: new T.Vector3() },
    oldObjectVP: { value: new T.Matrix4() },
    objectInverse: { value: new T.Matrix4() },
    oldVP: { value: lastVP },
    clipWorld: { value: new T.Matrix4() },
    jitterDelta: { value: new T.Vector2() },
    shutter: { value: 0 },
    rain: { value: 0 },
    bloom: { value: 0 },
  }
  function pass(fragmentShader: string, final = false) {
    return new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
      toneMapped: final,
      dithering: final,
      blending: T.NoBlending,
    })
  }
  const ao = pass(occlusion),
    resolve = pass(temporal),
    threshold = pass(bright),
    scatter = pass(blur)
  const display = pass('#include <common>\n#include <dithering_pars_fragment>\n' + output, true)
  const quad = new FullScreenQuad(display)
  const motionPreference = matchMedia('(prefers-reduced-motion: reduce)')
  const samples = [
    [0, -1 / 6],
    [-0.25, 1 / 6],
    [0.25, -7 / 18],
    [-0.375, -1 / 18],
    [0.125, 5 / 18],
    [-0.125, -5 / 18],
    [0.375, 1 / 18],
    [-0.4375, 7 / 18],
  ]
  let tick = 0,
    lastMode = -1,
    lastWeather = -1,
    lastRoot: T.Object3D | undefined
  const previousDirection = new T.Vector3(),
    direction = new T.Vector3()
  const previousPosition = new T.Vector3()
  function reset() {
    tick = 0
  }
  function draw(material: T.ShaderMaterial, target: T.WebGLRenderTarget | null, input: T.Texture) {
    uniforms.image.value = input
    quad.material = material
    renderer.setRenderTarget(target)
    quad.render(renderer)
  }
  // Match the drive pass: the default canvas would compile different
  // tone mapping and output colour variants. Include hidden effects and
  // off-screen landmarks, without moving the camera or stepping the game.
  async function prewarm(scene: T.Scene, camera: T.PerspectiveCamera, landmarks: Map<number, T.Group>) {
    const previousTarget = renderer.getRenderTarget()
    let pending: Promise<T.Object3D>
    try {
      if (stats.hdr) renderer.setRenderTarget(raw)
      pending = renderer.compileAsync(scene, camera)
    } finally {
      renderer.setRenderTarget(previousTarget)
    }
    await pending
    // Some drivers defer native pipeline creation until the first actual
    // draw. Exercise landmark meshes in both HDR sample counts off screen.
    if (stats.hdr && !mobileRender && landmarks.size) {
      const saved = new Map<T.Object3D, [boolean, boolean]>()
      const auto = renderer.shadowMap.autoUpdate
      try {
        renderer.shadowMap.autoUpdate = false
        for (const root of landmarks.values()) root.traverse((obj) => {
          saved.set(obj, [obj.visible, obj.frustumCulled])
          obj.visible = true
          obj.frustumCulled = false
        })
        for (const samples of renderer.capabilities.maxSamples >= 4 ? [0, 4] : [0]) {
          const small = new T.WebGLRenderTarget(8, 8, { type: raw.texture.type, samples })
          try {
            renderer.setRenderTarget(small)
            renderer.render(scene, camera)
          } finally {
            renderer.setRenderTarget(previousTarget)
            small.dispose()
          }
        }
      } finally {
        renderer.shadowMap.autoUpdate = auto
        for (const [obj, [visible, culled]] of saved) {
          obj.visible = visible
          obj.frustumCulled = culled
        }
      }
    }
    // Three r187 defers link diagnostics and attribute/uniform discovery
    // until first use, even after compileAsync. Cache them while loading.
    for (const program of renderer.info.programs ?? []) program.getUniforms()
  }
  const stats = { hdr: supported, temporal: false, contact: false, blur: 0, bloom: 0, calls: 0, triangles: 0 }
  function render(scene: T.Scene, camera: T.PerspectiveCamera, m?: Motion) {
    const economy = m?.quality === 2
    if (!supported || economy) {
      if (stats.hdr) release()
      reset()
      renderer.render(scene, camera)
      Object.assign(stats, {
        hdr: false,
        temporal: false,
        contact: false,
        blur: 0,
        bloom: 0,
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
      })
      return
    }
    renderer.getDrawingBufferSize(size)
    const w = size.x,
      h = size.y,
      u = uniforms
    if (!w || !h) return
    const msaa =
      (studio || (m?.quality === 1 && w * h < 2600000)) && renderer.capabilities.maxSamples >= 4 ? 4 : 0
    if (w !== raw.width || h !== raw.height || raw.samples !== msaa) {
      if (raw.samples !== msaa) raw.dispose()
      raw.samples = msaa
      raw.setSize(w, h)
      if (!studio) {
        previous.setSize(w, h)
        next.setSize(w, h)
        contact.setSize(Math.ceil(w / 2), Math.ceil(h / 2))
      }
      lightA.setSize(Math.ceil(w / 4), Math.ceil(h / 4))
      lightB.setSize(lightA.width, lightA.height)
      reset()
    }
    const doContact = !studio
    camera.updateMatrixWorld()
    camera.getWorldDirection(direction)
    u.pixel.value.set(1 / w, 1 / h)
    u.rangeZ.value.set(camera.near, camera.far)
    const projection = camera.projectionMatrix.elements
    u.lens.value.set(1 / projection[0], 1 / projection[5])
    const baseX = projection[8],
      baseY = projection[9]
    if (m) {
      if (
        m.mode !== lastMode ||
        m.weather !== lastWeather ||
        lastRoot !== m.root ||
        m.dt > 0.08 ||
        direction.dot(previousDirection) < 0.965 ||
        camera.position.distanceToSquared(previousPosition) > 25
      )
        reset()
      lastMode = m.mode
      lastWeather = m.weather
      lastRoot = m.root
      previousDirection.copy(direction)
      previousPosition.copy(camera.position)
      const sample = samples[tick % 8]
      jitter.set(sample[0] / w, sample[1] / h)
      projection[8] -= 2 * jitter.x
      projection[9] -= 2 * jitter.y
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
      u.jitterDelta.value.subVectors(lastJitter, jitter)
      lastJitter.copy(jitter)
      u.phase.value = (tick % 8) * 0.125
      vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      u.clipWorld.value.copy(vp).invert()
      const { width, front, length, height } = m.spec
      u.boxMin.value.set(-width * 0.57, 0.025, -front - 0.04)
      u.boxMax.value.set(width * 0.57, height + 0.08, length - front + 0.04)
      u.oldObjectVP.value.multiplyMatrices(lastVP, lastObject)
      u.rain.value = Number(m.weather === 2)
      u.shutter.value =
        !mobileRender && !motionPreference.matches && tick > 0
          ? T.MathUtils.smoothstep(m.speed, 7, 32) * Math.min(0.65, 0.007 / Math.max(m.dt, 0.001))
          : 0
    }
    u.valid.value = tick > 0 && !studio
    u.contactGain.value = doContact ? 1 : 0
    u.bloom.value = studio ? 0.045 : 0.068
    renderer.setRenderTarget(raw)
    if (m) trafficJitter.value.copy(jitter)
    try {
      renderer.render(scene, camera)
    } finally {
      trafficJitter.value.set(0, 0)
    }
    let color = raw.texture
    if (m) {
      projection[8] = baseX
      projection[9] = baseY
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
      u.objectInverse.value.copy(m.root.matrixWorld).invert()
      if (doContact) draw(ao, contact, raw.texture)
      u.history.value = previous.texture
      draw(resolve, next, raw.texture)
      color = next.texture
      const swap = previous
      previous = next
      next = swap
      tick++
    }
    draw(threshold, lightA, color)
    u.stepUV.value.set(1 / lightA.width, 0)
    draw(scatter, lightB, lightA.texture)
    u.stepUV.value.set(0, 1 / lightA.height)
    draw(scatter, lightA, lightB.texture)
    draw(display, null, color)
    if (m) {
      lastVP.copy(vp)
      lastObject.copy(m.root.matrixWorld)
    }
    stats.calls = renderer.info.render.calls
    stats.triangles = renderer.info.render.triangles
    stats.hdr = true
    stats.temporal = u.valid.value
    stats.contact = doContact
    stats.blur = u.shutter.value
    stats.bloom = u.bloom.value
  }
  function release() {
    reset()
    for (const target of [raw, previous, next, contact, lightA, lightB]) target.dispose()
  }
  return { render, reset, release, stats, prewarm }
}
