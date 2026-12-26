import * as T from 'three'
import { createImportedCar, loadModel } from './imported-car.ts'

const template = await loadModel('juniper.glb')
// Dimensions of the adapted mesh, with origin halfway between both axles.
export const spec = {
  id: 'juniper',
  name: 'Tesla Model Y',
  generation: 'Juniper',
  electric: true,
  length: 4.794,
  width: 1.946,
  height: 1.65,
  wheelbase: 2.9048,
  front: 2.364,
  colors: [
    ['Glacier Blue', 'PB01', '#91b2c9'],
    ['Pearl White Multi-Coat', 'PPSW', '#f0f0ef'],
    ['Quicksilver', 'PN00', '#989ea3'],
    ['Stealth Gray', 'PN01', '#484f58'],
    ['Diamond Black', 'PX02', '#15171b'],
    ['Ultra Red', 'PR01', '#ac1224'],
  ],
  sources: [
    'https://sketchfab.com/3d-models/2025-tesla-model-y-619601e7800d418da5922c4fa7833f74',
    'https://github.com/aditano/tesla-studio/tree/main/public/models/juniper',
  ],
}
export function createCar(scene: T.Scene) {
  const car = createImportedCar(scene, template, spec, 0.8065, 0.3689)
  // Repeat one 3.49 mm perforation. Mipmaps average the holes at a distance.
  // Project in vehicle space so the pattern follows both cushion and backrest.
  car.root.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh) || mesh.userData.finishKey !== 'Perfore') return
    const positions = mesh.geometry.getAttribute('position')
    const uv = new T.BufferAttribute(new Float32Array(positions.count * 2), 2)
    const v = new T.Vector3()
    const repeat = 1800 / (2 * Math.PI)
    for (let i = 0; i < positions.count; i++) {
      v.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld)
      uv.setXY(i, v.x * repeat, (v.y - v.z) * repeat)
    }
    mesh.geometry.setAttribute('uv', uv)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 32
    const ctx = canvas.getContext('2d')!
    const hole = ctx.createRadialGradient(16, 16, 2, 16, 16, 5)
    hole.addColorStop(0, '#505050')
    hole.addColorStop(1, '#ffffff')
    ctx.fillStyle = hole
    ctx.fillRect(0, 0, 32, 32)
    const leather = new T.CanvasTexture(canvas)
    leather.wrapS = leather.wrapT = T.RepeatWrapping
    leather.anisotropy = 4
    mesh.material.map = leather
  })
  return car
}
