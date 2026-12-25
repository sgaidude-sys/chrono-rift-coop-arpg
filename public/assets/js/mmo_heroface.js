// Heroine faces: blink, squint, mouth open, smile and frown for the four hero models.
// The heroes' eyes and mouth are painted into a fragmented texture atlas on a low-poly face, so
// morph targets would only smear them. Instead the expressions are painted in the fragment shader
// in the model's rest pose: each eye and the mouth has a small frame (centre, half size) and a skin
// plane fitted to the face, which keeps hair strands in front of the eyes untouched.
// Data comes from tools/face_morphs/heroines/hero_landmarks.py. Only attach to film-owned actors.
(function () {
  'use strict';
  // Rest-pose frames in Blender axes (x across, y depth, z up), metres. eyes[0] = her right eye.
  // c = centre (x,z), s = half size (x,z), p = skin depth y = p0 + p1 u + p2 v + p3 u^2 + p4 v^2 + p5 uv in frame units.
  const DATA = {"vanguard":{"eyes":[{"c":[-0.03975,1.53707],"s":[0.01618,0.00985],"p":[-0.00297,-0.00204,-0.0034,-0.00112,-0.00253,0.00162]},{"c":[0.03412,1.53707],"s":[0.01618,0.00985],"p":[-0.00295,0.00265,-0.00304,-0.00088,-0.00222,-0.00092]}],"mouth":{"c":[-0.00405,1.48249],"s":[0.01759,0.00967],"p":[-0.02633,-0.0005,-0.00277,0.00587,0.00155,-0.00012]},"skin":[0.98431,0.87059,0.79216],"lid":[0.88259,0.76953,0.68929]},"arcanist":{"eyes":[{"c":[-0.03834,1.50461],"s":[0.01759,0.01055],"p":[-0.00739,-0.0098,-0.00729,-0.00217,-0.00336,-0.00235]},{"c":[0.03412,1.50461],"s":[0.01759,0.01055],"p":[-0.00722,0.00784,-0.00566,-0.00039,-0.00237,0.00031]}],"mouth":{"c":[-0.00334,1.44968],"s":[0.01407,0.00774],"p":[-0.02463,-0.00012,-0.00256,0.00259,0.00041,-0.0]},"skin":[0.94118,0.87059,0.82353],"lid":[0.868,0.80965,0.75494]},"berserker":{"eyes":[{"c":[-0.03975,1.41177],"s":[0.01829,0.01337],"p":[0.00026,-0.00488,-0.0077,-0.01004,-0.00304,-0.00313]},{"c":[0.03201,1.41317],"s":[0.01829,0.01337],"p":[-0.00205,0.0006,-0.00664,-0.00535,-0.00382,0.00134]}],"mouth":{"c":[-0.00616,1.36423],"s":[0.01477,0.00813],"p":[-0.01435,-0.00047,-0.00451,0.00497,0.00082,-0.0]},"skin":[0.95686,0.79216,0.6902],"lid":[0.83518,0.65647,0.56165]},"ranger":{"eyes":[{"c":[-0.03482,1.44428],"s":[0.0204,0.01407],"p":[-0.00387,-0.00885,-0.00675,-0.00373,-0.00592,-0.00197]},{"c":[0.03201,1.44568],"s":[0.0204,0.01407],"p":[-0.003,0.00733,-0.00684,-0.00484,-0.00495,0.00193]}],"mouth":{"c":[-0.00053,1.39639],"s":[0.01477,0.00813],"p":[-0.02111,0.0011,-0.00325,0.00437,-0.00013,0.00013]},"skin":[0.97255,0.8549,0.74902],"lid":[0.88259,0.77318,0.682]}};
  // Close-up face plates (film only): a front projection of each face, upscaled 4x with Real-ESRGAN
  // (anime 6B) from the atlas, where the whole face is only ~60x80 texels. Alpha holds the depth of
  // the front-most surface (0 = empty, 160..255 = y from -0.065 to +0.035 m), so the plate only lands
  // on the surface it was taken from. Box = [x0, x1, z0, z1] in the same rest-pose axes.
  // Built by tools/face_morphs/heroines/face_plates.py.
  const PLATE = {"vanguard": [-0.075, 0.075, 1.40953, 1.60953], "arcanist": [-0.075, 0.075, 1.39958, 1.59958], "berserker": [-0.075, 0.075, 1.30604, 1.50604], "ranger": [-0.075, 0.075, 1.33644, 1.53644]};
  const PLATE_DEPTH = [-0.065, 0.10];
  // Crisp irises drawn over the plate (an iris is ~13 texels in the atlas): per eye [cx, cy, rx, ry, top]
  // in that eye's frame units (top = where the painted upper lash starts), plus mid and shadow colours (sRGB).
  const IRIS = {"vanguard":{"eyes":[[-0.08,-0.15,0.68,0.85,0.62],[0.06,-0.15,0.69,0.85,0.62]],"mid":[0.86,0.6,0.3],"dark":[0.42,0.24,0.1]},"arcanist":{"eyes":[[-0.08,-0.07,0.58,0.92,0.72],[-0.02,-0.05,0.6,0.9,0.72]],"mid":[0.7,0.38,0.92],"dark":[0.3,0.1,0.5]},"berserker":{"eyes":[[-0.04,-0.15,0.6,0.75,0.45],[-0.45,-0.19,0.62,0.72,0.48]],"mid":[0.9,0.58,0.25],"dark":[0.45,0.2,0.08]},"ranger":{"eyes":[[0,-0.25,0.52,0.85,0.55],[-0.1,-0.25,0.6,0.85,0.55]],"mid":[0.4,0.72,0.45],"dark":[0.12,0.32,0.2]}};
  // Skin tone around each eye on the plate (sRGB), used to fill the drawn lids.
  const LIDSKIN = {"vanguard": [[0.98, 0.839, 0.753], [0.988, 0.851, 0.769]], "arcanist": [[0.969, 0.863, 0.82], [0.98, 0.875, 0.824]], "berserker": [[0.965, 0.757, 0.667], [0.976, 0.765, 0.671]], "ranger": [[0.984, 0.843, 0.737], [0.984, 0.843, 0.737]]};
  // Drawn eye size per heroine (berserker's and ranger's eye frames are larger than the others').
  const EYE_SCALE = { vanguard: 1, arcanist: 1, berserker: .84, ranger: .88 };
  // Fringe colour per heroine (median of the plate's fringe), for strands painted with the old eye.
  const HAIR = { vanguard: [.925, .8, .639], arcanist: [.831, .816, .89], berserker: [.298, .235, .247], ranger: [.353, .278, .263] };
  // Brow colour per heroine (sRGB), a shade darker than her hair.
  const BROW = { vanguard: [.6, .42, .22], arcanist: [.5, .45, .62], berserker: [.32, .13, .09], ranger: [.26, .17, .1] };
  const EXPR = {
    neutral: {},
    blink: { blinkL: 1, blinkR: 1 },
    smile: { smile: 1, squint: .45 },
    grin: { smile: 1, open: .45, squint: .6 },
    sad: { frown: .8, blinkL: .3, blinkR: .3, browIn: 1 },
    angry: { frown: .6, squint: .35, blinkL: .15, blinkR: .15, browIn: -1 },
    surprised: { open: .7, browUp: 1 },
    tired: { blinkL: .55, blinkR: .55, frown: .2 },
    pain: { blinkL: .85, blinkR: .85, frown: .7, open: .3, browIn: .8 },
  };
  const VERT_DECL = `uniform mat4 hfRest; uniform mat3 hfNb; uniform vec4 hfDome, hfDomeR; uniform vec4 hfFace;
varying vec3 hfP; varying vec3 hfN; varying float hfK, hfH;   // hfK: 1 on the front of the face
// Anime faces read as a smooth dome, not as the low-poly facets: on the front of the face, bend the
// normal toward an ellipsoid behind it (rest pose, Blender axes) before skinning.
vec3 hfSmooth(vec3 n){
  vec3 p=(hfRest*vec4(position,1.0)).xyz, nb=normalize(mat3(hfRest)*n);
  vec3 r=(p-hfDome.xyz)/(hfDomeR.xyz*hfDomeR.xyz);
  float k=(1.-smoothstep(hfFace.x*.7,hfFace.x,abs(p.x)))*smoothstep(hfFace.y-.02,hfFace.y+.01,p.z)*(1.-smoothstep(hfFace.z-.01,hfFace.z+.02,p.z))*(1.-smoothstep(hfDome.y-.05,hfDome.y-.03,p.y));   // the front shell by position: socket walls and back-wound eye insets too
  // hair in front of the face: well ahead of the skin dome. It keeps its own texture (no plate, no smoothing).
  vec3 u=(p-hfDome.xyz)/hfDomeR.xyz; float ys=hfDome.y-hfDomeR.y*sqrt(max(0.,1.-u.x*u.x-u.z*u.z));
  hfH=smoothstep(.008,.016,ys-p.y)*step(.0001,k);
  k*=1.-hfH;
  hfK=k;
  return normalize(mix(n,hfNb*normalize(r),k*hfDome.w));
}
`;
  const FRAG_DECL = `
    uniform vec3 fmAim; uniform float fmFill; uniform vec4 hfRepairs[4];
    // Some expression ramps run in reverse, which GLSL smoothstep does not define.
    float fmSmooth(float a,float b,float x){ float u=clamp((x-a)/(b-a),0.,1.);return u*u*(3.-2.*u); }

    uniform vec4 hfE0, hfE1, hfM; uniform vec3 hfP0, hfP1, hfPM, hfQ0, hfQ1, hfQM, hfSkin, hfLid;
    uniform vec4 hfA;   // blinkR (eye 0), blinkL (eye 1), squint, open
    uniform vec4 hfB;   // smile, frown, wide, round
    varying vec3 hfP; varying vec3 hfN; varying float hfK, hfH;   // hfK: 1 on the front of the face
    uniform sampler2D hfPlate; uniform vec4 hfBox; uniform vec2 hfDep; uniform float hfPlateOn; uniform vec3 hfVC;
    // declared above three's own chunks, so it takes the material tint and decodes sRGB itself
    float fmLens=0.; vec3 fmEyeTint=vec3(0.); vec3 hfPC=vec3(0.), hfTint=vec3(1.); float hfPW=0.;   // plate colour and weight at this fragment (for hair occlusion)
    vec3 hfPlateMix(vec3 col, vec3 tint){
      vec2 pu=vec2((hfP.x-hfBox.x)/(hfBox.y-hfBox.x),(hfP.z-hfBox.z)/(hfBox.w-hfBox.z));
      vec4 t=texture2D(hfPlate,clamp(pu,0.,1.));   // sampled before any branch, so the mip level is well defined
      vec2 e=min(pu,1.-pu); if(hfPlateOn<=0.||min(e.x,e.y)<=0.) return col;
      float pd=hfDep.x+(t.a*255.-160.)/95.*hfDep.y;
      float w=max(step(150./255.,t.a),hfK)*mix(fmSmooth(.0045,.002,abs(hfP.y-pd)),1.,hfK)*max(fmSmooth(.3,.6,-normalize(hfN).y),hfK)*fmSmooth(0.,.05,min(e.x,e.y));
      vec3 lin=mix(t.rgb*.0773993808,pow(t.rgb*.9478672986+.0521327014,vec3(2.4)),vec3(greaterThan(t.rgb,vec3(.04045))));

     vec2 uvPx=vec2(pu.x,1.-pu.y)*vec2(240.,320.);
     float heal=0.;
     for(int i=0;i<4;i++){
       vec4 mask=hfRepairs[i];
       heal=max(heal,1.-smoothstep(.49,1.,length((uvPx-mask.xy)/mask.zw)));
     }
     lin=mix(lin,hfSkin,heal*(1.-hfH)*smoothstep(.05,.23,length(lin-hfSkin)));
     hfTint=tint; hfPC=tint*lin*hfVC; hfPW=w*hfPlateOn;
      hfPW*=1.-hfH;
      return mix(col,hfPC,hfPW);   // hfVC: the face's average vertex colour, minus the eye shapes
    }
    // 1 on the face skin (and recessed eyes behind it), 0 on hair or brim in front of it (nearer = more negative y)
    uniform vec4 hfI0, hfI1; uniform vec2 hfIT; uniform vec3 hfIm0, hfIm1, hfId0, hfId1; uniform float hfIrisOn;
    uniform float hfLiner; uniform vec3 hfL0, hfL1, hfBrowC; uniform vec2 hfBrow; uniform vec4 hfNose; uniform float hfEyeS; uniform vec3 hfHairC;
    float hfSS(float a,float b,float x){ return fmSmooth(a,b,x); }
    // Skin from the face plate at a rest-pose (x, z); falls back to the sampled lid tone.
    vec3 hfPlateAt(vec2 xz){
      vec2 pu=vec2((xz.x-hfBox.x)/(hfBox.y-hfBox.x),(xz.y-hfBox.z)/(hfBox.w-hfBox.z));
      vec4 t=texture2D(hfPlate,clamp(pu,vec2(.001),vec2(.999)));
      vec3 lin=mix(t.rgb*.0773993808,pow(t.rgb*.9478672986+.0521327014,vec3(2.4)),vec3(greaterThan(t.rgb,vec3(.04045))));
      return mix(hfLid,lin,hfPlateOn*step(150./255.,t.a));
    }
    float hfShell(vec2 q, vec3 P, vec3 Q){ float d=hfP.y-(P.x+P.y*q.x+P.z*q.y+Q.x*q.x*q.x+Q.y*q.y*q.y+Q.z*q.x*q.y); return fmSmooth(-.0065,-.0035,d)*fmSmooth(.024,.018,d); }   // recessed eyeballs sit up to ~2 cm behind
    // Eye, drawn whole over the painted anime eye with Lyra's proportions: an almond opening about
    // 0.42 as tall as wide, upturned at the outer corner, white either side of a round iris whose top
    // sits under the upper lid, a lid crease, a lash line that flicks at the outer corner.
    // q: frame units (x across, y up); ar = frame half-width / half-height (makes things round in world).
    vec3 hfEye(vec3 col, vec4 E, vec3 P, vec3 Q, float b, float sq, vec4 I, float top, vec3 ic, vec3 id, float outer, vec3 skin){
      vec2 q=vec2((hfP.x-E.x)/E.z,(hfP.z-E.y)/E.w);
      if(abs(q.x)>2.9||abs(q.y)>3.9) return col;
      float m=hfShell(q,P,Q)*hfIrisOn;
      // hair strands kept on the plate cover the drawn eye (their colour is far from the eye's skin)
      vec3 sref=skin*hfVC*hfTint;
      m*=1.-hfPW*hfSS(.18,.32,length(hfPC/max(dot(hfPC,vec3(.33)),.02)-sref/max(dot(sref,vec3(.33)),.02))+abs(log(max(dot(hfPC,vec3(.33)),.02)/max(dot(sref,vec3(.33)),.02)))*.25);
      if(m<=0.) return col;
      float cover=hfSS(1.,.86,length(vec2(q.x/1.62,(q.y-.02)/1.95)));      // hides the painted eye (no plate)
      float ar=E.z/E.w;
      float x0=I.x*.22, y0=I.y+.02*ar;                                   // irises nearly centred: no wandering gaze
      q=vec2(x0,y0)+(q-vec2(x0,y0))/hfEyeS;                               // per-heroine eye size
      float xn=(q.x-x0)/1.5, xo=xn*outer, t=max(0.,1.-xn*xn);
      float yu=y0+.597*ar*pow(t,.55)+.15*ar*max(xo,0.)*t-.05*ar*max(-xo,0.);   // flat, level upper lid; outer corner lifted, inner corner lower
      float yl=y0-.355*ar*pow(t,.84)+.08*ar*max(xo,0.);                     // lower lid, flat and rising to the outer corner
      float ache=hfBrow.y;
      yu+=.108*ar*ache*(-xo)*t;
      float yuE=mix(yu,yl+.018*ar,b);                                       // blink: the upper lid comes down
      float ylE=mix(yl,mix(yl,yu,.42),sq*(1.-b));                          // squint: the lower lid rises
      float open=hfSS(0.,.06,t)*hfSS(ylE-.03,ylE+.03,q.y)*hfSS(yuE+.03,yuE-.03,q.y);
      // white: cool, shaded under the lid, a touch pink at the corners
      vec3 eye=mix(skin,vec3(.93,.93,.95),.6);                               // whites tinted by the skin, never paper white
      eye*=mix(1.,.34,hfSS(yuE-.66*ar,yuE,q.y));
      eye=mix(eye,vec3(.85,.62,.6),hfSS(.7,1.,abs(xn))*.5);
      // iris, round in world, top tucked under the lid
      vec2 d=vec2(q.x-x0-I.z*(fmAim.x-.119*outer),q.y-(y0+I.w*fmAim.y-.086*ar*b))/(I.zw*1.38); float e=length(d);   // the painted (Tripo) iris size per heroine, from IRIS
      float iw=hfSS(1.,.925,e);
      float g=clamp(d.y*.5+.5,0.,1.);
      vec3 c=mix(min(ic*1.3+.04,vec3(1.)),ic,hfSS(.05,.5,g));
      c=mix(c,id,hfSS(.45,.95,g));
      float spoke=atan(d.y,d.x);
      float ring=hfSS(.38,.52,e)*hfSS(.92,.66,e);
      c*=.94+(.108*sin(spoke*25.)+.066*sin(spoke*47.))*ring;
      vec3 fire=mix(ic,vec3(1.,.785,.43),.24);
      c+=.43*fire*ring*hfSS(.03,-.66,d.y);
      c+=.18*fire*exp(-90.*pow(abs(e-.51),2.))*hfSS(.28,-.38,d.y);
      c=mix(c,id*.215,hfSS(.84,.95,e));
      c=mix(c,id*.095,hfSS(1.,.9,e/.42));                                    // pupil
      c*=mix(1.,.32,hfSS(yuE-.69*ar,yuE,q.y));                              // deeper lid shadow on the iris                                // lid shadow on the iris
      // Reflection stays on the key-light side of both eyes.
      float key=hfSS(1.,.38,length((d-vec2(-.35,.04))/vec2(.135,.116)));
      float pin=hfSS(1.,.35,length((d-vec2(.48,-.25))/vec2(.071,.06)));
      float jet=hfSS(.085,.006,abs(length(d-vec2(0.,.02))-.73))*hfSS(-.48,-.75,d.y);
      float glass=(key*.64+pin*.45+jet*.16)*open*iw*(1.-b);
      fmLens=max(fmLens,m*glass);
      fmEyeTint+=m*open*mix(vec3(.042,.031,.028),c*.17,iw);
      eye=mix(eye,c,iw);
      vec3 lidSkin=skin*mix(1.,.9,hfSS(-.2*ar,.5*ar,q.y-y0));          // lids a shade darker toward the crease
      vec3 base=mix(mix(col,lidSkin,cover),col,hfPlateOn);              // the clean plate needs no cover
      vec3 res=mix(base,eye,open);
      // lid crease above the eye, and the lash lines
      float yc=yu+.3*ar*pow(t,.5)*(1.-b*.6);
      res=mix(res,res*.88,hfSS(.05*ar,.0,abs(q.y-yc))*hfSS(.35,.75,t)*hfSS(-.6,.2,xo)*.5);   // short crease, outer half only
      float th=mix(.129,.333,hfSS(-.8,.8,xo))*ar*.5;                         // a bolder upper lash line
      float yline=yuE+th*.45+hfSS(.8,1.08,xo)*.08*ar*(xo-.8);              // small flick at the outer corner
      float lash=hfSS(th,th*.35,abs(q.y-yline))*hfSS(-1.04,-.9,xo)*(1.-hfSS(1.0,1.1,xo))*hfLiner;
      res=mix(res,vec3(.023,.011,.016),lash);
      float lashTip=hfSS(.076,.02,abs(q.y-y0-ar*(.12+.84*(xo-.88))))*hfSS(.83,.98,xo)*hfSS(1.21,1.,xo)*(1.-b);
      res=mix(res,vec3(.046,.017,.02),lashTip);
      float water=hfSS(.026,.006,abs((q.y-ylE)/ar+.016))*t*(1.-b)*hfSS(.32,.83,abs(xo));
      fmLens+=water*m*.23;

      float low=hfSS(.03*ar,.008*ar,abs(q.y-ylE))*hfSS(.2,.6,xo)*hfSS(1.,.8,xo)*(1.-b);   // small lower lash, outer corner
      res=mix(res,res*.55,low*.8);
      // brow: a tapered arc above the eye, thick at the inner end; browUp lifts it, browIn tilts the
      // inner end (+ sad / worried, - angry)
      float bx=(q.x-x0)/1.6, bo=bx*outer, bt=max(0.,1.-bx*bx);
      float yb=y0+(1.116+.26*hfBrow.x)*ar+.04*ar*pow(bt,.7)-.03*ar*max(bo,0.)+(hfBrow.y-.25)*.32*ar*hfSS(.2,-1.,bo);   // low, straight, inner end a touch down
      float bth=mix(.11,.035,hfSS(-1.,1.,bo))*ar;
      float brow=hfSS(bth,bth*.4,abs(q.y-yb))*hfSS(-1.12,-.95,bo)*hfSS(1.08,.9,bo);
      res=mix(res,hfBrowC,brow*.9);
      return mix(col,res,m*hfSS(1.,.9,length(vec2(q.x/2.4,(q.y-.2)/3.1))));
    }
    // Mouth: closed curve for smile/frown, or an open anime mouth: near-flat top, rounded bottom,
    // teeth band, tongue and a dark throat. wide / round reshape it into visemes (I/E vs O/U).
    vec3 hfMouth(vec3 col, vec4 E, vec3 P, vec3 Q, float open, float smile, float frown, float wide, float round){
      vec2 q=vec2((hfP.x-E.x)/E.z,(hfP.z-E.y)/E.w);
      // nose (hfNose = tip x, z, size): anime style, lit from the left. A curved shadow under the tip,
      // a soft shade down the right side of the bridge, a nostril hint and a small highlight on the tip.
      vec2 nq=vec2(hfP.x-hfNose.x,hfP.z-hfNose.y)/hfNose.z;
      if(abs(nq.x)<2.5&&nq.y>-1.5&&nq.y<5.){
        vec3 sh=col*vec3(.66,.5,.5);
        float under=hfSS(.2,.05,abs(nq.y+.12-.35*(nq.x-.2)*(nq.x-.2)))*hfSS(.85,.35,abs(nq.x-.2));
        float bridge=hfSS(.32,.08,abs(nq.x-.42-.04*nq.y))*hfSS(4.2,1.,nq.y)*hfSS(-.1,.5,nq.y);
        float nostril=hfSS(.17,.07,length(vec2(nq.x-.55,nq.y+.05)/vec2(1.,.7)));
        col=mix(col,sh,min(1.,under*.9+bridge*.42+nostril*.5)*hfPlateOn);
        float hi=hfSS(.3,.05,length(vec2(nq.x+.12,nq.y-.45)/vec2(1.,1.4)));
        col=mix(col,min(col*1.18,vec3(1.)),hi*.6*hfPlateOn);
      }
      if(abs(q.x)>1.6||abs(q.y)>2.6) return col;
      float m=hfShell(q,P,Q); float x2=q.x*q.x;
      float shut=1.-fmSmooth(.04,.18,open);
      float curve=max(max(smile,frown),round*.6)*shut;
      col=mix(col,hfSkin,fmSmooth(.22,.1,abs(q.y))*fmSmooth(1.05,.9,abs(q.x))*max(max(smile,frown)*shut,fmSmooth(.1,.3,open))*m*(1.-hfPlateOn));  // retire the painted line (no plate)
      float k=smile*.7-frown*.6, cw=1.-round*.45;
      float yl=k*x2/(cw*cw)-k*.3;
      float line=fmSmooth(.12,.05,abs(q.y-yl))*fmSmooth(cw,cw*.75,abs(q.x))*curve;
      col=mix(col,vec3(.42,.17,.15)*hfSkin,line*m);
      float w=max(.24,.52+.2*open+.28*wide-.25*round+.08*smile);
      float h=open*(1.4+.4*round-.5*wide+.15*smile);
      float xn=q.x/w, inX=max(0.,1.-xn*xn);
      float top=.04+smile*.16*min(1.,xn*xn)-frown*.1*min(1.,xn*xn);      // corners lift with a smile
      float yb=top-h*pow(inX,.5+.3*wide);                                // squarer bottom for wide shapes
      float yt=top+h*.18*round*pow(inX,.7);                              // O/U bulge the top lip too
      float ed=.05;
      float inside=fmSmooth(0.,.08,inX)*fmSmooth(yb-ed,yb+ed,q.y)*fmSmooth(yt+ed,yt-ed,q.y)*step(.03,h);
      if(inside>0.){
        float dep=clamp((yt-q.y)/max(h,.001),0.,1.);
        vec3 c=mix(vec3(.32,.08,.09),vec3(.1,.02,.025),fmSmooth(.0,.45,dep)*(1.-fmSmooth(.75,1.,dep)*.4));
        float teeth=fmSmooth(h*.2,h*.13,yt-q.y)*fmSmooth(.25,.45,open)*(1.-round*.8)*fmSmooth(.95,.7,abs(xn));
        c=mix(c,vec3(.80,.68,.61),teeth*.72);
        float tg=length(vec2(q.x/(w*.62),(q.y-(yb+h*.2))/(h*.32+.001)));
        c=mix(c,vec3(.78,.33,.35),fmSmooth(1.,.85,tg)*fmSmooth(.3,.6,open)*(1.-wide*.5));
        col=mix(col,c,inside*m);
      }
      // Lips (Lyra-like): a darker upper lip with a cupid's bow, a fuller lower lip with a soft highlight.
      float wl=max(w*1.08,.62), xl=q.x/wl, tl=max(0.,1.-xl*xl);
      float bow=.07*exp(-xl*xl/.02);
      float upTop=yt+.32*pow(tl,.55)-bow;
      float up=fmSmooth(yt-.02,yt+.04,q.y)*fmSmooth(upTop+.05,upTop-.03,q.y)*fmSmooth(0.,.1,tl);
      float loBot=yb-.42*pow(tl,.6);
      float lo=fmSmooth(yb+.03,yb-.03,q.y)*fmSmooth(loBot-.05,loBot+.04,q.y)*fmSmooth(0.,.1,tl);
      vec3 lipC=hfSkin*vec3(.88,.54,.55);
      col=mix(col,lipC*.82,up*m*.75);
      col=mix(col,lipC,lo*m*.7);
      col=mix(col,min(lipC*1.25,vec3(1.)),lo*m*fmSmooth(1.,.3,length(vec2(xl/.35,(q.y-(yb+loBot)*.5)/.1)))*.5);
      float seam=fmSmooth(.088,.019,abs(q.y-top))*fmSmooth(0.,.15,tl)*(1.-fmSmooth(.03,.12,h));   // closed: the line between the lips
      return mix(col,lipC*.21,seam*m*.96);
    }

`;
  const FILM_LIGHT = `
     // A little warm reflected light across cheeks and a dark fringe contact.
     float area=clamp(hfK*(1.-hfH),0.,1.);
     if(area>.001){
       vec2 rel=(hfP.xz-vec2((hfE0.x+hfE1.x)*.5,hfE0.y))/vec2(.069,.093);
       float cheek=exp(-8.*pow(abs((abs(rel.x)-.58)),2.)-40.*pow(abs(rel.y+.27),2.));
       float crown=smoothstep(-.18,.30,rel.y);
       float edgeFall=1.-.68*smoothstep(.5,1.,length(rel*vec2(.88,1.)));
       float sides=smoothstep(.45,1.,length(rel*vec2(1.1,.85)));
       float underBangs=smoothstep(-.11,.36,rel.y+.13*cos(rel.x*6.8));
       float noseTint=exp(-90.*pow(abs(rel.x-.085),2.)-22.*pow(abs(rel.y+.19),2.));
       vec2 sn=(hfP.xz-hfNose.xy)/hfNose.z;
       float tipShadow=exp(-dot((sn-vec2(.23,-.27))*vec2(1.9,4.),(sn-vec2(.23,-.27))*vec2(1.9,4.)));
       float tipLight=exp(-dot((sn-vec2(-.12,.05))*vec2(3.,2.2),(sn-vec2(-.12,.05))*vec2(3.,2.2)));
       gl_FragColor.rgb*=1.-(.19*crown+.156*underBangs+.28*sides+.112*noseTint)*area;
       gl_FragColor.rgb+=area*fmFill*edgeFall*((.158-.088*crown)*diffuseColor.rgb*vec3(1.,.855,.83)+cheek*vec3(.042,.003,.002));
       float noseLine=exp(-pow((abs(sn.x-.16))/.365,2.)-pow(abs(sn.y+.34+.06*sn.x)/.093,2.));
       gl_FragColor.rgb*=1.-(.43*tipShadow+.22*noseLine)*area;
       gl_FragColor.rgb+=area*.065*tipLight*vec3(.96,.66,.48);
       gl_FragColor.rgb+=fmEyeTint*.5*(1.-hfH);
       gl_FragColor.rgb+=fmLens*vec3(1.12,.91,.78);
     }
  `;
  const FRAG_APPLY = `
    diffuseColor.rgb=hfPlateMix(diffuseColor.rgb,diffuse);
    if(hfPW>0. || hfK>0. || hfH>0.) {
    vec3 hfC0=diffuseColor.rgb;
    diffuseColor.rgb=hfEye(diffuseColor.rgb,hfE0,hfP0,hfQ0,hfA.x,hfA.z,hfI0,hfIT.x,hfIm0,hfId0,-1.,hfL0);
    diffuseColor.rgb=hfEye(diffuseColor.rgb,hfE1,hfP1,hfQ1,hfA.y,hfA.z,hfI1,hfIT.y,hfIm1,hfId1,1.,hfL1);
    diffuseColor.rgb=hfMouth(diffuseColor.rgb,hfM,hfPM,hfQM,hfA.w,hfB.x,hfB.y,hfB.z,hfB.w);
    // hair in front keeps its own texture, except where Tripo painted the old eye onto a strand
    { vec3 hc=hfHairC*hfTint*hfVC; float lh=dot(hc,vec3(.33)), lc=dot(hfC0,vec3(.33));
      float far=hfSS(.12,.25,length(hfC0/max(lc,.01)-hc/max(lh,.01))*.5+abs(log(max(lc,.005)/max(lh,.005)))*.35);
      float z=max(hfSS(1.,.8,length(vec2((hfP.x-hfE0.x)/hfE0.z/2.6,(hfP.z-hfE0.y)/hfE0.w/3.2))),hfSS(1.,.8,length(vec2((hfP.x-hfE1.x)/hfE1.z/2.6,(hfP.z-hfE1.y)/hfE1.w/3.2))));
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(hfC0,hc*mix(.85,1.1,hfSS(-.5,.5,lc-lh)),far*z),hfH); }
    }
  `;
  const lin = (c) => new THREE.Color(c[0], c[1], c[2]).convertSRGBToLinear();
  const v4 = (f) => new THREE.Vector4(f.c[0], f.c[1], f.s[0], f.s[1]);
  const v3 = (f) => new THREE.Vector3(f.p[0], f.p[1], f.p[2]);
  const q3 = (f) => new THREE.Vector3(f.p[3], f.p[4], f.p[5]);

  // Small remnants of the source ink under the fringe, in 240 x 320 plate space.
  const REPAIR = {
    berserker:[[39,180,7,11],[50,188,14,12],[173,188,13,15],[93,149,8,12]],
    ranger:[[75,146,9,11],[53,195,12,9],[178,194,13,15]],
    vanguard:[[58,193,10,10],[179,184,8,8]],
    arcanist:[[49,181,8,14],[188,174,6,13]]
  };

  // Same rest-space fit as the Blender preview. Only the recessed eye surfaces
  // are relaxed, by at most 5.5 mm. Film geometry is private to each GLTF load.
  function fitSockets(geometry, rest, eyes) {
    const pos=geometry.attributes.position, point=new THREE.Vector3(), inv=rest.clone().invert();
    const ramp=(x,a,b)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
    for(let i=0;i<pos.count;i++){
      point.fromBufferAttribute(pos,i).applyMatrix4(rest);
      if(Math.abs(point.x)>.075||point.z<1.30||point.y>.06)continue;
      for(const eye of eyes){
        const x=(point.x-eye.c[0])/eye.s[0], z=(point.z-eye.c[1])/eye.s[1];
        if(Math.abs(x)>2.23||Math.abs(z)>2.09)continue;
        const r=Math.hypot(x/1.61,z/1.51);
        if(r>=1.38)continue;
        const [a,b,c,d,e,f]=eye.p;
        const depth=point.y-(a+b*x+c*z+d*x*x+e*z*z+f*x*z);
        if(depth<=-.00045||depth>=.023)continue;
        const amount=Math.min(.0055,(depth+.00045)*.72)*ramp(depth,-.003,.003)*ramp(r,1.38,.82)*ramp(depth,.023,.016);
        if(amount<=.00006)continue;
        point.y-=amount;
        point.applyMatrix4(inv);
        pos.setXYZ(i,point.x,point.y,point.z);
        break;
      }
    }
    pos.needsUpdate=true;
  }

  function loadPlate(cls, base='assets/models/heroes/face/') {
    return new Promise(resolve=>new THREE.TextureLoader().load(base+'hero_'+cls+'_face.webp?v=4',t=>{
      t.encoding=THREE.LinearEncoding; // sRGB decoded by the shader, alpha holds depth.
      t.anisotropy=4;
      resolve(t);
    },undefined,()=>resolve(null)));
  }

  // attach(model, cls): model = gltf.scene of hero_<cls>.glb (any scale or parent). Call it after any
  // other onBeforeCompile is set on the material; this one chains it.
  // opt.plates: false to skip the close-up face plate; opt.irises: false to keep the painted irises;
  // opt.smooth: face shading smoothing 0..1 (default .8); opt.base: folder of hero_<cls>_face.webp.
  function attach(model, cls, opt = {}) {
    const D = DATA[cls]; if (!D) return null;
    let mesh = null; model.traverse((o) => { if (!mesh && o.isSkinnedMesh) mesh = o; });
    if (!mesh) return null;
    model.updateMatrixWorld(true);
    // geometry -> gltf scene -> Blender axes (x, -z, y)
    const rel = new THREE.Matrix4().copy(model.matrixWorld).invert().multiply(mesh.matrixWorld);
    const toBl = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1);
    const U = {
      hfRest: { value: toBl.multiply(rel) },
      fmAim:{value:new THREE.Vector3()}, fmFill:{value:1},
      hfRepairs:{value:Array.from({length:4},(_,i)=>new THREE.Vector4(...(REPAIR[cls][i]||[-50,-50,1,1]))) },
      hfE0: { value: v4(D.eyes[0]) }, hfE1: { value: v4(D.eyes[1]) }, hfM: { value: v4(D.mouth) },
      hfP0: { value: v3(D.eyes[0]) }, hfP1: { value: v3(D.eyes[1]) }, hfPM: { value: v3(D.mouth) },
      hfQ0: { value: q3(D.eyes[0]) }, hfQ1: { value: q3(D.eyes[1]) }, hfQM: { value: q3(D.mouth) },
      hfSkin: { value: lin(D.skin) }, hfLid: { value: lin(D.lid) },
      hfA: { value: new THREE.Vector4() }, hfB: { value: new THREE.Vector4() },
      hfPlate: { value: null }, hfPlateOn: { value: 0 }, hfVC: { value: new THREE.Vector3(1, 1, 1) },
      hfI0: { value: new THREE.Vector4().fromArray(IRIS[cls].eyes[0]) }, hfI1: { value: new THREE.Vector4().fromArray(IRIS[cls].eyes[1]) },
      hfIT: { value: new THREE.Vector2(IRIS[cls].eyes[0][4], IRIS[cls].eyes[1][4]) },
      hfIm0: { value: lin(IRIS[cls].mid) }, hfIm1: { value: lin(IRIS[cls].mid) }, hfId0: { value: lin(IRIS[cls].dark) }, hfId1: { value: lin(IRIS[cls].dark) },
      hfIrisOn: { value: opt.irises === false ? 0 : 1 }, hfLiner: { value: opt.liner == null ? .95 : opt.liner }, hfL0: { value: lin(LIDSKIN[cls][0]) }, hfL1: { value: lin(LIDSKIN[cls][1]) }, hfBrowC: { value: lin(BROW[cls]) }, hfBrow: { value: new THREE.Vector2() }, hfNose: { value: new THREE.Vector4() }, hfEyeS: { value: EYE_SCALE[cls] }, hfHairC: { value: lin(HAIR[cls]) },
      hfNb: { value: new THREE.Matrix3() }, hfDome: { value: new THREE.Vector4() }, hfDomeR: { value: new THREE.Vector4(.075, .085, .1, 0) }, hfFace: { value: new THREE.Vector4() },
      hfBox: { value: new THREE.Vector4().fromArray(PLATE[cls]) }, hfDep: { value: new THREE.Vector2().fromArray(PLATE_DEPTH) },
    };
    // Blender-axis normals back to geometry space: n_geom = transpose(M) n_bl, M = mat3(hfRest).
    U.hfNb.value.setFromMatrix4(U.hfRest.value).transpose();
    const ez = (D.eyes[0].c[1] + D.eyes[1].c[1]) / 2, mz = D.mouth.c[1];
    const fy = (D.eyes[0].p[0] + D.eyes[1].p[0] + D.mouth.p[0]) / 3;   // face depth
    U.hfDome.value.set(0, fy + .07, (ez + mz) / 2, opt.smooth == null ? 1 : opt.smooth);
    U.hfFace.value.set(.068, mz - .03, ez + .035, 0);                   // half width, chin z, brow z
    { // the GLB's vertex colours shade the skin (and carry the old eyes): keep their average over the face
      const g = mesh.geometry, P = g.attributes.position, C = g.attributes.color, v = new THREE.Vector3(), a = [0, 0, 0];
      let n = 0;
      if (C) for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(U.hfRest.value);
        if (Math.abs(v.x) < .05 && v.z > mz - .02 && v.z < ez + .03 && v.y < fy + .015) { a[0] += C.getX(i); a[1] += C.getY(i); a[2] += C.getZ(i); n++; }
      }
      const k = C && C.normalized ? (C.array instanceof Uint8Array ? 255 : C.array instanceof Uint16Array ? 65535 : 1) : 1;   // r128 reads raw ints
      if (n) U.hfVC.value.set(a[0] / n / k, a[1] / n / k, a[2] / n / k);
    }
    U.hfNose.value.set(D.mouth.c[0] + .001, mz + (ez - mz) * .4, D.mouth.s[0] * .42, 0);
    // The player preloads a plate with the film. Standalone expression tests
    // may still request one asynchronously.
    if(opt.fitSockets)fitSockets(mesh.geometry,U.hfRest.value,D.eyes);
    let ready;
    if(opt.plate){
      U.hfPlate.value=opt.plate; U.hfPlateOn.value=1;
      ready=Promise.resolve(true);
    }else{
      const blank=new THREE.DataTexture(new Uint8Array(4),1,1);
      blank.needsUpdate=true;U.hfPlate.value=blank;
      ready=opt.plates===false?Promise.resolve(false):loadPlate(cls,opt.base).then(t=>{
        if(!t)return false;
        blank.dispose(); U.hfPlate.value=t; U.hfPlateOn.value=1; return true;
      });
    }
    const dress = (m) => {
      const prev = m.onBeforeCompile;
      m.onBeforeCompile = (s, r) => {
        if (prev) prev.call(m, s, r);
        Object.assign(s.uniforms, U);
        s.vertexShader = VERT_DECL + s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n objectNormal=hfSmooth(objectNormal);').replace('#include <begin_vertex>', '#include <begin_vertex>\n hfP=(hfRest*vec4(position,1.0)).xyz; hfN=mat3(hfRest)*normal;');
        s.fragmentShader = FRAG_DECL + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + FRAG_APPLY)   // after the GLB's vertex colours, which carry the old eye shading
          // On the face: the smooth dome normal as is (no normal map, which re-adds the sculpted eye and lip
          // rims, and no double-sided flip: the eye insets are wound backwards), matte non-metal skin.
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal=normalize(mix(normal,normalize(vNormal),hfK));')
          .replace('gl_FragColor.rgb += edge * mix(', 'gl_FragColor.rgb += edge * (1.-.97*hfK) * mix(')
          .replace('#include <tonemapping_fragment>', FILM_LIGHT+'\n#include <tonemapping_fragment>')
          .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor=mix(metalnessFactor,0.,hfK); roughnessFactor=mix(roughnessFactor,.85,hfK);');
      };
      const key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
      m.customProgramCacheKey = () => key() + '|heroface';
      m.needsUpdate = true;
    };
    if (!opt.bare) [].concat(mesh.material).forEach(dress);
    const F = controller(U); F.ready = ready; F.uniforms = U; F.dress = dress; F.bare = !!opt.bare; return F;
  }

  // Values ease toward a target mix; blinks and talking are layered on top.
  // Mouth shapes for speech: open / wide / round.
  const VISEME = {
    A: { open: .8, wide: .15 }, I: { open: .28, wide: .85 }, U: { open: .22, round: .95 },
    E: { open: .45, wide: .55 }, O: { open: .6, round: .7 }, M: {}, rest: {},
  };
  // Talking without a lip-sync track: vowels with natural lengths, a closed lip now and then.
  const TALK = ['A', 'I', 'M', 'O', 'E', 'A', 'U', 'E', 'M', 'A', 'O', 'I', 'E', 'A', 'M', 'U'];

  // Values ease toward a target mix; blinks and speech are layered on top.
  function controller(U) {
    const K = ['blinkL', 'blinkR', 'squint', 'open', 'smile', 'frown', 'browUp', 'browIn'], M = ['open', 'wide', 'round'];
    const cur = {}, tgt = {}; K.forEach((k) => { cur[k] = 0; tgt[k] = 0; });
    const mc = { open: 0, wide: 0, round: 0 }, mt = { open: 0, wide: 0, round: 0 };
    let rate = 4, talk = 0, vi = 0, vT = 0, level = -1, blinkIn = 1.5, blinkT = 0, auto = true, manual = false;
    const F = {
      values: cur, mouth: mc,
      expressions: EXPR, visemes: VISEME,
      set(name, amount = 1, seconds = .25) {
        const e = typeof name === 'string' ? (EXPR[name] || {}) : name;
        K.forEach((k) => { tgt[k] = (e[k] || 0) * amount; });
        rate = 1 / Math.max(.03, seconds);
      },
      talk(on) { talk = on ? 1 : 0; if (!on) M.forEach((k) => { mt[k] = 0; }); },
      // Hand-timed lip sync: face.viseme('O'); face.viseme(null) hands back to talk()/rest.
      viseme(v, amount = 1) {
        manual = v != null;
        const s = VISEME[v] || {}; M.forEach((k) => { mt[k] = (s[k] || 0) * amount; });
      },
      // Audio-driven: call every frame with the voice's loudness 0..1 (e.g. from an AnalyserNode).
      voice(v) { level = v == null ? -1 : Math.max(0, Math.min(1, v)); },
      autoBlink(on) { auto = !!on; },
      blink() { blinkT = .16; },
      update(dt) {
        K.forEach((k) => { cur[k] += (tgt[k] - cur[k]) * Math.min(1, dt * rate); });
        if (auto && (blinkIn -= dt) < 0) { blinkT = .16; blinkIn = 2.2 + Math.random() * 3.4; }
        const b = blinkT > 0 ? Math.sin((1 - (blinkT = Math.max(0, blinkT - dt)) / .16) * Math.PI) : 0;
        if (talk && !manual && (vT -= dt) <= 0) {
          const v = TALK[vi = (vi + 1) % TALK.length], s = VISEME[v], amp = .7 + Math.random() * .35;
          M.forEach((k) => { mt[k] = (s[k] || 0) * amp; });
          vT = v === 'M' ? .07 : .09 + Math.random() * .09;
          if (Math.random() < .08) { M.forEach((k) => { mt[k] = 0; }); vT = .18; }   // a breath between words
        }
        const k = Math.min(1, dt * 22);                     // the mouth moves quicker than the face
        M.forEach((n) => { mc[n] += (mt[n] - mc[n]) * k; });
        const lv = level >= 0 ? (.25 + level * 1.1) : 1;   // audio level scales the shapes when given
        U.hfA.value.set(Math.max(cur.blinkR, b), Math.max(cur.blinkL, b), cur.squint, Math.min(1, cur.open + mc.open * lv));
        U.hfBrow.value.set(cur.browUp, cur.browIn);
        U.hfB.value.set(cur.smile, cur.frown, Math.min(1, mc.wide * Math.min(1, lv)), Math.min(1, mc.round * Math.min(1, lv)));
      },
    };
    return F;
  }
  window.CR_HEROFACE = { DATA, EXPR, VISEME, attach, loadPlate };
})();
