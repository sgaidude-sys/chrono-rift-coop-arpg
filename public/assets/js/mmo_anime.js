/* =============================================================================
 * Chrono-Rift — anime character shading (Three.js r128, onBeforeCompile)
 *
 * Patches every hero / NPC / monster material (all skinned MeshStandardMaterial,
 * with or without texture maps and vertex colours). Only FRAGMENT lighting is
 * touched, so skinning, morphs, vertex colours, maps, hit-flash emissive, elite
 * tints and the terrain vertex hook keep working unchanged.
 *
 *  1) Crisp 2-step cel ramp: the direct-light N·L term is replaced by a
 *     smoothstep with a narrow, slightly feathered terminator (no PBR falloff).
 *     PBR specular is toned way down so surfaces read as flat painted colour.
 *  2) Shadow side is tinted cool indigo/violet (ambient multiplied by a violet
 *     tint where the ramp is dark); the lit side gets a subtle warm sunlight
 *     multiply that fades out at night.
 *  3) View-dependent Fresnel rim along the silhouette, brighter on the side
 *     facing AWAY from the sun and when the hero is backlit.
 *
 * All patched materials share ONE hook function (same program cache key) and
 * one uniform block updated once per frame.
 * ============================================================================= */
(function () {
  'use strict';
  const AU = {
    uAnimeSunV: { value: new THREE.Vector3(0, 1, 0) },     // key light direction, view space
    uAnimeSunCol: { value: new THREE.Color(1, 1, 1) },
    uAnimeShadow: { value: new THREE.Color(0.80, 0.76, 1.06) },  // indigo / violet shadow tint
    uAnimeFill: { value: new THREE.Color(0.22, 0.21, 0.30) },     // albedo-scaled fill so dark outfits stay readable
    uAnimeWarm: { value: new THREE.Color(1.08, 1.0, 0.9) },     // warm sunlight multiply
    uAnimeRim: { value: new THREE.Color(1.0, 0.86, 0.66) },
    uAnimeRimK: { value: 0.45 },
    uNaturalLight: { value: 0 },
    uAnimeNight: { value: 0.0 },
    uAnimeTime: { value: 0.0 }
  };
  window.ANIME_UNIFORMS = AU;

  const CLASS_RIM = {
    vanguard: 0xf4e8cc,
    ranger: 0x9cf2da,
    arcanist: 0xd0a8ff,
    berserker: 0xffc67d
  };

  function ensureAnimeLocal(mat) {
    if (!mat) return null;
    if (!mat._animeLocal) {
      mat._animeLocal = {
        uHeroRim: { value: 0.0 },
        uWyrmHeat: { value: 0.0 },
        uWyrm: { value: new THREE.Vector4() },        // Ignaroth: fury, heartbeat, -, stone detail
        uMycelium: { value: 0.0 },
        uHeroCol: { value: new THREE.Color(0xf6ecd6) },
        uTemperLv: { value: 0.0 },
        uTemperColA: { value: new THREE.Color(0x28dcff) },
        uTemperColB: { value: new THREE.Color(0xc8fbff) }
      };
    }
    return mat._animeLocal;
  }

  const DOT_DIRECT = 'float dotNL = saturate( dot( geometry.normal, directLight.direction ) );';
  const RAMP_DIRECT = 'float dotNL = animeRamp( dot( geometry.normal, directLight.direction ) );';

  const VPARS = `varying vec3 vAnimePos;`;
  const VBEGIN = `#include <begin_vertex>\nvAnimePos = position;`;

  const PARS = `
    uniform vec3 uAnimeSunV;
    uniform vec3 uAnimeSunCol;
    uniform vec3 uAnimeShadow;
    uniform vec3 uAnimeWarm;
    uniform vec3 uAnimeFill;
    uniform vec3 uAnimeRim;
    uniform float uAnimeRimK;
    uniform float uAnimeNight;
    uniform float uNaturalLight;
    uniform float uAnimeTime;
    uniform float uHeroRim;
    uniform float uWyrmHeat;
    uniform vec4 uWyrm;
    float wyH(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
    float wyN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      return mix(mix(mix(wyH(i), wyH(i + vec3(1,0,0)), f.x), mix(wyH(i + vec3(0,1,0)), wyH(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(wyH(i + vec3(0,0,1)), wyH(i + vec3(1,0,1)), f.x), mix(wyH(i + vec3(0,1,1)), wyH(i + vec3(1,1,1)), f.x), f.y), f.z); }
    float wyWing(vec3 p) { return smoothstep(.115, .17, abs(p.x)) * smoothstep(.075, .13, p.y); }
    uniform float uMycelium;
    uniform vec3 uHeroCol;
    uniform float uTemperLv;
    uniform vec3 uTemperColA;
    uniform vec3 uTemperColB;
    varying vec3 vAnimePos;
    // 2-step cel ramp with a slightly softened terminator
    float animeRamp(float ndl) { return mix(smoothstep(0.02, 0.10, ndl), max(0.0, ndl), uNaturalLight); }
  `;

  const POST = `
    #include <aomap_fragment>
    {
      vec3 nV = normalize(normal + vec3(1e-5));
      vec3 vV = normalize(vViewPosition + vec3(1e-5));                // surface -> camera (view space)
      float ndv = clamp(dot(nV, vV), 0.0, 1.0);
      float lit = animeRamp(dot(nV, uAnimeSunV));
      // Keep fabric matte but let the existing roughness maps pick out armour and scales.
      float polished = 1.0 - smoothstep(0.24, 0.68, roughnessFactor);
      reflectedLight.directSpecular *= 0.30 + 0.17 * polished + 0.34 * uNaturalLight;
      reflectedLight.indirectSpecular *= 0.40 + 0.12 * polished;
      // Outside the cove the world has no environment map. Approximate a
      // sky and horizon reflection on metal in the existing lighting pass.
      #ifndef USE_ENVMAP
        if (metalnessFactor > .06) {
          // Compress hot sun glints without clipping individual colour channels.
          vec3 glint = reflectedLight.directSpecular;
          float peak = max(glint.r,max(glint.g,glint.b));
          reflectedLight.directSpecular /= 1.0 + .65 * peak;
          vec3 ray = reflect(-vV, nV);
          float elevation = dot(ray, viewMatrix[1].xyz);
          float horizon = 1.0 - smoothstep(.0, .18 + .3 * roughnessFactor, abs(elevation));
          vec3 dome = mix(vec3(.105,.073,.051),vec3(.34,.47,.63),
                          smoothstep(-.2,.45,elevation));
          dome += vec3(.64,.54,.38) * horizon * polished;
          reflectedLight.indirectSpecular += dome * diffuseColor.rgb * metalnessFactor
                                           * (1.0-.60*uAnimeNight) * (.59+.31*(1.0-ndv));
        }
      #endif
      // lit side: subtle warm sunlight; shadow side: cool indigo ambient
      reflectedLight.directDiffuse *= uAnimeWarm;
      reflectedLight.indirectDiffuse *= mix(uAnimeShadow, vec3(1.0), lit);
      // soft violet fill (stronger on heroes so dark robes/armor never crush into mud)
      float heroFillBoost = 1.0 + 0.58 * uHeroRim;
      reflectedLight.indirectDiffuse += diffuseColor.rgb * uAnimeFill * heroFillBoost * (1.0 - 0.45 * lit);
      reflectedLight.indirectDiffuse += vec3(0.032, 0.030, 0.048) * uHeroRim * (1.0 - 0.5 * lit);
      // anime shadow ratio: the shadow side keeps ~42% of the key light, tinted violet
      reflectedLight.indirectDiffuse += diffuseColor.rgb * uAnimeSunCol * uAnimeShadow * (0.42 + 0.10 * uHeroRim - 0.24 * uNaturalLight) * (1.0 - lit);
      // Standard directional Fresnel rim
      float fres = pow(max(1e-4, 1.0 - ndv), 3.0);
      float awayFromSun = 1.0 - lit;
      float backlit = clamp(-dot(vV, uAnimeSunV), 0.0, 1.0);
      float rimMask = smoothstep(0.35, 0.75, fres) * (0.35 + 0.65 * awayFromSun) * (0.7 + 0.8 * backlit);
      totalEmissiveRadiance += uAnimeRim * rimMask * uAnimeRimK * (1.0 - 0.7 * uNaturalLight);
      // Ignaroth has painted fire but no emissive map. Isolate the warm markings,
      // preserving dark scales and the separate combat hit flash.
      if (uWyrmHeat > 0.001) {
        float fire = smoothstep(0.12, 0.55, diffuseColor.r - diffuseColor.b)
                   * smoothstep(0.18, 0.72, diffuseColor.r);
        totalEmissiveRadiance += uWyrmHeat * (diffuseColor.rgb * fire * 1.45
                               + vec3(0.62, 0.18, 0.035) * rimMask);
      }
      // awake, the fire under the plates moves: pulses run from the heart up the throat, and the sun comes through his wings
      if (uWyrm.w > 0.) {
        float fire = smoothstep(.10, .50, diffuseColor.r - diffuseColor.b) * smoothstep(.10, .55, diffuseColor.r);
        float wing = wyWing(vAnimePos), heart = 1. - smoothstep(.05, .34, distance(vAnimePos, vec3(0., .22, .25)));
        float run = .5 + .5 * sin(distance(vAnimePos, vec3(0., .20, .16)) * 34. - uWyrm.y * 2.1);
        float churn = wyN(vAnimePos * 46. + vec3(0., -uWyrm.y * .55, uWyrm.y * .2));
        float maw = 1. - smoothstep(.022, .042, distance(vAnimePos * vec3(1., 1., .8), vec3(0., .358, .266)));      // the mouth: embers in the dark, not a lamp
        float hot = fire * (1. - wing * .65) * mix(1., .16 + .5 * churn * churn, maw) * (.30 + .75 * churn) * (.35 + uWyrm.x * (.55 + 1.25 * heart + .9 * run * run * run)); hot /= 1. + .32 * hot;
        totalEmissiveRadiance += (vec3(1.25, .30, .045) + vec3(.55, .62, .22) * smoothstep(.55, 1.5, hot)) * hot;
        float through = pow(clamp(dot(-nV, uAnimeSunV) * .5 + .5, 0., 1.), 2.) * (.35 + .65 * backlit);
        totalEmissiveRadiance += wing * diffuseColor.rgb * uAnimeSunCol * through * vec3(1.5, .62, .42) * .55;
      }
      // Hero Silhouette 360-degree Fresnel Rim-Light (makes heroes pop cleanly day & midnight!)
      if (uHeroRim > 0.01) {
        float hFres = pow(max(1e-4, 1.0 - ndv), 2.15);
        float hEdge = smoothstep(0.20, 0.72, hFres);
        vec3 skyRim = mix(uAnimeRim, vec3(0.72, 0.86, 1.0), uAnimeNight * 0.78);
        vec3 heroRimCol = mix(skyRim, uHeroCol, 0.48);
        float shade = (1.0 - lit) * (1.0 - uAnimeNight);
        heroRimCol = mix(heroRimCol, vec3(0.60, 0.78, 1.0), 0.62 * shade);      // a cool edge on the side the sun leaves
        float rimPower = (0.46 + 0.34 * uAnimeNight - 0.18 * uNaturalLight + 0.26 * shade) * uHeroRim;
        totalEmissiveRadiance += heroRimCol * hEdge * rimPower;
      }
      // Escalating Blacksmith Temper Weapon Glow Shader (+1..+2 gleam, +3 Azure, +6 Arcane, +9 Solar, +12 Sovereign)
      if (uTemperLv > 0.05) {
        float wFres = pow(max(1e-4, 1.0 - ndv), 1.65);
        float wEdge = smoothstep(0.10, 0.78, wFres);
        if (uTemperLv < 0.5) {
          // +1..+2 polished steel edge glint
          float glint = 0.5 + 0.5 * sin(vAnimePos.y * 8.0 - uAnimeTime * 2.2);
          totalEmissiveRadiance += uTemperColB * (wEdge * 0.24 + glint * 0.08) * (uTemperLv * 2.5);
        } else {
          float tier = clamp(uTemperLv, 1.0, 4.0);
          float spd = 2.6 + tier * 1.15;
          float wave1 = 0.5 + 0.5 * sin((vAnimePos.y * 11.0 + vAnimePos.x * 6.5 + vAnimePos.z * 5.0) - uAnimeTime * spd);
          float wave2 = 0.5 + 0.5 * sin((vAnimePos.y * 23.0 - vAnimePos.x * 13.0) + uAnimeTime * (spd * 1.45));
          float energy = clamp(wave1 * 0.65 + wave2 * 0.35, 0.0, 1.0);
          float vein = smoothstep(0.56 - tier * 0.05, 0.94, energy);
          float pulse = 0.86 + 0.14 * sin(uAnimeTime * (3.0 + tier * 0.8));
          vec3 tCol = mix(uTemperColA, uTemperColB, clamp(wEdge * 0.62 + vein * 0.55, 0.0, 1.0));
          // Sovereign +12 harmonic shimmer between solar gold and astral cyan
          if (tier > 3.5) {
            float dual = 0.5 + 0.5 * sin(uAnimeTime * 3.8 + vAnimePos.y * 9.0);
            tCol = mix(uTemperColA, uTemperColB, clamp(dual * 0.72 + wEdge * 0.4, 0.0, 1.0));
          }
          float coreWash = 0.24 + tier * 0.14;
          float edgeBoost = 0.85 + tier * 0.36;
          totalEmissiveRadiance += tCol * (coreWash + wEdge * edgeBoost + vein * (0.42 + tier * 0.18)) * pulse;
        }
      }
    }`;

  // one shared hook -> one shared program per material variant
  function animeHook(shader, renderer) {
    if (window.injectTerrain) window.injectTerrain(shader, this);
    const localU = ensureAnimeLocal(this);
    Object.assign(shader.uniforms, AU, localU);
    const physPars = THREE.ShaderChunk.lights_physical_pars_fragment;
    if (physPars.indexOf(DOT_DIRECT) < 0) return;          // unexpected three.js build: leave untouched
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + VPARS)
      .replace('#include <begin_vertex>', VBEGIN);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + PARS)
      .replace('#include <lights_physical_pars_fragment>', physPars.replace(DOT_DIRECT, RAMP_DIRECT))
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (uWyrm.w > 0.) {                             // pitted stone close up; it melts away before it can shimmer
          float wyPx = length(fwidth(vAnimePos)), wyK = uWyrm.w * (1. - wyWing(vAnimePos) * .8);
          float wyA = wyK * (1. - smoothstep(.0012, .0045, wyPx)), wyB = wyK * (1. - smoothstep(.0004, .0016, wyPx));
          if (wyA > 0.) {
            float wyHt = wyN(vAnimePos * 130.) * .0030 * wyA + wyN(vAnimePos * 330.) * .0013 * wyB;
            vec3 wyDx = dFdx(vAnimePos), wyDy = dFdy(vAnimePos), wySx = dFdx(-vViewPosition), wySy = dFdy(-vViewPosition);
            float wySc = length(wySx) / max(1e-7, length(wyDx));
            vec3 wyR1 = cross(wySy, normal), wyR2 = cross(normal, wySx); float wyDet = dot(wySx, wyR1);
            vec3 wyGr = sign(wyDet) * (dFdx(wyHt) * wySc * wyR1 + dFdy(wyHt) * wySc * wyR2);
            normal = normalize(abs(wyDet) * normal - wyGr);
          }
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (uWyrm.w > 0.) {
          float px = length(fwidth(vAnimePos)), b = uWyrm.w * (1. - smoothstep(.0012, .0045, px)) * (1. - wyWing(vAnimePos) * .7);
          float g = wyN(vAnimePos * 130.) * .62 + wyN(vAnimePos * 330.) * .38, cold = 1. - smoothstep(.05, .3, diffuseColor.r - diffuseColor.b);
          diffuseColor.rgb *= 1. + b * (g - .46) * (.25 + .40 * cold);
          diffuseColor.rgb += b * cold * smoothstep(.60, .82, g) * vec3(.030, .026, .028);     // ash caught in the pits
        }
        // Keep the painted markings and baked creases. Regrade the sugar-pink
        // cap spots to the same muted verdigris as the Fairy Ring gills.
        if (uMycelium > 0.0) {
          vec3 c = diffuseColor.rgb;
          float l = dot(c,vec3(.30,.54,.16));
          float spots = smoothstep(.025,.19,min(c.b,c.r)-c.g);
          vec3 skin = mix(c, l*vec3(.93,.96,.81), .42);
          vec3 cap = vec3(.23,.81,.67)*(l+.06);
          diffuseColor.rgb = mix(c, mix(skin,cap,spots)*(.72+.26*l),uMycelium);
          totalEmissiveRadiance += vec3(.015,.09,.059)*spots*uMycelium;
        }`)
      .replace('#include <aomap_fragment>', POST);
  }

  const detailedMaps = !(window.CR_WEAK && window.CR_WEAK.on) &&
    !(window.matchMedia && window.matchMedia('(pointer: coarse)').matches) &&
    !/[?&]fx=low\b/.test(location.search);
  function makeAnime(mat, opts) {
    if (!mat || !mat.isMeshStandardMaterial) return;
    const localU = ensureAnimeLocal(mat);
    if (opts && opts.heroRim !== undefined) localU.uHeroRim.value = opts.heroRim;
    if (opts && opts.heroCol !== undefined) localU.uHeroCol.value.setHex(opts.heroCol);
    if (mat.userData.anime) return;
    mat.userData.anime = true;
    // Reuse the existing mip chain. Set once per shared texture, before first upload.
    if (detailedMaps && !window.CR_LOWEND && mat.map && mat.map.anisotropy < 4) {
      mat.map.anisotropy = 4;
      mat.map.needsUpdate = true;
    }
    const prev = mat.onBeforeCompile;
    if (prev && prev !== THREE.Material.prototype.onBeforeCompile) {
      // a custom hook already exists: chain it (separate program, still correct)
      mat.onBeforeCompile = function (shader, r) { prev.call(this, shader, r); animeHook.call(this, shader, r); };
    } else {
      mat.onBeforeCompile = animeHook;
      mat.customProgramCacheKey = () => 'cr-anime-v3';
    }
    // built-in model glow (e.g. gold trims) would bloom into white blobs under the HDR sun
    if (mat.emissive && !(opts && opts.noEmissiveCut)) {
      mat.emissive.multiplyScalar(0.45);
      if (mat.userData.origEmissive) mat.userData.origEmissive.multiplyScalar(0.45);
    }
    // The fitted class armour and imp gear carry painted metal masks.
    if (/^(Ashenvale_|MI_Imp)/.test(mat.name) && mat.metalnessMap) {
      mat.metalness = Math.min(mat.metalness, .69);
    } else if (opts && opts.preserveMetal) {
      mat.roughness = Math.max(mat.roughness, 0.38);
      mat.metalness = Math.min(mat.metalness, 0.48);
    } else {
      mat.roughness = Math.max(mat.roughness, mat.roughnessMap ? 0.38 : 0.7);
      mat.metalness = Math.min(mat.metalness, 0.25);
    }
    mat.needsUpdate = true;
  }

  function setHeroRimMaterial(mat, strength, accentHex) {
    if (!mat || !mat.isMeshStandardMaterial) return;
    if (!mat.userData.anime) makeAnime(mat);
    else if (!mat.customProgramCacheKey) mat.customProgramCacheKey = () => 'cr-anime-v3';
    const localU = ensureAnimeLocal(mat);
    localU.uHeroRim.value = strength || 0;
    if (accentHex !== undefined) localU.uHeroCol.value.setHex(accentHex);
  }

  function setTemperWeaponMaterial(mat, level, colAHex, colBHex) {
    if (!mat || !mat.isMeshStandardMaterial) return;
    if (!mat.userData.anime) makeAnime(mat, { preserveMetal: true });
    else if (!mat.customProgramCacheKey) mat.customProgramCacheKey = () => 'cr-anime-v3';
    const localU = ensureAnimeLocal(mat);
    localU.uTemperLv.value = level || 0;
    if (colAHex !== undefined) localU.uTemperColA.value.setHex(colAHex);
    if (colBHex !== undefined) localU.uTemperColB.value.setHex(colBHex);
  }

  window.makeAnimeMaterial = makeAnime;
  window.setHeroRimMaterial = setHeroRimMaterial;
  window.setTemperWeaponMaterial = setTemperWeaponMaterial;
  window.CR_CLASS_RIM = CLASS_RIM;

  // Keep the baked material, cel ramp, rim and hit flash in one program.
  // Profiles follow the rig, even when an elite or quest reuses it in another zone.
  const creatureFinish = new Map();
  function finish(keys, heroRim, heroCol, heat = 0, detail = 1) {
    const profile = { heroRim, heroCol, heat, detail };
    for (const key of keys.split(' ')) creatureFinish.set(key, profile);
  }
  finish('monster_imp', .4, 0xffb45e, .13);
  finish('qm/fly_dragon', .32, 0xffcb75, .14);
  finish('qm/more_dragon qm/fly_dragon_evolved', .28, 0xffc481);
  finish('qm/big_demon qm/fly_alpaking_evolved', .33, 0xff9759, .085);
  finish('qm/big_bluedemon', .33, 0x80d6ff);
  finish('qm/basic_snake', .24, 0xbce796);
  finish('qm/tm_moss_slime qm/tm_bog_toad', .24, 0xd8e6a0, 0, .6);
  finish('qm/tm_pond_ooze qm/tm_thornwing', .27, 0xffcf94, 0, .6);
  finish('qm/basic_snake_angry', .29, 0xffb49f);
  finish('qm/blob_birb qm/basic_spider', .28, 0xffcf84);
  finish('qm/tm_webspinner qm/tm_moss_viper qm/tm_matriarch qm/tm_birbling', .26, 0xd8dc9c, 0, .6);
  finish('qm/tm_rift_rat qm/tm_cluckbeast qm/tm_glade_pecker', .3, 0xf2c785, 0, .53);
  finish('qm/tm_prowler qm/tm_thicket_hound qm/tm_thumper qm/tm_monkroose', .31, 0x8ae4c6, 0, .53);
  finish('qm/tm_sporecap sf/mycelord', .28, 0x89f5df, 0, .65);
  finish('qm/more_skeleton qm/fly_ghost qm/fly_ghost_skull qm/more_slime', .34, 0x79efcc);
  finish('qm/tm_bones qm/tm_tar qm/tm_wraith qm/tm_wraithlord', .32, 0x9fd8c8, 0, .55);
  finish('qm/tm_bat', .32, 0xe8b890, 0, .55);
  finish('qm/tm_cactus qm/tm_prickle qm/tm_raptor qm/tm_raider qm/tm_orc qm/tm_warchief qm/tm_sandwasp qm/tm_sandqueen', .27, 0xffcf94, 0, .55);
  finish('qm/more_bat monster_puglin monster_puglin_chieftain', .31, 0xffcb9c, 0, .68);
  finish('qm/big_cactoro qm/blob_cactoro qm/big_dino qm/big_tribal qm/big_orc qm/big_orc_skull', .27, 0xffbb69);
  finish('qm/fly_armabee qm/fly_armabee_evolved', .3, 0xffd68c);
  finish('qm/blob_yeti qm/big_yeti qm/blob_fish qm/fly_glub qm/fly_goleling qm/fly_goleling_evolved qm/fly_hywirl', .29, 0xa5eaff);
  finish('qm/tm_yeti qm/tm_yetiling qm/tm_golem qm/tm_goleling qm/tm_frostmaw qm/tm_gulper qm/tm_glub', .27, 0xb4e4ff, 0, .6);
  finish('qm/tm_cyclops qm/tm_stalker qm/tm_scolitex qm/tm_oculi qm/tm_squidle qm/tm_xblob', .3, 0xb49cff, 0, .6);
  finish('qm/tm_cryoimp', .3, 0xb4e4ff, 0, .55);
  finish('qm/tm_fiend qm/tm_imp qm/tm_drake qm/tm_whelp qm/tm_scorchmane', .27, 0xffae74, 0, .58);
  finish('qm/tm_azhazel', .3, 0x8fc8ff, 0, .62);
  finish('qm/tm_assassin qm/tm_magus qm/tm_shade', .3, 0xc8b4ff, 0, .55);
  finish('monster_imp_frost', .36, 0x90eeff);
  finish('monster_alien_cyclop monster_alien_oculichrysalis monster_alien_scolitex qm/blob_alien qm/big_alien qm/fly_squidle', .35, 0x82efd9);
  finish('qm/big_ninja qm/blob_ninja qm/blob_wizard boss_chrono_archon', .32, 0xc0a3ff);
  // Boss reveals own their heat animation. Preserve the high-detail skins.
  finish('sf/frostmaw giant/hywirl', .19, 0x97dcff, 0, .74);
  finish('giant/ignaroth', .21, 0xffad64, 0, .78);
  finish('giant/thornback', .22, 0xc8f599, 0, .72);
  finish('giant/leviathan', .22, 0xc897ff, 0, .74);
  finish('giant/malakor_knight giant/malakor_titan', .2, 0xfbdd91, 0, .79);

  // The old surface pass remains available for unpainted, imported rigs.
  window.hasPaintedCreature = key => creatureFinish.has(key);

  function finishCreature(mat, profile, key, elite) {
    if (!profile || !mat.isMeshStandardMaterial || mat.userData.creatureFinished) return;
    mat.userData.creatureFinished = true;
    const local = ensureAnimeLocal(mat);
    local.uWyrmHeat.value = profile.heat;
    if (key === 'giant/ignaroth' && detailedMaps) local.uWyrm.value.w = 1;
    if (mat.normalMap && mat.normalScale) mat.normalScale.multiplyScalar(profile.detail);
    if (key === 'qm/more_dragon' && mat.name === 'Volcanic hide') {
      // Whelp and Brood Mother share the skin. Keep an extra highlight on the crown bearer.
      local.uWyrmHeat.value = elite ? .34 : .16;
      mat.color.multiplyScalar(1.22);
    }
  }

  function heroRimOptsFor(game, entity, modelKey) {
    if (!entity) return null;
    if (entity === game.player) {
      return { heroRim: 1.0, heroCol: CLASS_RIM[entity.classId] || 0xf4e8cc };
    }
    if ((entity.isAlly && !entity.isNPC) || entity.isRemote || (!entity.isNPC && !entity.isMonster && typeof modelKey === 'string' && /^hero_/.test(modelKey))) {
      return { heroRim: 0.78, heroCol: CLASS_RIM[entity.classId] || 0xdbeaff };
    }
    return null;
  }

  const GP = ChronoRiftCoOpGame.prototype;
  const orig = { upgradeEntityToGLB: GP.upgradeEntityToGLB, updateMMOWorld: GP.updateMMOWorld, attachWeaponsToEntity: GP.attachWeaponsToEntity };
  const _d = new THREE.Vector3();

  Object.assign(GP, {
    upgradeEntityToGLB(entity, modelKey, scale) {
      const r = orig.upgradeEntityToGLB.apply(this, arguments);
      const profile = creatureFinish.get(modelKey);
      const hOpts = heroRimOptsFor(this, entity, modelKey) || profile;
      if (entity && entity === this.player) {
        const rig = entity.glbNode;
        entity._contactFeet = rig ? [rig.getObjectByName('foot_l'), rig.getObjectByName('foot_r')].filter(Boolean) : null;
      }
      if (entity && entity.materials) {
        const fungi = entity.typeKey === 'big_mushroomking' ? 1 :
          (entity.typeKey === 'sporecap_brute' || entity.typeKey === 'sporecap') ? .65 : 0;
        entity.materials.forEach(m => {
          makeAnime(m,hOpts);
          finishCreature(m, profile, modelKey, entity.isElite);
          if (fungi && m.isMeshStandardMaterial) ensureAnimeLocal(m).uMycelium.value = fungi;
        });
      }
      // characters use the terrain-fitted contact shadows (mmo_grounding.js) now;
      // drop the old flat blob so they don't double up
      if (entity && entity.meshRoot && this.contactShadowMat && this.charAO) {
        for (let i = entity.meshRoot.children.length - 1; i >= 0; i--) {
          const c = entity.meshRoot.children[i];
          if (c.material === this.contactShadowMat) entity.meshRoot.remove(c);
        }
      }
      return r;
    },

    // Weapons/shields are clones of shared cache models (materials shared across
    // every hero holding them): patch those shared materials once.
    attachWeaponsToEntity(entity) {
      const r = orig.attachWeaponsToEntity.apply(this, arguments);
      if (entity && entity.meshRoot) {
        entity.meshRoot.traverse((o) => {
          if (!o.userData || !o.userData.isAttachedWeapon) return;
          o.traverse((c) => {
            if (c.isMesh && c.material) (Array.isArray(c.material) ? c.material : [c.material]).forEach((m) => makeAnime(m, { preserveMetal: true }));
          });
        });
      }
      return r;
    },

    updateAnimeShading() {
      const exterior = this.groundUniforms?.uExterior;
      AU.uNaturalLight.value = this.inCove && this.inCove() ? 0.85 :
        0.9 * (exterior?.value || 0);
      const sl = this.sunLight;
      if (!sl || !this.camera) return;
      _d.copy(sl.position).sub(sl.target.position);
      if (_d.lengthSq() < 1e-6) _d.set(0, 1, 0);
      _d.normalize().transformDirection(this.camera.matrixWorldInverse);
      AU.uAnimeSunV.value.copy(_d);
      AU.uAnimeSunCol.value.copy(sl.color).multiplyScalar(Math.min(1.5, sl.intensity * 0.6));
      const night = this.skyUniforms && this.skyUniforms.uNight ? this.skyUniforms.uNight.value : (this.nightFactor || 0);
      AU.uAnimeNight.value = night;
      AU.uAnimeTime.value = this.clock ? this.clock.getElapsedTime() : (performance.now() * 0.001);
      // warm multiply fades to neutral at night; shadows a touch bluer
      AU.uAnimeWarm.value.setRGB(1.08 - 0.08 * night, 1.0, 0.9 + 0.1 * night);
      AU.uAnimeShadow.value.setRGB(0.80 - 0.08 * night, 0.76 - 0.04 * night, 1.06);
      AU.uAnimeFill.value.setRGB(0.24 - 0.04 * night, 0.23 - 0.03 * night, 0.34);
      AU.uAnimeRim.value.setRGB(1.0 - 0.26 * night, 0.86 + 0.02 * night, 0.66 + 0.34 * night);
      AU.uAnimeRimK.value = 0.48 + 0.28 * night;            // silhouettes pop crisply under moonlight
      // Shipwreck Cove (mmo_cove.js): a quieter rim that takes the colour of the cove's light
      // (warm at dawn, violet in the storm, ember in Ignaroth's wrath)
      const M = this._cvMood;
      if (M && M.sun && M.upper && this.inCove && this.inCove()) {
        AU.uAnimeRim.value.copy(M.sun).lerp(M.upper, 0.35);
        AU.uAnimeRimK.value = 0.25;
      }
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      this.updateAnimeShading();
    }
  });

  // Entities built before this script loaded (unlikely) get patched on first update
  const origInit = GP.initMMOWorld;
  GP.initMMOWorld = function () {
    origInit.call(this);
    const all = [this.player].concat(this.townNPCs || [], this.monsters || [], this.aiAllies || []);
    all.forEach((e) => {
      if (!e) return;
      const profile = creatureFinish.get(e.modelKey);
      const hOpts = heroRimOptsFor(this, e, e.modelKey) || profile;
      if (e.materials) e.materials.forEach((m) => {
        makeAnime(m, hOpts);
        finishCreature(m, profile, e.modelKey, e.isElite);
      });
      if (e.meshRoot && this.contactShadowMat && this.charAO) {
        for (let i = e.meshRoot.children.length - 1; i >= 0; i--) {
          if (e.meshRoot.children[i].material === this.contactShadowMat) e.meshRoot.remove(e.meshRoot.children[i]);
        }
      }
    });
  };
})();
