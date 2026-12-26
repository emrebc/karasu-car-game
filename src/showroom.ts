import * as T from 'three'

// A photographic light tent in linear HDR. Convolve it once per studio,
// not once per model. Large fabric panels create long reflections and the
// gaps between panels keep the edge of a dark car visible against the floor.
export function showroom(renderer: T.WebGLRenderer, scene: T.Scene, sky: T.Texture) {
  const room = new T.Scene()
  const dome = new T.Mesh(
    new T.SphereGeometry(12, 32, 18),
    new T.ShaderMaterial({
      side: T.BackSide,
      uniforms: { sky: { value: sky } },
      vertexShader: `
  varying vec3 ray;
  void main(){
    ray=position;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`,
      fragmentShader: `
    uniform sampler2D sky;
  varying vec3 ray;
  float strip(float x,float halfSize,float feather){
    return 1.-smoothstep(halfSize-feather,halfSize+feather,abs(x));
  }
  void main(){
    vec3 d=normalize(ray);
    vec3 cool=vec3(.84,.936,1.),warm=vec3(1.,.949,.872);
    float h=d.y;
    float x=abs(d.x);
    vec3 light=cool*(.012+.034*smoothstep(-.01,.54,h));
    // Floor bounce under the black cloth surrounding the car.
    light+=cool*(.135*strip(h+.42,.165,.156)+.021*max(0.,-h));
    // Long horizontal edge lighting on each side and a softer rear cove.
    light+=mix(warm,cool,.52+.47*d.x)*(
        1.68*strip(h-.161,.096,.09)*smoothstep(.15,.96,x)*smoothstep(-.88,.04,d.z)
       +1.4*strip(h-.22,.136,.13)*smoothstep(.18,.96,d.z)
       +1.55*strip(h-.54,.072,.06)*smoothstep(.4,.94,x));
    vec2 p=d.xz/max(.001,h);
    if(h>0.){
      float silk=strip(p.x+.09,.88,.123)*strip(p.y,1.69,.24);
      light+=mix(warm,cool,.46+.35*d.z)*silk*(.11+1.65*smoothstep(-.51,.8,p.x));
      light+=warm*3.6*strip(p.x+1.18,.095,.089)*strip(p.y+.22,1.38,.12);
      light+=cool*4.2*strip(p.y-1.94,.108,.076)*strip(p.x,1.56,.22);
    }
    // The two vertical cards lift the front corners and the wheel faces.
    light+=warm*4.7*strip(d.x+.45,.065,.04)*strip(h-.34,.29,.079)*smoothstep(.38,.8,-d.z);
    light+=cool*4.1*strip(d.x-.31,.045,.035)*strip(h-.28,.22,.048)*smoothstep(.51,.83,d.z);

    light+=cool*2.78*strip(d.z-.48,.09,.076)*strip(h+.036,.223,.163)*smoothstep(.36,.75,-d.x);
    light+=warm*1.52*strip(d.z+.62,.28,.26)*strip(h+.009,.18,.154)*smoothstep(.29,.68,d.x);
    light+=cool*1.1*strip(h+.042,.055,.045)*smoothstep(.62,.81,-d.z);
    // Let the same sky and horizon reflect in the preview and road paint.
    vec2 uv=vec2(atan(d.z,d.x)*.15915494+.5,asin(clamp(d.y,-1.,1.))*.31830989+.5);
    vec3 street=texture2D(sky,uv).rgb;
    gl_FragColor=vec4(light*.69+min(street,vec3(3.))*vec3(.48,.47,.45),1.);
  }`,
    }),
  )
  room.add(dome)
  const pm = new T.PMREMGenerator(renderer)
  scene.environment = pm.fromScene(room, 0.009).texture
  scene.environmentIntensity = 0.76
  pm.dispose()
  dome.geometry.dispose()
  dome.material.dispose()
  const key = new T.DirectionalLight(0xfff1e2, 1.98)
  key.position.set(-5, 7, -3)
  const rim = new T.DirectionalLight(0xe1edff, 1.12)
  rim.position.set(4, 3, 3)
  scene.add(key, rim)
}

// Reduce the reflection of the softboxes on the cabin glass only.
export function studioGlass(root: T.Group, environment: T.Texture | null) {
  root.traverse((object) => {
    if (!(object instanceof T.Mesh)) return
    const m = object.material
    if (m instanceof T.MeshPhysicalMaterial && m.transparent && m.opacity > 0.45) {
      m.envMap = environment
      m.envMapIntensity = 0.54
    }
  })
}
