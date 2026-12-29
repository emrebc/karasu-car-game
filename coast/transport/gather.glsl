varying vec2 tc;
uniform sampler2D patches;
void main(){
  vec3 sum=vec3(0.);
  float receiver=texture2D(patches,tc).a;
  for(int i=0;i<24;i++){
    float fi=float(i)+.5;
    float r=1.+fi*.29;
    vec2 v=vec2(cos(fi*2.39996),sin(fi*2.39996))*r/vec2(48.,64.);
    vec4 emitter=texture2D(patches,tc+v);
    if(dot(emitter.rgb,vec3(1.))<.001)continue;
    float barrier=max(texture2D(patches,tc+v*.36).a,texture2D(patches,tc+v*.72).a);
    float open=1.-smoothstep(.28,.58,barrier-receiver*.24);
    sum+=emitter.rgb*open/(2.+.36*r*r);
  }
  gl_FragColor=vec4(sum*.67,receiver);
}
