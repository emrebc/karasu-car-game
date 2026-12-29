declare module 'n8ao' {
  import type { Scene, Camera, WebGLRenderer, WebGLRenderTarget, DepthTexture } from 'three'
  export class N8AOPostPass {
    constructor(scene: Scene, camera: Camera, width: number, height: number)
    configuration: Record<string, unknown>
    setSize(w: number, h: number): void
    setDepthTexture(t: DepthTexture): void
    render(renderer: WebGLRenderer, input: WebGLRenderTarget, output: WebGLRenderTarget): void
  }
}
