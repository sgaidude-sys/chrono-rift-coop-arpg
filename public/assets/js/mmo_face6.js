// Heroine face, version 6: real anatomy. One adult head is bent to each heroine's own eye line, mouth, neck and hair, then
// given her own bones (tools: sculpt6.py, Blender). The features are still drawn on the skin, so every expression, blink,
// glance and speech shape of version 4 works unchanged. Off (version 4 shows) when the new look is off.
(function(){
'use strict';
const F4=window.CR_FACE4;if(!F4)return;
const Q=new URLSearchParams(location.search),K=window.CR_PBR;
if(K?!K.on:(Q.get('pbr')==='0'||Q.get('fx')==='low'||!!(window.matchMedia&&matchMedia('(pointer: coarse)').matches)))return;
const STYLE={ // metres. eye: x, half width, upper, lower, tilt; iris rx, ry; lash; wing; brow: height, thick, tilt, length; mouth: half width, corner; lips: upper, lower, fullness
 vanguard:{eye:[.0312,.0174,.0096,.0092,.05],iris:[.0106,.0132],lash:[.0036,.0044],brow:[.0202,.0013,.02,.0180],mouth:[.0078,.9],lips:[.0016,.0022,.1],mid:[.93,.62,.18],dark:[.36,.15,.06],glow:[1,.90,.52],lashC:[.20,.11,.09],browC:[.62,.44,.27],lip:[.90,.60,.58],lid:.04,nose:[.0044,.0050]},
 arcanist:{eye:[.0312,.0177,.0089,.0090,.11],iris:[.0105,.0129],lash:[.0038,.0054],brow:[.0196,.0012,.06,.0180],mouth:[.0074,.9],lips:[.0016,.0022,.1],mid:[.62,.38,.90],dark:[.22,.10,.46],glow:[.93,.76,1],lashC:[.17,.11,.25],browC:[.55,.48,.66],lip:[.88,.58,.62],lid:.06,nose:[.0044,.0050]},
 berserker:{eye:[.0312,.0176,.0084,.0087,.14],iris:[.0103,.0125],lash:[.0040,.0056],brow:[.0184,.0016,-.08,.0184],mouth:[.0082,1],lips:[.0016,.0022,.1],mid:[.95,.42,.12],dark:[.42,.10,.05],glow:[1,.76,.34],lashC:[.14,.05,.06],browC:[.36,.16,.13],lip:[.86,.52,.50],lid:.05,nose:[.0044,.0050]},
 ranger:{eye:[.0310,.0172,.0098,.0092,.05],iris:[.0106,.0132],lash:[.0036,.0046],brow:[.0200,.0013,.01,.0178],mouth:[.0077,1.05],lips:[.0016,.0022,.1],mid:[.30,.72,.44],dark:[.05,.28,.19],glow:[.76,.98,.58],lashC:[.15,.09,.07],browC:[.42,.29,.20],tone:[1.03,.955,1.04],lip:[.88,.60,.56],lid:.04,nose:[.0044,.0050]}
};
// Two more locks a side, where the skull now turns away and the cut ends of the old fringe would show. Same units as LOCKS.
const TEMPLE=[[-44,72,-49,-4,9,-4],[-49,68,-53,-20,8.5,-5],[44,72,49,-4,9,4],[49,68,53,-20,8.5,5]];
for(const c in STYLE)F4.LOCKS[c].f.push(...TEMPLE);
F4.STYLE6=STYLE;
F4.LOCKS.arcanist.line=.027;F4.LOCKS.ranger.line=.028;                                     // the skin now reaches up under the fringe, so its ragged end can go
const VERT=`
attribute vec3 fRest; attribute float fSide,fUnd; varying float fS; varying vec3 fP; varying float fJ;
uniform vec4 fA,fB,fC,fD; uniform vec3 fG; // fG: ez, mz, chin   fA: lidL lidR squint open   fB: smile frown wide round   fC: browUp browIn smirk puff   fD: gaze x y, blush, tear
float g2(vec2 d,vec2 s){d/=s;return exp(-dot(d,d));}
uniform vec4 sM; uniform vec3 sP;
float sst(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}
// The lips as a height over the skin, from the same lines the mouth is drawn with, so shape and paint move together.
float lipH(vec2 p){
  float y=p.y-fG.y,sm=fB.x*.62,fr=fB.y,op=fA.w,wi=fB.z,ro=fB.w,sk=fC.z;
  float w=sM.x*(.94+.09*sm+.24*wi-.24*ro+.08*op-.04*fr),xn=p.x/w,a2=min(xn*xn,1.),t=1.-a2;if(abs(xn)>1.)return 0.;
  float corner=(.0027*sm-.0025*fr+.0038*sk*sst(-.2,1.,xn))*sM.y,bow=.00055*exp(-xn*xn*30.)*(1.-sm);
  float mid=corner*(mix(a2,a2*sqrt(a2),clamp(sm,0.,1.))-.30)-bow,h=op*(.0118+.0035*ro-.0040*wi-.0040*sm);
  float top=mid+op*(.0010+.0042*ro)*pow(t,.6),bot=mid-h*pow(t,mix(.62,.54,sm));
  float u=sP.x*pow(t,.80)*(1.-.28*abs(sm))-.0019*exp(-xn*xn*34.),l=sP.y*pow(t,.72)*(1.-.20*sm);
  float vu=(y-top)/max(u,.0004),vl=(bot-y)/max(l,.0004),f=pow(t,.60)*sP.z;
  float a=sst(1.5,.25,vu)*mix(.10,1.,sst(-.05,.42,vu)),b=sst(1.6,.35,vl)*mix(.10,1.,sst(-.05,.50,vl));
  f*=1.-sst(.60,1.0,abs(xn));
  return .25*f*(max(a*sst(-.0014,.0002,y-top)*.0036,b*sst(-.0014,.0002,bot-y)*.0047)*(1.-.18*sm-.40*ro));
}
vec3 fMove(vec3 p){                 // p: x across, y depth (front is -), z up
  float mz=fG.y,ax=abs(p.x),s=sign(p.x)*smoothstep(0.,.009,ax);vec3 o=vec3(0.);
  float jaw=smoothstep(mz+.001,mz-.012,p.z)*(1.-smoothstep(.030,.060,ax)*.6)*(1.-smoothstep(.010,.034,p.y))*smoothstep(fG.z-.020,fG.z-.004,p.z);
  o+=vec3(0.,.0022,-.0088)*fA.w*jaw;                                                        // the chin drops and swings back
  o.x-=s*.0022*fA.w*g2(vec2(ax-.034,p.z-mz+.004),vec2(.014,.016));                           // cheeks draw in
  float cor=g2(vec2(ax-sM.x*1.08,p.z-mz),vec2(.0085,.009)),ch=g2(vec2(ax-.029,p.z-(mz+.019)),vec2(.014,.012));
  float sm=fB.x*.62+fC.z*step(0.,p.x);
  o+=vec3(s*.0026,.0007,.0030)*sm*cor+vec3(s*.0008,-.0030,.0036)*sm*ch;                      // smile: corners out and up, cheeks round
  o+=vec3(-s*.0006,.0004,-.0028)*fB.y*cor+vec3(0.,.0008,-.0012)*fB.y*ch;
  o+=vec3(-s*.0012,-.0020,0.)*fB.w*g2(vec2(ax,p.z-mz),vec2(.0165,.009));                      // O / U: lips come forward
  o+=vec3(s*.0020,.0006,0.)*fB.z*cor;
  float br=g2(vec2(ax-.022,p.z-(fG.x+.019)),vec2(.020,.010));
  o+=vec3(0.,-.0005,.0026)*fC.x*br;
  o+=vec3(-s*.0010,-.0012,-.0012)*max(-fC.y,0.)*g2(vec2(ax-.009,p.z-(fG.x+.013)),vec2(.008,.008)); // knit
  o.y-=.0026*fC.w*ch;
  if(p.y<.02)o.y-=lipH(p.xz);
  return p+o;
}
vec3 toB(vec3 v){return vec3(v.x,-v.z,v.y);} vec3 toG(vec3 v){return vec3(v.x,v.z,-v.y);}
`;
const FRAG=`
varying float fJ;
varying vec3 fP; varying float fS; uniform float sV; uniform vec4 fA,fB,fC,fD; uniform vec3 fG; uniform vec4 sE; uniform vec4 sF; uniform vec4 sB; uniform vec4 sM; uniform vec3 sP; uniform vec2 sN; uniform float sT,sL,fO;
uniform vec3 cSkin,cMid,cDark,cGlow,cLash,cBrow,cLip; uniform float fFill; uniform vec3 sH;
vec3 fGlint=vec3(0.); vec3 fSelf=vec3(0.); float fWet=0.,fLipW=0.;
float ss(float a,float b,float x){float u=clamp((x-a)/(b-a),0.,1.);return u*u*(3.-2.*u);}
float aa(float d){float w=fwidth(d)*.8+1e-6;return ss(w,-w,d);}          // 1 where d<0, crisp at any zoom
float fh1(vec2 p){p=fract(p*vec2(127.31,311.7));p+=dot(p,p+34.53);return fract(p.x*p.y);}
float fNo(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(fh1(i),fh1(i+vec2(1.,0.)),f.x),mix(fh1(i+vec2(0.,1.)),fh1(i+vec2(1.,1.)),f.x),f.y);}
vec2 fPar=vec2(0.);
// The lines of one eye: x upper lid edge, y lower lid edge, z crease, w how round this spot of the opening is.
// The upper lid is highest a little inside the pupil and runs down long and straight to the outer corner; the inner corner dips.
vec4 lids(vec2 q,float lid){
  float a=sE.y,hu=sE.z,hl=sE.w,xn=clamp(q.x/a,-1.,1.),t=max(0.,1.-xn*xn);
  float sad=max(fC.y,0.),mad=max(-fC.y,0.),joy=fB.x*fA.z,tilt=sT-.14*sad+.10*mad,lift=tilt*q.x;
  hu*=1.+.16*fC.x-.05*sad;
  float k=xn+.16*t,tu=max(0.,1.-k*k);
  float yu=hu*pow(tu,.52)+lift-.0010*ss(-.55,-1.,xn);
  yu-=mad*.0030*ss(.35,-.9,xn)*sqrt(t);yu-=sad*.0020*ss(-.2,.95,xn)*sqrt(t);                  // angry: inner lid presses down; sad: outer lid falls
  float kl=xn-.18*t,tl=max(0.,1.-kl*kl);
  float yl=-hl*pow(tl,.70)+lift*.9-.0010*ss(-.55,-1.,xn),low=yl+(yu-yl)*(.30*fA.z+.16*joy)+.0010*fA.z*t;     // squint
  float close=clamp(lid+sL,0.,1.);
  float shutY=mix(-hl*.55-.0016*t,.0040*t-.0020,joy)+lift*.7;                                // closed: a soft lower arc, or a happy upward one
  float up=mix(yu,shutY,close),dn=mix(low,shutY,close*close);
  return vec4(up,dn,yu+hu*.30*pow(t,.45)-close*.0016+.0003,t);
}
// Height of the skin around and inside the eye (metres, towards the viewer), from the same curves the lids are drawn with.
float lidH(vec2 p){
  float side=p.x<0.?-1.:1.,lid=p.x<0.?fA.y:fA.x;vec2 q=vec2(p.x*side-sE.x,p.y-fG.x);
  return 0.;
  vec4 L=lids(q,lid);float xr=q.x/sE.y,du=q.y-L.x,dl=L.y-q.y,E=ss(1.06,.62,abs(xr)),fold=max(L.z-L.x,.0008),h=0.;
  h+=.00095*ss(-.0002,.0008,du)*ss(fold+.0010,fold*.35,du)*E;                                 // the upper lid: a rounded roll over the eye
  h-=.00060*exp(-pow((q.y-L.z)/.0011,2.))*E*ss(-1.0,-.2,xr);                                  // folding into the crease
  h+=.00040*exp(-pow((q.y-L.z-.0042)/.0032,2.))*E;                                            // and the soft fold under the brow
  h+=.00050*ss(-.0002,.0006,dl)*ss(.0042,.0007,dl)*E;                                         // lower lid: a thin rim
  h-=.0019*ss(.0005,-.0005,max(q.y-L.x,L.y-q.y))*step(abs(xr),1.);                            // the ball sits back behind the lids
  return h;
}
vec3 eyeDraw(vec3 col,vec2 p,float side,float lid){
  vec2 q=vec2(p.x*side-sE.x,p.y-fG.x);                                                         // x outwards from the pupil, y up
  if(abs(q.x)>.034||abs(q.y)>.032)return col;
  float a=sE.y,hu=sE.z,xn=q.x/a,close=clamp(lid+sL,0.,1.),sad=max(fC.y,0.),mad=max(-fC.y,0.),joy=fB.x*fA.z,tilt=sT-.14*sad+.10*mad,lift=tilt*q.x;
  vec4 L=lids(q,lid);float up=L.x,dn=L.y,t=L.w,open=ss(.0003,.0014,up-dn),th=sF.z*(1.-.35*close);
  float in0=aa(max(q.y-up,dn-q.y))*aa(abs(xn)-.985)*open;
  // one fine line for the fold of the lid
  float fy=up+th*.9+.0021+.0008*xn,cr=ss(.00050,.00012,abs(q.y-fy))*ss(-.80,-.25,xn)*ss(1.02,.70,xn)*(1.-.5*close);
  col=mix(col,cSkin*vec3(.66,.40,.38),cr*.62);
  if(in0>0.){
    vec3 w=vec3(.86,.845,.88);w=mix(w,vec3(.93,.70,.68),ss(-.80,-1.,xn)*.6);
    vec2 c=vec2(-.0004+fD.x*.0042*side,.0001+fD.y*.0036+lift*.3);
    vec2 d=(q-c)/vec2(sF.x,sF.y);float e=length(d),g=clamp(.5-d.y*.5,0.,1.),an=atan(d.y,d.x);
    vec3 i=mix(cDark*.75,cMid,ss(.16,.66,g));                                                  // deep at the top, bright at the bottom
    i=mix(i,cGlow,ss(.58,1.02,g)*.88);
    i=mix(i,cGlow,ss(.10,.02,abs(e-.70))*ss(.45,.75,g)*.30);                                   // a pale ring in the lower half
    i*=1.+.10*sin(an*15.+.6)*ss(.45,.85,e)*ss(.35,.8,g);
    float pu=length((d-vec2(0.,.04))/vec2(.30,.38));i=mix(i,cDark*.30,ss(1.25,.70,pu)*.85);
    i=mix(i,cDark*.42,ss(.84,.97,e)*mix(1.,.55,g));
    w=mix(w,i,ss(1.035,.965,e));
    w*=mix(vec3(1.),vec3(.56,.52,.66),ss(up-.0044,up-.0030,q.y));                               // the lid's shadow, with an edge
    vec2 h=q-c;h.x*=side;
    float k1=ss(1.08,.90,length((h-vec2(-.0036,.0036))/vec2(.0021,.0024))),k2=ss(1.10,.85,length((h-vec2(.0040,-.0056))/vec2(.0013,.0013)));
    float iw=ss(1.0,.93,e);w=mix(w,vec3(1.),max(k1,k2*.8)*iw);
    fGlint+=in0*(1.-close)*(k1*.30+k2*.12)*iw*vec3(1.);
    col=mix(col,w,in0);fSelf+=in0*w*.10;fWet=max(fWet,in0);
  }
  // upper lash: one heavy tapering stroke with a wing and two points at the outer end
  float over=up+th*.28,pr=mix(.30,1.20,ss(-1.,.55,xn));
  float lash=aa(abs(q.y-over)-th*.52*pr*ss(-1.06,-.70,xn)*ss(1.14,.98,xn))*aa(abs(xn)-1.05);
  vec2 cor=vec2(a*.93,tilt*a*.93+mix(hu*.34,-hu*.12,close));vec2 wv=q-cor;float wl=sF.w*(1.-.3*close),wd=clamp(wv.x/wl,0.,1.);
  float wing=aa(abs(wv.y-(.10+.42*wd-.25*sad-.30*close)*wv.x)-th*.62*pow(1.-wd,.8)*(1.-.65*close))*step(-.0012,wv.x)*aa(wv.x-wl);
  vec2 w2=q-vec2(a*.66,up+th*.5+.0002);w2.x-=w2.y*.95;float l2=clamp(w2.y/.0031,0.,1.);
  wing=max(wing,aa(abs(w2.x)-.00085*(1.-l2))*step(0.,w2.y)*aa(w2.y-.0031)*(1.-close));
  col=mix(col,cLash*.40,max(lash,wing));
  float ll=ss(.00062,.00018,abs(q.y-dn+.0002))*ss(-.05,.55,xn)*ss(1.04,.94,xn);
  col=mix(col,mix(cLash,cSkin,.18),ll*.80*(1.-close));
  // brow: a thin clean stroke
  float bl=sB.w,bx=(q.x+.0010)/bl;
  float by=sB.x+.0050*fC.x-.0022*mad+.0002*joy+sB.z*q.x+.0030*(1.-(bx-.25)*(bx-.25));
  by+=-.0046*mad*ss(.75,-1.,bx)+.0050*sad*ss(.45,-1.,bx)-.0016*sad*ss(-.2,1.,bx)+.0014*mad*ss(0.,1.,bx);
  float bt=sB.y*mix(1.05,.30,ss(-.3,1.,bx))*ss(1.05,.75,-bx);
  col=mix(col,cBrow*cSkin*.72,aa(abs(q.y-by)-bt)*step(abs(bx),1.02)*.95);
  return col;
}
vec3 mouthDraw(vec3 col,vec2 p){
  float mz=fG.y,x=p.x,y=p.y-mz,sm=fB.x*.62,fr=fB.y,op=fA.w,wi=fB.z,ro=fB.w,sk=fC.z;
  float w=sM.x*(.94+.09*sm+.24*wi-.24*ro+.08*op-.04*fr);
  float xn=x/w,t=max(0.,1.-xn*xn),a2=xn*xn;
  float corner=(.0027*sm-.0025*fr+.0038*sk*ss(-.2,1.,xn))*sM.y;
  float bow=.00055*exp(-xn*xn*30.)*(1.-sm)*(1.-min(1.,op*4.));
  float mid=corner*(mix(a2,a2*sqrt(a2),clamp(sm,0.,1.))-.30)-bow;
  float h=op*(.0118+.0035*ro-.0040*wi-.0040*sm);
  float top=mid+op*(.0010+.0042*ro)*pow(t,.5), bot=mid-h*pow(t,mix(.47,.42,sm));
  float inside=aa(max(y-top,bot-y))*aa(abs(xn)-.99)*ss(.0006,.0018,h);
  float u=sP.x*pow(t,.80)*(1.-.28*abs(sm))-.0019*exp(-xn*xn*34.),l=sP.y*pow(t,.72)*(1.-.20*sm);
  float upL=ss(.0006,-.0012,y-top-u)*ss(.0,-.0004,top-y)*step(abs(xn),1.),loL=ss(.0008,-.0018,bot-l-y)*ss(.0,-.0005,y-bot)*step(abs(xn),1.);
  float grain=.94+.12*fNo(vec2(x*1500.,y*160.));                                              // fine upright lines
  col=mix(col,cLip*cSkin*mix(.92,.74,ss(-.001,.004,y-top))*grain,upL*ss(1.,.72,abs(xn))*.10);
  col=mix(col,cLip*cSkin*mix(.86,1.12,ss(.0,.0040,bot-y)*ss(.0095,.0050,bot-y))*grain,loL*ss(1.,.60,abs(xn))*.30);
  
  col*=1.-vec3(.05,.12,.11)*exp(-pow(x/(w*.40),2.)-pow((y-bot+.0056)/.0011,2.));               // under the lower lip
  if(inside>0.){
    float v=clamp((top-y)/max(h,.0005),0.,1.);
    vec3 c=mix(vec3(.26,.050,.055),vec3(.060,.010,.014),ss(.05,.6,v));
    float tw=ss(.0002,-.0004,(top-y)-min(.0019,h*.22)-.0002*t)*ss(.94,.80,abs(xn))*(1.-ro);
    c=mix(c,vec3(.93,.90,.90)*(1.-.35*ss(.3,.95,abs(xn)))*(1.-.30*ss(.0012,.0,top-y)),tw*ss(.0025,.005,h));
    float tg=length(vec2(x/(w*.62),(y+h+.30*(.0027*sm-.0025*fr)*sM.y-h*.04)/(h*.34+.0002)));
    c=mix(c,vec3(.58,.21,.21),ss(1.1,.70,tg)*.85);
    col=mix(col,c,inside);fLipW*=1.-inside;
  }
  // the lip line: darkest at the corners, soft in the middle
  float ln=(.00030+.00022*ss(.35,.95,abs(xn))*(1.+.3*sm+.5*fr))*(1.-ss(.70,.97,abs(xn)));
  float line=ss(ln+.00035,ln*.4,abs(y-mid))*aa(abs(xn)-1.)*(1.-ss(.0012,.003,h));
  col=mix(col,cLip*cSkin*vec3(.46,.24,.23),line*mix(.72,1.,ss(.2,.9,abs(xn))));
  float dim=exp(-pow((abs(x)-w-.0008)/.0012,2.)-pow((y-corner*.65)/.0020,2.));
  col*=1.-vec3(.04,.07,.07)*dim*(.55+.45*min(1.,sm+.7*fr+wi*.4));
  if(h>.001){float edge=ss(.0008,.0,abs(max(y-top,bot-y)))*aa(abs(xn)-1.)*ss(.001,.003,h);col=mix(col,cLip*cSkin*vec3(.42,.24,.24),edge*.65);}
  return col;
}
`;
// films: the room may go dark, a face stays readable; a film with many lights may hold it short of white (capU: where that starts, how far it still rises); skin that is already lit is left alone (measured by the light on it, so dark eyes and brows stay dark)
const LIFT=`
#ifdef CR_FILM
 {vec3 lw=vec3(.3,.59,.11);float L=.52*dot(gl_FragColor.rgb,lw)/max(dot(diffuseColor.rgb,lw),.03);gl_FragColor.rgb*=1.+.60*(1.-smoothstep(.10,.44,L));
  if(L>capU.x)gl_FragColor.rgb*=(capU.x+capU.y*(1.-exp((capU.x-L)/capU.y)))/L;}
#endif`;
const PEOPLE=window.CR_PAINT&&CR_PAINT.on?'\n#ifndef CR_FILM\n'+CR_PAINT.people('.90','.27')+'\n#endif\n':'';                          // the painted world (mmo_paint.js)
// Sunlight in two tones with a soft, warm edge. The shadow map still counts where the surface truly faces the light.
const CEL=`#include <lights_fragment_end>
      reflectedLight.directSpecular*=0.;reflectedLight.indirectSpecular*=.15;
      #if NUM_DIR_LIGHTS > 0
      {vec3 cd=vec3(0.),was=vec3(0.),D;float nl,k;
       #pragma unroll_loop_start
       for(int i=0;i<NUM_DIR_LIGHTS;i++){D=directionalLights[i].direction;nl=dot(normal,D);k=ss(.02,.10,nl);
        cd+=directionalLights[i].color*mix(vec3(.10,.05,.06),vec3(.74),k);was+=directionalLights[i].color*max(nl,0.);}
       #pragma unroll_loop_end
       float ew=dot(was,vec3(.33)),lit=mix(1.,clamp(dot(reflectedLight.directDiffuse,vec3(.33))/max(1e-4,dot(was*diffuseColor.rgb,vec3(.33))),0.,1.),ss(.10,.35,ew));
       reflectedLight.directDiffuse=cd*lit*diffuseColor.rgb;}${PEOPLE}
      #endif`;
// A drawn face is one clean shape: every light meets the whole face at once (vFw, the way it looks) with only a soft turn at
// the sides, and the shadow map is asked once for the whole head, so hair and nose never leave patches on it. (Rounded: the
// soft filter reads the slope between pixels, and rounding noise on one shared point would look like a slope.)
// In the shade she keeps her colour, like the rest of her skin. (No comments inside the loops: they stop three.js unrolling them.)
const WHOLE=`#include <lights_fragment_end>
      reflectedLight.directSpecular*=0.;reflectedLight.indirectSpecular*=.15;
      #if NUM_DIR_LIGHTS > 0
      {vec3 cd=vec3(0.),D;float k,sh;
       #pragma unroll_loop_start
       for(int i=0;i<NUM_DIR_LIGHTS;i++){D=directionalLights[i].direction;sh=1.;
        #if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
         if(receiveShadow)sh=getShadow(directionalShadowMap[i],directionalLightShadows[i].shadowMapSize,directionalLightShadows[i].shadowBias,directionalLightShadows[i].shadowRadius,floor(vDirectionalShadowCoord[i]*32768.+.5)/32768.);
        #endif
        k=ss(-.50,.40,dot(normalize(vFw),D))*mix(.80,1.,ss(-.60,.70,dot(normal,D)));
        cd+=directionalLights[i].color*mix(vec3(.30,.255,.26),vec3(.74),k)*mix(.55,1.,sh);}
       #pragma unroll_loop_end
       reflectedLight.directDiffuse=cd*diffuseColor.rgb;}${PEOPLE}
      #endif`,
 // the shadow map is read a hand's width out from the middle of the head, toward each light: clear of her own hair
 ONCE=c=>`#ifdef USE_SHADOWMAP
      #if NUM_DIR_LIGHT_SHADOWS > 0
      {vec4 wp=worldPosition+modelMatrix*vec4(${c}-transformed,0.);vec3 dl;
       #pragma unroll_loop_start
       for(int i=0;i<NUM_DIR_LIGHT_SHADOWS;i++){dl=normalize(vec3(directionalShadowMatrix[i][0][2],directionalShadowMatrix[i][1][2],directionalShadowMatrix[i][2][2]));vDirectionalShadowCoord[i]=directionalShadowMatrix[i]*(wp-vec4(dl*.36,0.));}
       #pragma unroll_loop_end
      }
      #endif
      #endif`;
F4.WHOLE6={light:WHOLE,shadow:ONCE};F4.LIFT6=LIFT;F4.CAP6={value:[9,1]};
const cl=v=>v<0?0:v>1?1:v;
F4.CEL6=CEL;
// the sculpted surface, unpacked once per face however many people wear it
const shape6=F4.shape6=function(D,J){
  const N0=D.n,raw=Uint8Array.from(atob(D.d),c=>c.charCodeAt(0)),q=new Uint16Array(raw.buffer),nv=J.nv,nu=J.nu,half=(nu+1)/2,n=nu*nv,mid=half-1;
  const pos=new Float32Array(n*3),rest=new Float32Array(n*3),fl=new Float32Array(n),und=new Float32Array(n),ix=[];
  for(let k=0,i=0;k<3;k++)for(let a=0;a<nv;a++){let v=0;for(let c=0;c<half;c++,i++){v=(v+q[i])&65535;const p=D.lo[k]+v/65535*(D.hi[k]-D.lo[k]),r=(a*nu+mid+c)*3+k,l=(a*nu+mid-c)*3+k;rest[r]=p;rest[l]=k?p:-p;}}
  for(let i=0;i<n;i++)pos.set([rest[i*3]+D.cx,rest[i*3+2],-rest[i*3+1]],i*3);
  // the drawing plane: straight from the front, then wrapping round the sides so nothing smears
  for(let a=0;a<nv;a++)for(const d of [-1,1]){let s=0;for(let c=1;c<half;c++){const i=(a*nu+mid+c*d)*3,k=i-d*3,dx=Math.abs(rest[i])-Math.abs(rest[k]),L=Math.hypot(dx,rest[i+1]-rest[k+1],rest[i+2]-rest[k+2]);s+=Math.max(L*.62,dx)-dx;fl[a*nu+mid+c*d]=s*d;}}
  for(let a=0;a<nv-1;a++)for(let c=0;c<nu-1;c++){const i=a*nu+c;ix.push(i,i+nu,i+1,i+1,i+nu,i+nu+1);}
  const G=new THREE.BufferGeometry(),A=(k,v,s)=>G.setAttribute(k,new THREE.BufferAttribute(v,s));A('position',pos,3);A('fRest',rest,3);A('fSide',fl,1);G.setIndex(ix);G.computeVertexNormals();
  const N=G.attributes.normal.array;let chin=0;while(chin<nv-1&&rest[(chin*nu+mid)*3+2]>N0.bot+.0012)chin++;
  for(let i=0;i<n;i++){const a=Math.floor(i/nu),z=rest[i*3+2];und[i]=a>chin?1:cl((-N[i*3+1]-.62)/.20)*cl((N0.bot+.020-z)/.010);}          // shade under the jaw, easing down the neck
  for(let it=0;it<16;it++){const u=und.slice();for(let a=1;a<nv-1;a++)for(let c=1;c<nu-1;c++){const i=a*nu+c;und[i]=(u[i]*2+u[i-1]+u[i+1]+u[i-nu]+u[i+nu])/6;}}            // one smooth line under the jaw
  A('fUnd',und,1);
  return {G,rest,chin};
};
F4.build6=function(cls,J,U){
  const D=J.faces[cls],N0=D.n,S=STYLE[cls],{G:G0,rest,chin}=D.kit||(D.kit=shape6(D,J)),nv=J.nv,nu=J.nu,half=(nu+1)/2,mid=half-1;
  const G=new THREE.BufferGeometry();for(const k in G0.attributes)G.setAttribute(k,k==='position'?G0.attributes[k].clone():G0.attributes[k]);G.setIndex(G0.index);
  const lin=c=>new THREE.Color(...c).convertSRGBToLinear(),V4=(...a)=>new THREE.Vector4(...a),val=o=>{const r={};for(const k in o)r[k]={value:o[k]};return r;};
  Object.assign(U,val({fG:new THREE.Vector3(D.ez,N0.mz,N0.bot),fO:D.bot,sE:V4(...S.eye),sT:S.eye[4],sF:V4(...S.iris,...S.lash),sB:V4(...S.brow),sM:V4(S.mouth[0],S.mouth[1],N0.nz,0),sP:new THREE.Vector3(...S.lips),sN:new THREE.Vector2(...S.nose),sL:S.lid,
    sV:{vanguard:.55,arcanist:.7,berserker:.9,ranger:.9}[cls]||.6,sH:new THREE.Vector3(.0405,.006,0),cMid:lin(S.mid),cDark:lin(S.dark),cGlow:lin(S.glow),cLash:lin(S.lashC),cBrow:lin(S.browC),cLip:lin(S.lip)}));
  const m=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.62,metalness:0,transparent:true});m.extensions={derivatives:true};
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);s.uniforms.capU=F4.CAP6;
    s.vertexShader='varying vec3 vFw;\n'+VERT+s.vertexShader.replace('#include <shadowmap_vertex>',ONCE(`vec3(${D.cx.toFixed(5)},${(D.ez-.02).toFixed(5)},-.03)`)).replace('#include <beginnormal_vertex>',`
      vec3 fq=fRest,fd=fMove(fq),n0=toB(normal),tx=normalize(cross(n0,vec3(0.,0.,1.))+vec3(1e-6,0.,0.)),tz=cross(tx,n0);
      vec3 e1=fMove(fq+tx*.0005)-fd,e2=fMove(fq+tz*.0005)-fd;vec3 nn=normalize(cross(e1,e2));if(dot(nn,n0)<0.)nn=-nn;
      vec3 pn=normalize(vec3(fq.x,fq.y-.058,(fq.z-fG.x+.014)*.50));vec3 objectNormal=toG(normalize(mix(nn,pn,.90*(1.-min(1.,fUnd*1.3))*(1.-sst(.040,.075,fq.y)))));`).replace('#include <begin_vertex>','vec3 transformed=position+toG(fd-fq);fP=fRest;fS=fSide;fJ=fUnd;vFw=normalize(normalMatrix*vec3(0.,0.,1.));');
    s.fragmentShader='varying vec3 vFw;uniform vec2 capU;\n'+FRAG+s.fragmentShader.replace('#include <color_fragment>',`
      vec2 fp=vec2(fP.x+fS,fP.z);vec3 sk=cSkin;
      {vec3 V=normalize(vViewPosition),Ng=normalize(vNormal),a1=dFdx(-vViewPosition),b1=dFdy(-vViewPosition),gA1=cross(b1,Ng),gA2=cross(Ng,a1);float dt=dot(a1,gA1);
       if(abs(dt)>1e-16){vec2 o=(dot(V,gA1)*dFdx(fp)+dot(V,gA2)*dFdy(fp))/dt/max(dot(V,Ng),.35)*.0021;float l=length(o);fPar=-o*min(1.,.0030/max(l,1e-6));}}
      float ax=abs(fp.x);vec2 nq=vec2(fp.x,fp.y-sM.z);
      // blood under the skin: cheeks, nose, chin and lids warmer, forehead and jaw paler, all of it uneven
      float cheek=exp(-pow((ax-.034)/.0120,2.)-pow((fp.y-fG.x+.0215)/.0070,2.));
      sk*=1.-vec3(.0,.13,.10)*cheek*(.55+2.2*fD.z);
      sk*=1.-vec3(.0,.07,.06)*exp(-pow(fp.x/.0050,2.)-pow((nq.y-.0004)/.0036,2.));
      sk*=1.-vec3(.20,.40,.38)*exp(-pow(fp.x/.0021,2.)-pow((nq.y+.0056)/.00080,2.));              // the nose is one small mark
      sk=eyeDraw(sk,fp,1.,fA.x);sk=eyeDraw(sk,fp,-1.,fA.y);sk=mouthDraw(sk,fp);
      diffuseColor.rgb=sk;
      // The hairline: overlapping points of the fringe, instead of the edge of the surface.
      float hx=fp.x+.004*sin(fp.x*61.),c1=abs(fract(hx/.021+.37)-.5)*2.,c2=abs(fract(hx/.0135+.11)-.5)*2.;
      float hl=fG.x+sH.x-sH.y*max(pow(c1,1.5),.72*pow(c2,1.7))-.10*max(ax-.036,0.);
      float hair=mix(aa(fp.y-hl),ss(.0,.0110,hl-fp.y),sH.z);
      diffuseColor.rgb*=1.-.34*ss(.0050,.0,hl-fp.y)*(1.-sH.z);                                          // contact shade under the fringe
      diffuseColor.a*=hair*mix(1.,ss(fO-.0115,fO-.0025,fP.z),ss(.016,.026,fP.y));              // the new neck melts into the old one
      if(diffuseColor.a<.01)discard;`)
     .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=1.;')
     .replace('#include <lights_fragment_end>',WHOLE)
     .replace('#include <tonemapping_fragment>',`
      float under=ss(fG.x+.0185,fG.x+.0265,fP.z)*(1.-fWet)*(1.-sH.z),jawU=ss(.18,.90,fJ);
      gl_FragColor.rgb*=1.-vec3(.14,.26,.22)*under;                                            // the fringe drops a clean shadow
      gl_FragColor.rgb*=1.-vec3(.22,.38,.34)*jawU;
      {vec3 Vv=normalize(vViewPosition),Lk=vec3(-.52,.40,.755);float k=mix(ss(-.65,.65,dot(normal,Lk)-.16),1.,fWet);
       vec3 d3=mix(vec3(.80,.66,.65),vec3(1.),k);
       gl_FragColor.rgb+=fFill*(1.-.55*jawU)*(1.-.30*under)*diffuseColor.rgb*d3*vec3(.300,.262,.250);}
${LIFT}
      gl_FragColor.rgb+=fSelf*.5+fGlint*(.50+.35*fFill);
      #include <tonemapping_fragment>`);};
  m.customProgramCacheKey=()=>'heroface6c';
  const o=new THREE.Mesh(G,m);o.name='HeroFace';o.frustumCulled=false;o.castShadow=false;o.receiveShadow=true;o.D=D;o.cls=cls;o.J=J;o.rest=rest;
  const z0=D.bot,zs=(D.ez+.04-D.bot)/23;o.edge=z=>{const t=Math.max(0,Math.min(22.999,(z-z0)/zs)),i=t|0;return D.ew[i]+(D.ew[i+1]-D.ew[i])*(t-i);};
  // depth of the skin at a point seen from the front, for the locks laid over it
  o.faceY=(x,z)=>{let a=0;while(a<chin-1&&rest[((a+1)*nu+mid)*3+2]>z)a++;x=Math.abs(x);
    const at=r=>{let c=mid;while(c<nu-2&&rest[(r*nu+c+1)*3]<x&&rest[(r*nu+c+1)*3+1]<.045)c++;const i=(r*nu+c)*3,w=rest[i+3]-rest[i];return rest[i+1]+(rest[i+4]-rest[i+1])*(w>1e-5?cl((x-rest[i])/w):1);};
    const za=rest[(a*nu+mid)*3+2],zb=rest[((a+1)*nu+mid)*3+2],f=cl((za-z)/((za-zb)||1e-6));return at(a)*(1-f)+at(a+1)*f;};
  return o;
};
})();
