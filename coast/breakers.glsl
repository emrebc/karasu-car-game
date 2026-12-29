// Reduced cross section of Tidewater ShoreWaves.js. Distances in metres.
// Projected nearshore bed slope is an estimate, not bathymetry.
float wobble(float a){
  return .07*sin(.029*a+.7)+.035*sin(.083*a+2.1)+.022*sin(.19*a+.4)+.011*sin(.37*a+2.6);
}
float waveSet(float m,float a){
  float setHeight=.55+.6*abs(sin(m*.44879895));
  float warp=sin(a*.016+m*.9)*1.6;
  float strength=.6*sin(a*.062+m*1.7+warp)+.4*sin(a*.13+m*4.1+1.3-warp*.7)
    +.168*sin(a*.29+m*2.3+.5*warp)+.112*sin(a*.47+m*5.9+.8);
  return setHeight*(.245+.195*storm)*(1.+strength*.38);
}
float tideClock(float along){return clockSea*(.216+.049*storm)+wobble(along);}
vec2 breaker(vec2 q,float dist){
  if(dist<=0.||dist>48.)return vec2(0.);
  float a=q.x*1.107;
  float phase=tideClock(a)+dist/(10.3+dist*.081);
  float m=floor(phase+.5),u=phase-m;
  // Interpolate wave heights in the troughs to avoid jumps as the set travels.
  float amp=mix(waveSet(m,a),waveSet(m+sign(u),a),.5*smoothstep(.23,.5,abs(u)));
  float depth=max(.01,.066*dist);
  float db=pow(amp*3.556/.78,.8);
  float b=(db-depth)/(.46*db);
  float ash=amp*pow(10./clamp(depth,.35,10.),.25);
  float p=1.+2.*smoothstep(-2.5,0.,b);
  float mean=inversesqrt((p+.25)*3.141593);
  float H=2.*ash*(1.+.22*smoothstep(-1.,.3,b));
  float phi=u*6.283185-smoothstep(-3.,0.,b)*.55*(1.-cos(u*6.283185));
  float crest=pow(max(0.,.5+.5*cos(phi)),p);
  float bore=smoothstep(.85,1.35,b);
  float roller=min(.6*H,.75*depth)*(.3+.7*smoothstep(0.,.3,depth));
  float relief=u<0.?smoothstep(-.12,0.,u):exp(-7.*u)*(1.-smoothstep(.34,.5,u));
  float y=mix(H*(crest-mean),roller*(relief-.24),bore);
  float foam=smoothstep(.14,1.1,b)*mix(crest,relief,bore);
  float fade=smoothstep(0.,1.8,dist)*(1.-smoothstep(31.,48.,dist));
  return vec2(y,foam)*fade;
}
float swash(float a){
  float clock=tideClock(a);
  float tau=fract(clock);
  float front=smoothstep(0.,.4,tau)*(1.-smoothstep(.4,.95,tau));
  return .34+min(3.4,waveSet(floor(clock),a)*.53/.066)*front;
}
