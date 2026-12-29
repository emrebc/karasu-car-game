import * as T from 'three'

// A shared set of recessed, unlabeled interiors. Their furniture and curtains
// are decorative and never supply business or address data for the map.
export function recessedRooms() {
  const canvas = document.createElement('canvas')
  const tile = 170
  canvas.width = 6 * tile
  canvas.height = 3 * tile
  const ctx = canvas.getContext('2d')!
  let seed = 8385
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  function box(x: number, y: number, w: number, h: number, c: string | CanvasGradient) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  function plant(x: number, size: number) {
    ctx.save()
    ctx.translate(x, 198)
    ctx.scale(size, size)
    box(-10, -25, 20, 25, '#875b3c')
    box(-12, -27, 24, 4, '#bf916b')
    for (let i = 0; i < 30; i++) {
      const dx = (rnd() - 0.5) * 39
      ctx.fillStyle = i % 2 ? '#2d392b' : '#546144'
      ctx.beginPath()
      ctx.ellipse(dx, -38 - rnd() * 26, 4, 10 + rnd() * 8, dx * 0.066, 0, 2 * Math.PI)
      ctx.fill()
    }
    ctx.restore()
  }
  function pendant(x: number, drop: number, width: number, cool = false) {
    const glow = ctx.createRadialGradient(x, drop, 0, x, drop + 33, 81)
    glow.addColorStop(0, cool ? '#e5f2ff9f' : '#ffe2a9ad')
    glow.addColorStop(1, '#ffda9500')
    box(0, 0, 256, 200, glow)
    box(x, 0, 1, drop, '#252828')
    box(x - width, drop - 8, width * 2, 8, '#3a3732')
    box(x - width, drop, width * 2, 4, cool ? '#f2fcff' : '#fff3c9')
  }
  function sofa(left: number, fabric: string) {
    box(left, 158, 143, 50, '#413930')
    for (let i = 0; i < 2; i++) box(left + 13 + i * 60, 143, 54, 35, fabric)
    box(left + 9, 177, 121, 10, '#736154')
  }
  function partition(left: number, width: number) {
    box(left, 28, width, 175, '#231a14')
    for (let i = 0; i < width - 5; i += 6) box(left + i, 28, 4, 175, '#825839')
  }
  // Two rows of commercial interiors and one of enclosed terraces. Reuse
  // the original texture budget while changing the silhouette of each bay.
  const finishes = [
    '#827568',
    '#71808b',
    '#8c7963',
    '#706e65',
    '#87755e',
    '#76665a',
    '#6f706e',
    '#807a72',
    '#6b7166',
    '#905e40',
    '#887870',
    '#625a56',
    '#948776',
    '#918e88',
    '#6e7774',
    '#b5a88f',
    '#5c686d',
    '#886f5c',
  ]
  for (let n = 0; n < finishes.length; n++) {
    ctx.save()
    ctx.translate((n % 6) * tile, Math.floor(n / 6) * tile)
    ctx.scale(tile / 256, tile / 256)
    ctx.beginPath()
    ctx.rect(0, 0, 256, 256)
    ctx.clip()
    const paint = ctx.createLinearGradient(0, 0, 0, 256)
    paint.addColorStop(0, '#1d2328')
    paint.addColorStop(0.48, finishes[n])
    paint.addColorStop(1, '#24221e')
    box(0, 0, 256, 256, paint)
    box(0, 199, 256, 57, '#252421')
    if (n % 3 !== 1) {
      const x = n % 2 ? 134 + rnd() * 55 : 14 + rnd() * 50
      box(x - 3, 45, 73, 154, '#373433')
      box(x, 48, 67, 151, n < 12 ? '#423d36' : '#282f38')
      box(x + 5, 55, 57, 88, n < 12 ? '#23272a' : '#5d6264')
      box(x + 55, 143, 9, 2, '#97938a')
    }
    if (n === 0 || n === 9 || n === 14) partition(49 + n * 5, 83)
    if (n === 1 || n === 7 || n === 11) {
      const bottom = [131, 173, 98][n === 1 ? 0 : n === 7 ? 1 : 2]
      box(22, 35, 212, 164, '#2f353b')
      for (let j = 0; j < 4; j++) box(25 + j * 52, 39, 48, 149, '#424e56')
      box(23, 35, 210, bottom - 35, n === 7 ? '#817568' : '#939596')
      for (let y = 39; y < bottom; y += 5) box(23, y, 210, 1, '#3637339c')
      box(23, bottom, 210, 3, '#302f32')
    }
    if (n === 2) {
      box(93, 65, 112, 107, '#442f22')
      for (let shelf = 0; shelf < 4; shelf++) {
        const y = 88 + 22 * shelf
        for (let j = 0; j < 9; j++) {
          const h = 5 + rnd() * 13
          box(98 + 11 * j, y - h, 8, h, ['#9d7956', '#725139', '#ad9979'][Math.floor(rnd() * 3)])
        }
        box(93, y, 112, 3, '#ae8b65')
      }
    }
    if (n === 4 || n === 5 || n === 10 || n === 15) {
      const count = n === 4 ? 3 : 1
      for (let i = 0; i < count; i++) {
        const x = count === 1 ? 52 : 38 + i * 64
        const w = n === 5 ? 72 : 49
        box(x + 3, 71, w, 63, '#160f0a55')
        box(x, 69, w, 63, '#3e342b')
        box(x + 4, 73, w - 8, 55, '#c2b395')
        box(x + 8, 77, w - 16, 47, i % 2 ? '#85563d' : '#5b706e')
        box(x + 8, 102 - i * 6, w - 16, 22 + i * 6, '#474f45')
      }
    }
    if (n === 0 || n === 8 || n === 9) {
      for (let i = 0; i < 3; i++) pendant(54 + i * 64, 46 + i * (n === 9 ? 9 : 2), n === 8 ? 14 : 6)
    } else if (n === 1 || n === 2 || n === 6 || n === 11) pendant(n === 2 ? 149 : 111, 40, 46, true)
    else if (n === 4 || n === 5 || n === 10 || n === 16) pendant(n === 5 ? 88 : 161, 66, 18)
    if (n === 0 || n === 2 || n === 6 || n === 9) {
      const counter = n === 2 || n === 6 ? 77 : 14
      box(counter, 157, 163, 49, '#453939')
      box(counter - 2, 153, 167, 5, n === 6 ? '#9a9991' : '#c2a17c')
      for (let j = 0; j < 9; j++) box(counter + 7 + 17 * j, 160, 1, 45, '#191918')
      if (n === 6) {
        box(131, 138, 8, 16, '#17191b')
        box(108, 113, 54, 30, '#242529')
      }
    } else if (n === 8 || n === 13) {
      for (const x of [61, 174]) {
        box(x - 29, 155, 58, 5, '#865b39')
        box(x - 2, 160, 4, 47, '#211e1b')
        box(x + 18, 141, 29, 36, '#483728')
        box(x + 19, 177, 4, 26, '#292321')
        box(x + 43, 177, 4, 26, '#292321')
      }
    } else if (n === 10 || n === 5 || n === 12 || n === 14 || n === 16)
      sofa(17 + rnd() * 64, n === 10 ? '#4b5a58' : '#947f65')
    if (n === 3 || n === 17) {
      plant(106, 1.74)
      plant(57, 0.86)
    } else if (n % 3 !== 2) plant(n % 2 ? 61 : 192, 0.7 + rnd() * 0.62)
    const veil = ctx.createLinearGradient(0, 0, 256, 0)
    veil.addColorStop(0, '#0d1013cf')
    veil.addColorStop(0.28, '#16131500')
    veil.addColorStop(0.72, '#16131500')
    veil.addColorStop(1, '#0d1013cf')
    box(0, 0, 256, 256, veil)
    ctx.restore()
  }
  const rooms = new T.CanvasTexture(canvas)
  rooms.colorSpace = T.SRGBColorSpace
  rooms.anisotropy = 4
  return rooms
}

// Project into a shallow box with an independently moving curtain. The
// structural frames remain outside the projection, fixed to the facade.
export const roomDepth = /* glsl */ `
      }else if(cell.y==5.&&cell.x==6.){
        // Entrance only. Trace the first wall, floor or ceiling in a hall
        // beyond the actual door. Glass, rails and hardware remain fixed.
        vec2 unit=clamp((fract(vMapUv*8.)-.013)/.974,0.,1.);
        vec3 e=normalize(vViewPosition),up=viewMatrix[1].xyz;
        vec3 face=normalize(vNormal);
        vec3 ray=vec3(-dot(e,normalize(cross(up,face))),-dot(e,up),max(.025,abs(dot(e,face))));
        vec3 origin=vec3((unit.x-.5)*1.94,unit.y*2.25,0.);
        float width=1.39+room*.27;
        vec3 limit=vec3(ray.x<0.?-width:width,ray.y<0.?0.:2.62,3.45);
        vec3 tt=abs(limit-origin)/max(vec3(.00001),abs(ray));
        float dist=min(tt.x,min(tt.y,tt.z));
        vec3 hit=origin+ray*dist;
        float side=width-abs(hit.x);
        float corner=min(min(hit.y,2.62-hit.y),3.45-hit.z);
        float lamp=exp(-2.2*dot(hit.xz-vec2(0.,1.72),hit.xz-vec2(0.,1.72)));
        vec3 warm=mix(vec3(.84,.86,.81),vec3(.98,.77,.51),fract(room*51.27));
        vec3 paint=warm*mix(.27,.66,smoothstep(.90,.94,hit.y));
        vec3 hall=paint;
        if(tt.y<min(tt.x,tt.z)){
          if(ray.y<0.){
            vec2 tile=abs(fract(hit.xz*1.72)-.5);
            float grout=smoothstep(.48,.50,max(tile.x,tile.y));
            hall=vec3(.38,.34,.28)*(.78+lamp-.41*grout);
            if(hit.z<.94&&abs(hit.x)<.70)hall*=.22;
          }else hall=warm*(.48+lamp*.86+3.*step(.93,lamp));
          hall*=.58+.42*smoothstep(.0,.4,min(side,3.45-hit.z));
        }else if(tt.x<tt.z){
          // Recessed mailboxes and skirting on the side walls.
          if(hit.z>.65&&hit.z<2.33&&hit.y>.86&&hit.y<1.66){
            vec2 m=fract((hit.zy-vec2(.65,.86))*vec2(2.38,5.));
            hall=vec3(.24,.21,.17)*(.38+.62*step(.04,min(m.x,m.y)));
            if(m.x>.12&&m.x<.84&&m.y>.65&&m.y<.75)hall*=.13;
          }
          hall*=.49+.51*smoothstep(0.,.31,corner);
        }else{
          float sx=abs(hit.x-.16);
          if(sx<.82&&hit.y<2.14){
            hall=vec3(.24,.23,.22)*(.53+.34*sin(hit.x*3.));
            if(sx<.014||sx>.756||hit.y>2.04)hall*=.20;
          }
          hall*=.36+.64*smoothstep(.0,.41,min(side,hit.y));
        }
        // Stairs and the side stringer sit in front of the back wall.
        float stair=(origin.y+.72)/max(.0001,.54*ray.z-ray.y);
        vec3 stepHit=origin+ray*stair;
        if(stair<dist&&stepHit.z>1.333&&abs(stepHit.x-.18)<.94){
          float riser=fract((stepHit.z-1.333)*3.33);
          hall=vec3(.5,.45,.38)*(.32+.5*smoothstep(.36,.41,riser)+.53*step(.92,riser));
          if(abs(stepHit.x-.18)>.88)hall*=.25;
        }
        float rim=min(min(unit.x,1.-unit.x),min(unit.y,1.-unit.y));
        hall*=mix(.47,1.,smoothstep(.025,.122,rim))*(.61+.39*exp(-.85*dist));
        // A faint cool return remains over the warm vestibule.
        vec3 sheen=vec3(.055,.078,.102)*(.20+.80*smoothstep(.02,1.,unit.y+ray.y));
        diffuseColor.rgb*=hall*.59+sheen;
        roomLight=hall*vec3(.72,.52,.27)*(.43+.72*room);
      }else if((cell.y==0.&&cell.x==0.)||(cell.y==5.&&cell.x==5.)){
        bool shop=cell.y==5.;
        vec2 p=clamp((fract(vMapUv*8.)-.013)/.974,0.,1.);
        vec3 eye=normalize(vViewPosition);
        vec3 up=viewMatrix[1].xyz;
        vec3 face=normalize(vNormal);
        vec2 ray=-vec2(dot(eye,cross(up,face)),dot(eye,up))/max(.18,abs(dot(eye,face)));
        ray*=shop?vec2(.52,.55):vec2(.21,.35);
        vec2 bound=mix(p,1.-p,step(vec2(0.),ray));
        vec2 hit=(bound+.16)/max(vec2(.0001),abs(ray));
        float depth=min(1.,min(hit.x,hit.y));
        vec2 q=(p+.16+ray*depth)/1.32;
        float variant=floor(fract(room*29.31)*(shop?12.:6.));
        vec2 address=vec2(mod(variant,6.),shop?2.-floor(variant/6.):0.);
        if(fract(room*47.28)>.5) q.x=1.-q.x;
        vec3 back=texture2D(roomMap,(address+clamp(q,.034,.966))/vec2(6.,3.)).rgb;
        float shade=fract(room*17.52);
        vec3 tint=mix(vec3(.76,.86,1.08),vec3(1.12,.91,.73),fract(room*13.89));
        vec3 inside=back*tint*((shop?.74:.39)+1.36*shade)*(.43+.57*depth);
        if(!shop){
          vec2 veil=p+.17*ray;
          float fold=veil.x*114.+3.*sin(veil.x*26.+room*43.);
          float drape=.21+.42*fract(room*31.);
          float cover=smoothstep(.485-drape,.50-drape,abs(veil.x-.52));
          float pleat=.78+.21*sin(fold)*(1.-smoothstep(.5,3.2,fwidth(fold)));
          inside=mix(inside,tint*pleat*vec3(.4,.38,.35),cover*(.48+.45*shade));
        }
        vec2 seam=abs(fract(p*vec2(shop?3.:4.,1.)+.5)-.5);
        float d=min(seam.x/(shop?3.:4.),min(seam.y,abs(p.y-.80)));
        float edge=1.-smoothstep(.003,.009+min(.025,fwidth(d)),d);
        float seal=1.-smoothstep(.009,.019+min(.025,fwidth(d)),d);
        float reveal=smoothstep(0.,.11,min(min(p.x,1.-p.x),1.-p.y));
        inside*=(.43+.57*reveal)*(1.-.61*seal);
        vec3 trim=shop?vec3(.024,.027,.03):vec3(.58,.57,.54);
        // A cool sky band is strongest high on each window and shifts with
        // eye height. It sits over the curtains, behind the exterior trim.
        float horizon=smoothstep(.29,.87,p.y-.56*dot(eye,up));
        float sheen=(shop?.041:.095)*(.21+.79*horizon)*(.65+.62*shade);
        vec3 sky=vec3(.64,.84,1.)*sheen*(1.-nightPower)*(1.-seal);
        diffuseColor.rgb*=mix(inside+vec3(.012,.022,.03)+sky,trim,edge);
        if(room>.44)roomLight=(inside+.024)*tint*vec3(1.95,1.29,.74)*(1.-edge);
`
