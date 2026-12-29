// Adapted from Jetpack City src/scene/water.ts (MIT, see credits).
// The four wave bands follow the coast rather than the Seattle wind direction.
// Integrate unresolved slopes into the width of the solar glint instead of
// sharpening all waves into distant flickering points.
vec2 pixelX=dFdx(a), pixelY=dFdy(a);
float footprint=sqrt(max(1.e-7,length(pixelX)*length(pixelY)));
vec4 pass=exp(-pow(footprint * vec4(.091,.387,1.72,7.53),vec4(2.)));
float breeze=.68+.66*turbulence(a/vec2(140.,80.)-vec2(.05*t,0.)).r;
float slick=smoothstep(.52,.81,turbulence(a/vec2(126.,24.)+swell.r*.01).g);
vec4 gust=vec4(1.,breeze,breeze*(1.-.7*slick),breeze*(1.-.88*slick))*(1.+storm*.38);
vec4 seaState=pass*gust;
vec2 tilt=(swell.xy-.5)*.19*seaState.x+(chop.yw-.5)*.27*seaState.y+
          (fine.xy-.5)*.27*seaState.z+(ripple.wx-.5)*.24*seaState.w;
tilt.y+=slope*.082*seaState.y;
vec2 sSea=vec2(-tilt.x-.42*tilt.y,-tilt.y+.42*tilt.x);
float variance=dot(vec4(.0011,.0034,.0048,.0042)*gust*gust,1.-pass);
float sigma=sqrt(variance+.0002), low=max(eye.y,0.);
float lean=sigma*1.05*exp(-low/(sigma*2.2+.01));
vec2 toward=eye.xz/max(length(eye.xz),.001);
vec3 n=normalize(vec3(-sSea.x+toward.x*lean,1.,-sSea.y+toward.y*lean));
float facing=dot(n,eye), bent=.5*(facing+sqrt(facing*facing+.0016));
n=normalize(n+eye*(bent-facing));
float fresnel=.02+.98*pow(1.-min(1.,bent),5.*exp(-2.69*sigma))/(1.+22.7*pow(sigma,1.5));
vec3 r=reflect(-eye,n);
vec3 sky=skyColour(normalize(vec3(r.x,sqrt(r.y*r.y+.0004),r.z)));
float sandbank=smoothstep(1.,53.,depth+10.*swell.y+4.*chop.x);
vec3 water=mix(vec3(.065,.298,.274),vec3(.012,.098,.147),sandbank);
water*=.76+.37*swell.r;
water*=mix(vec3(1.),vec3(.027,.053,.091),nightSurf);
vec3 c=mix(water,sky,fresnel);
vec3 halfway=normalize(sunDir+eye);
float scatter=variance+.00135;
vec2 deviation=halfway.xz/max(.05,halfway.y)+sSea;
float sunDensity=exp(-dot(deviation,deviation)/(2.*scatter))/(6.2832*scatter);
float power=.02+.98*pow(1.-clamp(dot(eye,halfway),0.,1.),5.);
float glint=min(sunDensity*power/(4.*pow(max(halfway.y,.2),4.)*max(low+sigma*.6,.04)),11.);
c+=vec3(1.,.87,.66)*glint*(1.-.99*nightSurf)*(1.-storm*.99)*smoothstep(-.02,.035,sunDir.y);
