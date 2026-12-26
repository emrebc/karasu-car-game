import * as T from 'three'

// The two sides can pick up different amounts of road spray in a turn.
// Keep residues on the car (including when it is stationary) until rain
// removes them. The indoor studio always starts with clean panels.
const state = { value: new T.Vector3(0, 0, 0.52) }
export function updateFinish(dt: number, speed: number, lateral: number, onRoad: boolean, weather: number) {
  const v = state.value,
    travel = Math.min(speed, 42) * dt
  const water = weather === 1 ? 0 : weather === 2 ? 1 : weather === 3 ? 0.31 : 0.62
  const pickUp = travel * (onRoad ? 0.00022 + 0.00034 * water : 0.004)
  const rinse = dt * (weather === 2 ? 0.033 : 0.0004)
  const corner = T.MathUtils.clamp(lateral, -1, 1) * 0.47
  v.x = T.MathUtils.clamp(v.x + pickUp * (1 + corner) - rinse * v.x, 0, 1)
  v.y = T.MathUtils.clamp(v.y + pickUp * (1 - corner) - rinse * v.y, 0, 1)
  v.z += (water - v.z) * (1 - Math.exp(-dt * (weather === 1 ? 0.42 : 1.7)))
}
export function resetFinish() {
  state.value.set(0, 0, 0.52)
}

export function bodyFinish(
  body: T.Group,
  paint: T.Material,
  glass: T.Material,
  height: number,
  axle: number,
) {
  body.updateMatrixWorld(true)
  const point = new T.Vector3()
  body.traverse((o) => {
    if (!(o instanceof T.Mesh) || (o.material !== paint && o.material !== glass)) return
    const geometry = o.geometry as T.BufferGeometry
    const pos = geometry.attributes.position
    const local = new T.BufferAttribute(new Float32Array(pos.count * 3), 3)
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld)
      local.setXYZ(i, point.x, point.y, point.z)
    }
    geometry.setAttribute('panelPoint', local)
  })
  for (const m of [paint, glass]) {
    const windshield = m === glass
    const key = m.customProgramCacheKey(),
      compile = m.onBeforeCompile.bind(m)
    m.customProgramCacheKey = () => key + (windshield ? '-windshield' : '-enamel')
    m.onBeforeCompile = (s, renderer) => {
      compile(s, renderer)
      if (m.userData.exterior) s.fragmentShader = '#define EXTERIOR_DETAIL\n' + s.fragmentShader
      s.uniforms.panelState = m.userData.exterior ? state : { value: new T.Vector3() }
      s.uniforms.panelSize = { value: new T.Vector2(height, axle) }
      s.vertexShader =
        'attribute vec3 panelPoint;varying vec3 panel;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npanel=panelPoint;')
      s.fragmentShader =
        'varying vec3 panel;uniform vec3 panelState;uniform vec2 panelSize;\n' + s.fragmentShader
      // Use the physical normal after the rain detail has been applied.
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <lights_physical_fragment>',
          `
        float elevation=panel.y/panelSize.x;
        float viewDot=clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
        float rim=pow(1.-viewDot,3.);
        ${
          windshield
            ? `
          float rail=smoothstep(.78,.95,elevation);
          diffuseColor.a=clamp(.51+.33*rim+rail*.16,.42,.91);
          diffuseColor.rgb*=mix(vec3(.84,.93,1.),vec3(.38,.46,.54),rail);
          roughnessFactor=max(.052,roughnessFactor*.69);
        `
            : `
          float wetPanel=panelState.z;
          float soil=mix(panelState.x,panelState.y,step(0.,panel.x));
          float wake=exp(-3.9*abs(abs(panel.z)-panelSize.y));
          float skirt=(1.-smoothstep(.12,.68,elevation));
          float debris=0.;
          #ifdef EXTERIOR_DETAIL
          if(skirt>.001 && surfaceConditions.y>0.){
            vec2 p=vec2(panel.x+panel.z*.74,panel.y+panel.z*.054);
            vec4 dirt=texture2D(surfaceDetail,p*vec2(1.1,3.4));
            debris=skirt*(.05+soil*.48+wetPanel*.052)*(.46+.75*wake)*smoothstep(.19,.69,dirt.a*.55+dirt.b*.45);
          }
          #endif
          float bounce=smoothstep(.035,.58,elevation);
          diffuseColor.rgb*=mix(vec3(.53,.50,.46),vec3(.98,1.,1.02),bounce);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.145,.115,.081),debris);
          roughnessFactor=clamp(roughnessFactor+debris*.44+.048*skirt,.08,1.);
        `
        }
        #include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          ${
            windshield
              ? 'material.clearcoatRoughness=max(.05,material.clearcoatRoughness);'
              : `
            if(material.clearcoatRoughness<.32)
              material.clearcoatRoughness=clamp(material.clearcoatRoughness*.49+debris*.46,.058,.36);
            material.clearcoat*=1.-.74*debris;
          `
          }
        #endif
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        // Preserve contour detail in broad sun reflections before the global
        // display curve. Leave diffuse values below the knee unchanged.
        float peakPanel=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
        float overPanel=max(0.,peakPanel-.72);
        outgoingLight*=1.-(overPanel/max(peakPanel,.001))*(1.-1./(1.+overPanel*.64));
        #include <opaque_fragment>
      `,
        )
    }
  }
}
