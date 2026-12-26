import { mobileRender } from './mobile-render'
import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// One panorama shared by the three optical apertures and the optional HUD.
// An independent rear pass keeps traffic visible outside the main frustum.
export function rearView(renderer: T.WebGLRenderer, scene: T.Scene) {
  const camera = new T.PerspectiveCamera(48, 2.5, 0.22, mobileRender ? 145 : 310)
  const target = new T.WebGLRenderTarget(mobileRender ? 400 : 640, mobileRender ? 160 : 256, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  target.texture.name = 'Dikiz • canlı arka görüş'
  const quad = new FullScreenQuad(
    new T.ShaderMaterial({
      uniforms: { feed: { value: target.texture } },
      depthTest: false,
      depthWrite: false,
      transparent: true,
      vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `
    uniform sampler2D feed;
    varying vec2 v;
    void main(){
      vec2 corner=abs((v-.5)*vec2(4.,1.))-vec2(1.88,.38);
      float d=length(max(corner,0.))-.12;
      float aa=max(fwidth(d),.003);
      vec3 image=texture2D(feed,vec2(.5,.46)+(v-.5)*vec2(-.90,.5625)).rgb;
      vec3 rgb=mix(image*vec3(.88,.95,1.),vec3(.008,.009,.012),smoothstep(-.038-aa,-.038+aa,d));
      gl_FragColor=vec4(rgb,1.-smoothstep(-aa,0.,d));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
  )
  const size = new T.Vector2(),
    viewport = new T.Vector4(),
    previous = new T.Vector3()
  let last = -Infinity,
    active: T.Group | undefined
  function capture(root: T.Group, t: number, detailed: boolean, slow: boolean) {
    const interval = mobileRender && !detailed ? 0.25 : slow ? 0.1 : detailed ? 1 / 30 : 1 / 12
    if (active === root && t - last < interval && previous.distanceToSquared(root.position) < 25)
      return
    if (active !== root) {
      active = root
      const glass = root.getObjectByName('Dikiz aynaları') as T.Mesh<T.BufferGeometry, T.Material>
      glass.userData.feed.value = target.texture
      glass.material.needsUpdate = true
    }
    last = t
    previous.copy(root.position)
    const body = root.children[0]
    camera.position.set(0, 1.16, 1.85)
    body.localToWorld(camera.position)
    body.getWorldQuaternion(camera.quaternion)
    camera.rotateY(Math.PI)
    camera.rotateX(-0.045)
    const old = renderer.getRenderTarget(),
      shadows = renderer.shadowMap.autoUpdate,
      visible = root.visible
    try {
      root.visible = false
      renderer.shadowMap.autoUpdate = false
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
    } finally {
      renderer.setRenderTarget(old)
      renderer.shadowMap.autoUpdate = shadows
      root.visible = visible
    }
  }
  function show() {
    renderer.getSize(size)
    renderer.getViewport(viewport)
    const w = Math.round(Math.min(392, size.x * 0.38, size.y * 0.54) / 4) * 4
    const clear = renderer.autoClear
    try {
      renderer.autoClear = false
      renderer.setViewport(Math.round((size.x - w) / 2), Math.round(size.y * 0.97 - w / 4), w, w / 4)
      quad.render(renderer)
    } finally {
      renderer.setViewport(viewport)
      renderer.autoClear = clear
    }
  }
  return { capture, show }
}
