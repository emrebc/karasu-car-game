uniform sampler2D kGrid, kBeam;
uniform vec4 kRegion, kOrigin;
uniform vec3 kLight;
varying vec3 kPosition;
vec4 kiyiDiffuse(vec3 n) {
  vec3 indirect=vec3(0.);
  vec3 normalW=n*mat3(viewMatrix);
  vec2 q=(kPosition.xz+normalW.xz*1.6-kRegion.xy)*kRegion.zw;
  q=clamp(q,vec2(.001),vec2(.999));
  // RGB is indirect irradiance. Sky visibility never switches off with GI.
  vec2 uv=vec2(q.x,(q.y+2.*kLight.x)/6.);
  vec4 lo=texture2D(kGrid,uv), hi=texture2D(kGrid,uv+vec2(0.,1./6.));
  vec4 light=mix(lo,hi,smoothstep(.34,7.5,kPosition.y));
  float sky=mix(.58,1.,light.a);
  float vertical=1.-max(0.,normalW.y)*.72;
  float altitude=1.-.65*smoothstep(8.,30.,kPosition.y);
  indirect+=light.rgb*light.rgb*(.86*vertical*altitude*kLight.y);
  if(kLight.z>.5){
    vec2 rel=kPosition.xz-kOrigin.xy;
    vec2 l=vec2(dot(rel,vec2(-kOrigin.w,kOrigin.z)),dot(rel,kOrigin.zw));
    vec2 qh=(l+vec2(24.,5.))/vec2(48.,64.);
    if(all(greaterThan(qh,vec2(0.))) && all(lessThan(qh,vec2(1.)))){
      float fade=1.-smoothstep(1.,5.,kPosition.y);
      indirect+=texture2D(kBeam,qh).rgb*fade*1.18;
    }
  }
  return vec4(indirect,sky);
}
