// IDs 64–67 sit just below the atlas. Keep the existing batch vertex layout
// and sample its neutral white tile for the tint shared by all four finishes.
// Computing metres in the vertex stage keeps courses aligned across bays,
// including façades angled away from the world axes.
export const claddingVertex = /* glsl */ `
  wallFinish=vec3(0.);
  if(vMapUv.y<0.){
    float finish=1.+floor(vMapUv.x*8.);
    vec3 along=abs(normal.y)<.999 ? normalize(vec3(normal.z,0.,-normal.x)) : vec3(1.,0.,0.);
    wallFinish=vec3(dot(position,along),dot(position,cross(normal,along)),finish);
    vMapUv=(vec2(0.,4.)+fract(vMapUv*8.))/8.;
  }
`

// A single fragment path for the four materials. Each joint has a physical
// width. Integrate it over the pixel footprint, then fade the bevel and the
// piece-by-piece colour variation as individual courses become subpixel.
export const claddingFragment = /* glsl */ `
  vec2 finishDx=dFdx(wallFinish.xy), finishDy=dFdy(wallFinish.xy);
  if(wallFinish.z>.5){
    bool clay=wallFinish.z<1.5;
    bool stone=wallFinish.z>=1.5&&wallFinish.z<2.5;
    bool wood=wallFinish.z>=2.5&&wallFinish.z<3.5;
    bool alloy=wallFinish.z>=3.5;
    vec2 metres=wallFinish.xy;
    vec2 span=clay?vec2(.26,.084):stone?vec2(.68,.32):wood?vec2(.127,3.12):vec2(1.26,.78);
    float gap=clay?.012:stone?.009:wood?.016:.018;
    float bevel=clay?.004:stone?.009:wood?.004:.005;
    vec2 footprint=max(vec2(.0001),abs(finishDx)+abs(finishDy));
    vec2 detail=1.-smoothstep(vec2(.23),vec2(.85),footprint/span);

    // The scan supplies mineral pores. Independent, elongated layers of
    // noise follow the cut of the stone or the length of the timber.
    vec4 pores=vec4(.5,.5,.86,.63);
    #ifdef CLADDING_SCAN
      if((clay||stone)&&vViewPosition.z<48.){
        pores=textureGrad(plasterScan,metres*.57,finishDx*.57,finishDy*.57);
      }
    #endif
    vec2 freq=wood?vec2(2.24,.087):stone?vec2(.34,2.31):vec2(.92,1.28);
    vec3 grain=textureGrad(weathering,metres*freq,finishDx*freq,finishDy*freq).rgb-.5;
    vec2 course=metres;
    if(clay||stone) course+=(grain.gb+pores.rg-.5)*(clay?.005:.002);
    course/=span;
    if(clay||stone) course.x+=.5*mod(floor(course.y),2.);
    vec2 index=floor(course);
    // Stable variation across bricks, sawn boards and anodized panels.
    vec3 seed=fract(index.xyx*vec3(.1031,.1030,.0973)+vec3(.278,.151,.846));
    seed+=dot(seed,seed.yzx+33.33);
    vec2 patina=fract((seed.xx+seed.yz)*seed.zy)-.5;
    patina*=min(detail.x,detail.y);
    vec2 local=(fract(course)-.5)*span;
    vec2 edge=.5*span-abs(local);
    vec2 aa=max(footprint,vec2(.0015));
    vec2 joint=clamp((.5*(gap+aa)-edge)/aa,vec2(0.),min(vec2(1.),gap/aa));
    joint=mix(gap/span,joint,detail);
    float recess=1.-(1.-joint.x)*(1.-joint.y);
    vec2 lip=max(vec2(0.),1.-abs(edge-.5*(gap+bevel))/(.65*bevel+.5*aa));
    lip*=sign(local)*bevel/(bevel+aa)*detail;

    vec3 body=diffuseColor.rgb;
    vec3 grout=body*.09;
    vec2 slope=lip*(alloy?.88:.64);
    float rough=.76;
    if(clay||stone){
      float poresFade=1.-smoothstep(24.,48.,vViewPosition.z);
      float surface=(pores.a-.63)*poresFade;
      slope+=(pores.rg-.5)*poresFade*(stone?1.32:.95);
      body*=1.+surface*1.55+grain.g*.23+grain.b*.16;
      if(clay){
        // Uneven firing, with pale sand and lime mortar in the bed joints.
        body*=1.+patina.x*.52+patina.y*vec3(.22,.41,.48);
        grout=mix(body,vec3(.34,.302,.249),.69)*(.89+.28*grain.r);
        rough=.78;
      }else{
        body*=1.+patina.x*.32+patina.y*vec3(.04,.12,.29)+grain.r*.26;
        grout=body*(.31+.14*grain.g);
        rough=.84;
      }
      rough+=poresFade*(pores.b-.86)*.49;
    }else if(wood){
      vec2 knot=(local-vec2(patina.x*.077,patina.y*2.6))*vec2(33.,13.);
      float ring=length(knot);
      float core=1.-smoothstep(.09,.79,ring);
      float clearGrain=1.-smoothstep(.003,.032,aa.x);
      float fibre=sin(local.x*546.+grain.r*9.+sin(ring*6.)*core*3.);
      body*=1.+patina.x*.45+patina.y*vec3(.09,.22,.34)+grain.r*.43+grain.g*.25;
      body*=1.+clearGrain*(fibre*.11-core*.45);
      slope.x+=clearGrain*(grain.g*.18+fibre*.048);
      rough=.61+.14*grain.g;
    }else{
      body*=1.+patina.x*.12+grain.r*.042;
      // Small differences in panel flatness break up mirror-like highlights.
      slope+=patina*.037+.013*local;
      rough=.342+.072*patina.y+.046*grain.g;
      metalnessFactor=mix(.46,.06,recess);
    }
    body*=1.+.35*lip.y-.18*abs(lip.x);
    diffuseColor.rgb=mix(body,grout,recess);
    roughnessFactor=clamp(mix(rough,.92,recess),.24,1.);
    vec3 axisN=normal*mat3(viewMatrix)*faceDirection;
    vec3 axisU=abs(axisN.y)<.999 ? normalize(vec3(axisN.z,0.,-axisN.x)) : vec3(1.,0.,0.);
    vec3 bump=axisU*slope.x+cross(axisN,axisU)*slope.y;
    normal=normalize(normal+mat3(viewMatrix)*bump*faceDirection*(1.-recess));
  }
`
