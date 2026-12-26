import * as T from 'three'

import { wipers } from './wipers.ts'

export function wetWindows(body: T.Group, glass: T.Mesh[], id: string) {
  const { mesh, shape, left, right, sweep } = wipers(glass, id)
  const tick = { value: 0 },
    flow = { value: 0 },
    interior = { value: false }
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms: {
      shape: { value: shape },
      leftBlade: { value: left },
      rightBlade: { value: right },
      clock: tick,
      flow,
      interior,
    },
    vertexShader: `
    varying vec3 panel;
    void main(){
      panel=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `
    uniform float clock,flow; uniform bool interior;
    uniform vec4 shape,leftBlade,rightBlade;
    varying vec3 panel;
    vec3 randomCell(vec2 p){
      vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
      q+=dot(q,q.yzx+33.33);
      return fract((q.xxy+q.yzz)*q.zyx);
    }
    // Bead birth is fixed to the glass, never to the camera. Narrow
    // lower glints and a dark meniscus remain legible against the sky.
    vec2 drops(vec2 p,float age,float frequency){
      vec2 cell=p*frequency;
      vec3 rnd=randomCell(floor(cell));
      float birth=fract(.59*clock+rnd.z);
      vec2 d=fract(cell)-.25-.5*rnd.xy;
      d.y+=.093*birth*birth;
      d.y*=.78;
      float r=.047+.128*rnd.x*rnd.x;
      float dist=length(d)/r;
      float aa=clamp(fwidth(cell.x)/r,.12,1.);
      float film=smoothstep(0.,.23,birth)*(1.-smoothstep(.83,1.,birth));
      float a=(1.-smoothstep(1.-aa,1.+aa,dist))*film*smoothstep(.045,.16+.52*rnd.y,age);
      float glint=exp(-6.*dot(d/r-vec2(-.23,-.45),d/r-vec2(-.23,-.45)));
      return vec2(a*(.37+.17*dist),a*(.013+1.9*glint+.11*smoothstep(.41,.89,d.y/r)));
    }
    void blade(vec2 p, vec4 arm,float phase,inout float age,inout float ridge){
      vec2 d=p-arm.xy;
      float radius=length(d);
      float arc=(atan(d.y,d.x)-.026)/arm.w;
      if(arc>0.&&arc<1.&&radius>.075&&radius<arm.z){
        float t=acos(clamp(1.-2.*arc,-1.,1.))/6.283185;
        // Phase is symmetric around mid-sweep. In the parked interval
        // include the dwell in elapsed time instead of wrapping early.
        float passed=phase>=1.-t?1.-t:phase>=t?t:-.2-t;
        age=min(age,phase-passed);
        float angle=.5-.5*cos(min(1.,phase)*6.283185);
        float ahead=(arc-angle)*arm.w*radius*(phase<.5?1.:-1.);
        float streak=.56+.26*sin(radius*631.)+.18*cos(radius*1092.);
        ridge=max(ridge,streak*(.24*exp(-10.*age)+.68*exp(-abs(ahead-.011)*180.)));
      }
    }
    void main(){
      vec3 n=normalize(cross(dFdx(panel),dFdy(panel)));
      bool front=panel.z<0. && abs(n.x)<.83;
      vec2 p=vec2(panel.x*shape.w,(panel.y-shape.x-shape.y*panel.x*panel.x)/shape.z);
      float age=1.,ridge=0.;
      if(front){
        float phase=fract(clock)*1.2;
        blade(p,leftBlade,phase,age,ridge);
        blade(p,rightBlade,phase,age,ridge);
      }else p=vec2(panel.z,panel.y);
      if(!interior&&!front)discard;
      vec2 drift=front?vec2(0.,flow):vec2(flow,0.);
      vec2 bead=drops(p-drift,age,27.)+drops(p+vec2(4.1)-drift*.43,age,53.);
      float alpha=clamp(bead.x+.008+smoothstep(.045,.59,age)*.128+ridge*.5,0.,1.);
      vec3 radiance=vec3(.018,.032,.046)+vec3(.75,.89,1.)*(bead.y+ridge*.5);
      gl_FragColor=vec4(radiance,alpha*(interior?1.:.44));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })
  const panes = new T.Group()
  panes.name = 'Kokpit • silecekler ve yağmur'
  for (const m of glass) {
    const g = new T.BufferGeometry()
    const points = m.geometry.getAttribute('panelPoint')
    if (!points) continue
    g.setAttribute('position', points)
    g.setIndex(m.geometry.index)
    const pane = new T.Mesh(g, material)
    pane.layers.set(0)
    pane.renderOrder = 8
    panes.add(pane)
  }
  panes.add(mesh)
  body.add(panes)
  let last = 0
  return (inside: boolean, rain: boolean, t: number, speed: number) => {
    panes.visible = rain
    interior.value = inside
    const dt = Math.max(0, Math.min(0.1, t - last))
    last = t
    const wind = Math.min(speed / 40, 1)
    tick.value += dt * (0.83 + 0.54 * wind)
    if (rain) sweep(0.5 - 0.5 * Math.cos(Math.min(1, (tick.value % 1) * 1.2) * 2 * Math.PI))
    flow.value += dt * 0.12 * wind * wind
  }
}
