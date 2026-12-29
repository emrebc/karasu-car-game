// Extracted asphalt part from JakSim, ground-facade-grammar.js at bcace6c. See JakSim-LICENSE.txt.
if (fgRoad > 0.0) {
          float host = fgRoad * smoothstep(0.7, 5.2, min(al, Lr - al));
          float sideM = min(ac, wR - ac);
          float liveSide = 1.0 - (ac < wR * 0.5 ? muteNeg : mutePos);
          float edgeM = mix(0.68, 0.35, fgSide);
          float dust = liveSide * (1.0 - smoothstep(0.10, edgeM + min(acFw, 0.16), sideM)) *
                       (0.46 + 0.54 * _rdN) * detW;
          float roadPolish = wheelWear * (0.35 + 0.65 * fgMain);
          float variation = mix(_rdBroad, _rdN, 0.66) - 0.5;
          // Dense charcoal on main-road wheel contacts, weathered aggregate
          // and warm mineral dust on quieter roads. Paint is applied later.
          float contact = host * roadPolish;
          c *= 1.0 - contact * 0.22 + fgSide * host * variation * 0.27;
          c *= mix(vec3(1.0), mix(vec3(1.06, 1.04, 1.00), vec3(1.32, 1.25, 1.14), fgSide),
                   dust * host);
          bk *= 1.0 - 0.24 * host * fgMain * wheelWear;
          fgSurface = host;
          fgBinder = host;
          fgDryR = mix(0.78, 0.88, fgSide) - 0.070 * roadPolish + 0.07 * dust;
          fgWetR = mix(0.53, 0.67, fgSide) + 0.04 * dust;
        }
