    vec2 azimuth=d.xz/max(length(d.xz),.00001);
    float az=acos(clamp(dot(azimuth,normalize(sunDir.xz)),-1.,1.))*.318309886;
    float alt=sqrt(asin(clamp(d.y,0.,1.))*.63661977);
    vec3 rays=texture2D(air,vec2(az,alt)).rgb*(255./96.);
    rays*=rays;
    // Use the HDR luminance to preserve real cloud boundaries and wisps.
    float clearAir=(1.-smoothstep(.41,1.34,lum))*(1.-.87*cloudCover);
    vec3 haze=mix(horizonTint,rays,transmit);
    base=mix(base,haze,.6*clearAir);
    return base+vec3(1.,.795,.557)*forwardLobe*(1.-.95*cloudCover)*.64;
