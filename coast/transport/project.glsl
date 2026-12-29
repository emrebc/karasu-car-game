// Rectified view of the low beams, X across the car and Y ahead in metres.
// Alpha holds the receiver height. Unlit geometry still occludes the gather.
varying vec2 tc;
uniform sampler2D terrain;
uniform vec4 kOrigin,kRegion;
vec4 surface(vec2 p){
  vec2 dir=kOrigin.zw;
  vec2 w=kOrigin.xy+dir*p.y+vec2(-dir.y,dir.x)*p.x;
  return texture2D(terrain,(w-kRegion.xy)*kRegion.zw);
}
void main(){
  vec2 p=tc*vec2(48.,64.)-vec2(24.,5.);
  vec4 wall=surface(p);
  vec3 e=vec3(0.);
  float d=length(p);
  if(p.y>1.5 && abs(p.x)<1.85+p.y*.51){
    float open=1.;
    vec2 stepRay=p/max(d,1.);
    for(int i=1;i<=30;i++){
      float r=1.8*float(i);
      if(r>d-1.35)break;
      if(surface(stepRay*r).a>0.){open=0.;break;}
    }
    float cone=1.-smoothstep(.10,.48,max(0.,abs(p.x)-.8)/p.y);
    float power=cone*open*min(1.,125./(d*d+5.))*(1.-smoothstep(40.,58.,p.y));
    e=wall.rgb*vec3(.81,.9,1.)*power*(wall.a>0.?1.5:.45);
  }
  gl_FragColor=vec4(e,step(0.001,wall.a));
}
