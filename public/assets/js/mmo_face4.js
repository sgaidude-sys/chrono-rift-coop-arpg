// Heroine face, version 4: a smooth face surface sculpted in Blender for each head, sitting under her real fringe.
// The skin moves (jaw, cheeks, mouth corners, brows) and the features are drawn on it at any resolution.
(function(){
'use strict';
const STYLE={ // metres. eye: x, half width, upper, lower, tilt; iris rx, ry; lash; wing; brow: gap, thick, tilt, length
 vanguard:{eye:[.0362,.0192,.0108,.0062,.10],iris:[.0106,.0121],lash:[.0021,.0050],brow:[.0185,.0015,.02,.0200],mouth:[0.0165,.95],mid:[.98,.66,.22],dark:[.40,.17,.05],glow:[1,.86,.45],lashC:[.20,.10,.07],browC:[.60,.47,.33],hair:[.034,.006,0],lip:[.86,.56,.565],lid:0},
 arcanist:{eye:[.0364,.0200,.0103,.0060,.16],iris:[.0106,.0120],lash:[.0022,.0074],brow:[.0180,.0012,.05,.0205],mouth:[0.0150,.9],mid:[.66,.36,.95],dark:[.22,.07,.42],glow:[.93,.72,1],lashC:[.17,.11,.24],browC:[.56,.50,.68],hair:[.034,.006,0],lip:[.84,.53,.59],lid:.10},
 berserker:{eye:[.0360,.0196,.0100,.0056,.20],iris:[.0102,.0114],lash:[.0025,.0072],brow:[.0165,.0021,-.13,.0205],mouth:[0.0166,1],mid:[1,.55,.13],dark:[.45,.11,.03],glow:[1,.80,.32],lashC:[.13,.05,.05],browC:[.30,.15,.12],hair:[.0245,.0075,1],lip:[.80,.47,.46],lid:.04},
 ranger:{eye:[.0350,.0188,.0112,.0064,.07],iris:[.0104,.0122],lash:[.0021,.0056],brow:[.0172,.0014,.05,.0180],mouth:[0.0159,1.05],mid:[.32,.80,.50],dark:[.04,.27,.17],glow:[.80,1,.62],lashC:[.14,.09,.06],browC:[.33,.23,.16],hair:[.0250,.0070,1],tone:[1.03,.955,.95],lip:[.84,.55,.535],lid:0}
};
const VERT=`
attribute vec3 fRest; attribute float fSide,fUnd; varying float fS; varying vec3 fP; varying float fJ;
uniform vec4 fA,fB,fC,fD; uniform vec3 fG; // fG: ez, mz, chin   fA: lidL lidR squint open   fB: smile frown wide round   fC: browUp browIn smirk puff   fD: gaze x y, blush, tear
float g2(vec2 d,vec2 s){d/=s;return exp(-dot(d,d));}
uniform vec4 sM; uniform float sL2;
// The lips as a height over the skin, from the same lines the mouth is drawn with, so shape and paint move together.
float sst(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}
float lipH(vec2 p){
  float y=p.y-fG.y,sm=fB.x*.62,fr=fB.y,op=fA.w,wi=fB.z,ro=fB.w,sk=fC.z;
  float w=sM.x*(.94+.09*sm+.24*wi-.24*ro+.08*op-.04*fr),xn=p.x/w,a2=min(xn*xn,1.),t=1.-a2;if(abs(xn)>1.)return 0.;
  float corner=(.0027*sm-.0025*fr+.0038*sk*sst(-.2,1.,xn))*sM.y,bow=.00055*exp(-xn*xn*30.)*(1.-sm);
  float mid=corner*(mix(a2,a2*sqrt(a2),clamp(sm,0.,1.))-.30)-bow,h=op*(.0118+.0035*ro-.0040*wi-.0040*sm);
  float top=mid+op*(.0010+.0042*ro)*pow(t,.6),bot=mid-h*pow(t,mix(.62,.54,sm));
  float u=(0.006125*pow(t,.70)*(1.-.28*abs(sm))-0.002250*exp(-xn*xn*34.)),l=(0.008500*pow(t,.66)*(1.-.20*sm)),vu=(y-top)/max(u,.0004),vl=(bot-y)/max(l,.0004),f=pow(t,.55)*sL2;
  float a=sst(1.45,.25,vu)*mix(.10,1.,sst(-.05,.42,vu)),b=sst(1.45,.30,vl)*mix(.10,1.,sst(-.05,.45,vl));
  f*=1.-sst(.62,1.0,abs(xn));
  return f*(max(a*sst(-.0014,.0002,y-top)*0.004650,b*sst(-.0014,.0002,bot-y)*0.006355)*(1.-.18*sm-.40*ro));
}
vec3 fMove(vec3 p){                 // p: x across, y depth (front is -), z up
  float mz=fG.y,ax=abs(p.x),s=sign(p.x)*smoothstep(0.,.009,ax);vec3 o=vec3(0.);
  float jaw=smoothstep(mz+.001,mz-.012,p.z)*(1.-smoothstep(.030,.060,ax)*.6)*(1.-smoothstep(.014,.034,p.y));
  o+=vec3(0.,.0022,-.0088)*fA.w*jaw;                                                        // the chin drops and swings back
  o.x-=s*.0022*fA.w*g2(vec2(ax-.036,p.z-mz+.004),vec2(.014,.016));                           // cheeks draw in
  float cor=g2(vec2(ax-0.018290,p.z-mz),vec2(.0085,.009)),ch=g2(vec2(ax-.031,p.z-(mz+.019)),vec2(.014,.012));
  float sm=fB.x*.62+fC.z*step(0.,p.x);
  o+=vec3(s*.0026,.0007,.0030)*sm*cor+vec3(s*.0008,-.0030,.0036)*sm*ch;                      // smile: corners out and up, cheeks round
  o+=vec3(-s*.0006,.0004,-.0028)*fB.y*cor+vec3(0.,.0008,-.0012)*fB.y*ch;
  o+=vec3(-s*.0012,-.0020,0.)*fB.w*g2(vec2(ax,p.z-mz),vec2(0.016520,.009));                      // O / U: lips come forward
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
varying vec3 fP; varying float fS; uniform float sV; uniform vec4 fA,fB,fC,fD; uniform vec3 fG; uniform vec4 sE; uniform vec4 sF; uniform vec4 sB; uniform vec4 sM; uniform float sT,sL;
uniform vec3 cSkin,cMid,cDark,cGlow,cLash,cBrow,cLip; uniform float fFill; uniform vec3 sH;
vec3 fGlint=vec3(0.); vec3 fSelf=vec3(0.); float fWet=0.;
float ss(float a,float b,float x){float u=clamp((x-a)/(b-a),0.,1.);return u*u*(3.-2.*u);}
float aa(float d){float w=fwidth(d)*.8+1e-6;return ss(w,-w,d);}          // 1 where d<0, crisp at any zoom
vec2 fPar=vec2(0.);
// Height of the skin around and inside the eye (metres, towards the viewer), from the same curves the lids are drawn with.
float lidH(vec2 p){
  float side=p.x<0.?-1.:1.,lid=p.x<0.?fA.y:fA.x;vec2 q=vec2(p.x*side-sE.x,p.y-fG.x);
  if(abs(q.x)>.034||q.y>.030||q.y<-.026)return 0.;
  float a=sE.y,hu=sE.z,hl=sE.w,xr=q.x/a,xn=clamp(xr,-1.,1.),t=max(0.,1.-xn*xn);
  float sad=max(fC.y,0.),mad=max(-fC.y,0.),joy=fB.x*fA.z,tilt=sT-.17*sad+.10*mad,lift=tilt*q.x;
  hu*=1.+.16*fC.x-.05*sad;
  float yu=hu*pow(t,.56)*(1.+.10*xn)+lift;yu-=mad*.0034*ss(.35,-.9,xn)*sqrt(t);yu-=sad*.0024*ss(-.2,.95,xn)*sqrt(t);
  float yl=-hl*pow(t,.80)+lift*.9,low=yl+(yu-yl)*(.30*fA.z+.16*joy)+.0012*fA.z*t,close=clamp(lid+sL,0.,1.);
  float shutY=mix(-.0030-.0022*t,.0040*t-.0020,joy)+lift*.7,up=mix(yu,shutY,close),dn=mix(low,shutY,close*close);
  float du=q.y-up,dl=dn-q.y,E=ss(1.04,.62,abs(xr)),yc=yu+hu*.40*pow(t,.4)-close*.0018+.0004;
  float dome=max(0.,1.-dot(q/vec2(a*1.12,.0175),q/vec2(a*1.12,.0175)));
  float h=0.;
  h+=.00105*ss(-.0002,.0009,du)*ss(yc-up+.0010,(yc-up)*.35,du)*E;                             // the upper lid: a rounded roll over the eye
  h-=.00050*exp(-pow((q.y-yc)/.0014,2.))*E*ss(-1.0,-.1,xr);                                                  // folding into the crease
  h+=.00035*exp(-pow((q.y-yc-.0050)/.0036,2.))*E;                                            // and the soft fold under the brow
  h+=.00050*ss(-.0002,.0007,dl)*ss(.0052,.0008,dl)*E;                                        // lower lid: a thin rim
                                    // the hollow below it
  h+=dome*dome*(3.-2.*dome)*.0019*ss(1.15,.7,abs(xr))-.0021*ss(.0005,-.0005,max(q.y-up,dn-q.y))*step(abs(xr),1.);                   // the ball, set back behind the lids
  return h*1.000;
}
float noseH(vec2 p){                                                                          // nostrils and the crease round each wing
  float ax=abs(p.x);vec2 n=vec2(ax,p.y-sM.z);if(ax>.020||abs(n.y)>.016)return 0.;
  vec2 o=n-vec2(.0046,-.0046);o.y-=.20*o.x;float h=-.0011*exp(-pow(o.x/.0021,2.)-pow(o.y/.0011,2.));
  vec2 w=n-vec2(.0078,.0008);float r=length(w*vec2(1.,.92));
  h-=.00050*exp(-pow((r-.0051)/.0011,2.))*ss(.0002,.0030,w.x)*ss(-.0045,-.0008,w.y);
  h+=.00030*exp(-dot(w/.0036,w/.0036));
  return h;
}
vec3 eyeDraw(vec3 col,vec2 p,float side,float lid){
  // q: x outwards from the pupil, y up
  vec2 q=vec2(p.x*side-sE.x,p.y-fG.x);
  if(abs(q.x)>.034||abs(q.y)>.034)return col;
  float a=sE.y,hu=sE.z,hl=sE.w,xn=q.x/a,t=max(0.,1.-xn*xn);
  float sad=max(fC.y,0.),mad=max(-fC.y,0.),joy=fB.x*fA.z;
  float tilt=sT-.17*sad+.10*mad;
  float lift=tilt*q.x;
  hu*=1.+.16*fC.x-.05*sad; 
  float yu=hu*pow(t,.56)*(1.+.10*xn)+lift;
  yu-=mad*.0034*ss(.35,-.9,xn)*sqrt(t); yu-=sad*.0024*ss(-.2,.95,xn)*sqrt(t);                // angry: inner lid presses down; sad: outer lid falls
  float yl=-hl*pow(t,.80)+lift*.9;
  float low=yl+(yu-yl)*(.30*fA.z+.16*joy);                                                // squint
  low+=.0012*fA.z*t;
  float close=clamp(lid+sL,0.,1.);
  float shutY=mix(-.0030-.0022*t,.0040*t-.0020,joy)+lift*.7;                               // closed: a soft lower arc, or a happy upward one
  float up=mix(yu,shutY,close),dn=mix(low,shutY,close*close);
  float open=ss(.0004,.0016,up-dn);
  float in0=aa(max(q.y-up,dn-q.y))*aa(abs(xn)-.985)*open;
  float skinShade=ss(.0085,0.,q.y-up)*ss(-.0005,.002,q.y-up)*t;
  float ycr=yu+hu*.40*pow(t,.4)-close*.0018+.0004,E=ss(1.30,.75,abs(xn));
  col*=1.-vec3(.10,.19,.18)*ss(-.0004,.0012,q.y-up)*ss(ycr+.0014,ycr-.0014,q.y)*E;
  col*=1.-vec3(.17,.27,.26)*exp(-pow((q.y-ycr)/.0010,2.))*ss(1.12,.75,abs(xn))*ss(-1.0,.0,xn);
  col*=1.-vec3(.11,.17,.165)*exp(-pow((q.x+a*.92)/.0062,2.)-pow((q.y-.0062)/.0085,2.));       // the socket falls away beside the bridge
  col*=1.-vec3(.07,.12,.115)*exp(-pow((q.x-a*.25)/.0150,2.)-pow((q.y-ycr-.0022)/.0034,2.));    // and under the brow
  col*=1.-vec3(.02,.05,.045)*exp(-pow((q.x+a*.15)/.0125,2.)-pow((q.y-dn+.0068)/.0028,2.));       // and under the eye                                         // eyeshadow
  col=mix(col,cSkin*vec3(1.02,.80,.76),.55*ss(-.0002,.0002,dn-q.y)*ss(.0012,.0005,dn-q.y)*sqrt(t)*(1.-close));   // the wet rim of the lower lid
  col*=1.-vec3(.11,.19,.18)*exp(-pow((dn-q.y-.0019)/.0011,2.))*sqrt(t)*ss(-1.,.2,xn);                    // lower lid
  if(in0>0.){
    vec3 w=vec3(.80,.765,.775);
    w=mix(w,vec3(.74,.47,.44),ss(.70,1.,abs(xn))*.65);w*=1.-vec3(.30,.32,.30)*ss(.35,1.,abs(xn));w*=1.-vec3(.16,.19,.17)*ss(.0026,.0,q.y-dn);
    vec2 c=vec2(-.0006+fD.x*.0062*side,.0019+fD.y*.0050+lift*.3);
    vec2 d=(q-fPar*vec2(side,1.)-c)/vec2(sF.x,sF.y)/(1.-.07*fC.x-.03*fA.w);
    // a cornea bulge: the iris sits a little behind the surface
    float e=length(d),g=clamp(.5-d.y*.5,0.,1.);
    float iw=ss(1.045,.955,e);
    vec3 i=mix(cDark*1.15,cMid,ss(.30,.86,g));
    i=mix(i,cGlow,ss(.72,1.08,g)*.70);
    float an=atan(d.y,d.x),fi=sin(an*23.+sin(an*7.)*1.6)*.5+.5;
    float ring=ss(.34,.52,e)*ss(.97,.74,e);
    i*=1.-.22*fi*ring; i+=cGlow*.16*(1.-fi)*ring*g;
    i=mix(i,cDark*.42,ss(.80,.97,e));                                                       // limbus
    i=mix(i,cDark*.75,ss(.60,.44,e));
    vec2 pd=d/vec2(.36,.44);
    i=mix(i,vec3(.012,.008,.014),aa((length(pd)-1.)*sF.x*.4));
    w=mix(w,i,iw);
    float lidSh=ss(up-.0066,up-.0004,q.y);
    w*=1.-vec3(.66,.64,.58)*lidSh;                                                          // the lid's shadow on the eyeball
    // key light: one large, one small, on the same side of both eyes, and a soft bounce below
    vec2 h=q-fPar*.4*vec2(side,1.)-c;h.x*=side;
    float k1=aa(length((h-vec2(-.0034,.0036))/vec2(.0022,.0026))*.0024-.0024);
    float k2=aa(length((h-vec2(.0040,-.0045))/vec2(.0010,.0011))*.0011-.0011);
    float bounce=ss(.55,.95,g)*ss(.98,.80,e)*ss(.5,.0,abs(d.x))*.5;
    fGlint+=in0*(1.-close)*(k1*vec3(.95)+k2*vec3(.55)+bounce*cGlow*.30*iw);
    float wetLine=ss(.0011,.0003,abs(q.y-dn-.0007))*t*(.35+fD.w*.9);
    fGlint+=in0*wetLine*vec3(.55);
    col=mix(col,w,in0); fSelf+=in0*iw*i*.20; fWet=max(fWet,in0);
  }
  // upper lash: thick and tapered, sweeping into a wing at the outer corner
  float th=sF.z*mix(.42,1.18,ss(-1.,.75,xn))*(1.-.25*close);
  float over=up+th*.35;
  float lash=aa(abs(q.y-over)-th*.56*ss(-1.03,-.45,xn)*ss(1.10,.90,xn))*aa(abs(xn)-1.02);
  vec2 cor=vec2(a*.86,tilt*a*.86+mix(hu*.50,-.0024,close));
  vec2 wv=q-cor;float wl=sF.w*(1.-.3*close),wd=clamp(wv.x/wl,0.,1.);
  float wing=aa(abs(wv.y-(-.10+.55*wd-.25*sad-.10*close)*wv.x)-th*.56*pow(1.-wd,.9))*step(0.,wv.x)*aa(wv.x-wl);
  float w2=0.*aa(abs(wv.y+.0024-.18*wv.x)-th*.26*(1.-clamp(wv.x/(wl*.66),0.,1.)))*step(-.001,wv.x)*aa(wv.x-wl*.66)*(1.-close);
  float smudge=ss(.0030,.0,abs(q.y-over)-th*.45)*ss(-1.0,-.1,xn)*ss(1.12,.85,xn);
  col*=1.-vec3(.30,.40,.40)*smudge*(1.-in0*.6);
  col=mix(col,cLash*.42,max(lash,max(wing,w2)));
  col=mix(col,cLash*.9+vec3(.12,.03,.02),aa(abs(q.y-over-th*.40)-.00022)*lash*.0);
  // lower lash: only the outer third
  float ll=aa(abs(q.y-dn+.0002)-.00055*ss(.05,.7,xn))*ss(.0,.35,xn)*aa(abs(xn)-.96)*(1.-close);
  col=mix(col,mix(cLash,cSkin,.25),ll*.85);
  // crease
  float yc=yu+hu*.36*pow(t,.4)-close*.0018;
  col=mix(col,col*vec3(1.),0.);
  // brow: tapered, bends with the feeling
  float bl=sB.w,bx=(q.x-.0008)/bl;
  float by=sB.x+.0050*fC.x-.0022*mad+.0002*joy+(sB.z*q.x)+.0020*(1.-bx*bx);
  by+=-.0046*mad*ss(.75,-1.,bx)+.0050*sad*ss(.45,-1.,bx)-.0016*sad*ss(-.2,1.,bx)+.0014*mad*ss(0.,1.,bx);
  float bt=sB.y*mix(1.15,.28,ss(-.9,1.,bx))*ss(1.02,.86,-bx);
  float bv=q.y-by;
  float hs=.95+.05*sin((q.x*1.15+bv*1.9)*3900.+sin(q.x*900.)*1.4);
  col=mix(col,cBrow*cSkin*.92,ss(bt*1.25+.0003,bt*.45,abs(bv))*ss(1.02,.86,bx)*ss(-1.03,-.80,bx)*hs*.90);
  return col;
}
vec3 mouthDraw(vec3 col,vec2 p){
  float mz=fG.y,x=p.x,y=p.y-mz,sm=fB.x*.62,fr=fB.y,op=fA.w,wi=fB.z,ro=fB.w,sk=fC.z;
  float w=sM.x*(.94+.09*sm+.24*wi-.24*ro+.08*op-.04*fr);
  float xn=x/w,t=max(0.,1.-xn*xn),a2=xn*xn;
  float corner=(.0027*sm-.0025*fr+.0038*sk*ss(-.2,1.,xn))*sM.y;
  float bow=.00055*exp(-xn*xn*30.)*(1.-sm);
  float mid=corner*(mix(a2,a2*sqrt(a2),clamp(sm,0.,1.))-.30)-bow;
  float h=op*(.0118+.0035*ro-.0040*wi-.0040*sm);
  float top=mid+op*(.0010+.0042*ro)*pow(t,.6), bot=mid-h*pow(t,mix(.62,.54,sm));
  float inside=aa(max(y-top,bot-y))*aa(abs(xn)-.99)*ss(.0006,.0018,h);
  // lips: tint, not lipstick
  float u=0.006125*pow(t,.70)*(1.-.28*abs(sm))-0.002250*exp(-xn*xn*34.),l=0.008500*pow(t,.66)*(1.-.20*sm);
  float upL=ss(.0005,-.0017,y-top-u)*ss(.0,-.0004,top-y)*step(abs(xn),1.),loL=ss(.0007,-.0024,bot-l-y)*ss(.0,-.0005,y-bot)*step(abs(xn),1.);
  col=mix(col,cLip*cSkin*mix(.94,.80,ss(-.001,.004,y-top)),upL*ss(1.,.80,abs(xn))*.80); col=mix(col,cLip*cSkin*mix(.90,1.14,ss(.0,0.005000,bot-y)*ss(0.010625,0.005625,bot-y)),loL*ss(1.,.78,abs(xn))*.76);
  fGlint+=vec3(.15)*exp(-pow((x+.0014)/0.005900,2.)-pow((y-bot+l*.42)/0.001250,2.))*(.6+.6*fD.w);
  col*=1.-vec3(.13,.18,.18)*exp(-pow(x/(w*.60),2.)-pow((y-bot+l+.0020)/.0019,2.));               // under the lower lip
  if(inside>0.){
    float v=clamp((top-y)/max(h,.0005),0.,1.);
    vec3 c=mix(vec3(.30,.055,.060),vec3(.085,.012,.018),ss(.05,.7,v));
    float tw=ss(.0002,-.0004,(top-y)-min(.0030,h*.36)-.0004*t)*ss(.94,.80,abs(xn))*(1.-ro);
    c=mix(c,vec3(.74,.66,.63)*(1.-.25*ss(.4,.95,abs(xn))),tw*ss(.0025,.005,h));
    float tg=length(vec2(x/(w*.60),(y-bot-h*.06)/(h*.36+.0002)));
    c=mix(c,vec3(.72,.26,.27),ss(1.,.78,tg)*.9);
    col=mix(col,c,inside);
  }
  // the lip line: darkest at the corners, broken in the middle
  float ln=.00042+.00030*ss(.35,.95,abs(xn))*(1.+.3*sm+.5*fr);
  ln*=1.-.85*ss(.72,1.,abs(xn));
  float line=aa(abs(y-mid)-ln)*aa(abs(xn)-1.)*(1.-ss(.0012,.003,h));
  col=mix(col,cLip*cSkin*vec3(.25,.17,.18),line*mix(.72,1.,ss(.2,.9,abs(xn))));
  float dim=exp(-pow((abs(x)-w-.0012)/.0010,2.)-pow((y-corner*.65)/.0018,2.))*(sm+.7*fr+wi*.4);
  col*=1.-vec3(.22,.34,.34)*min(dim,1.);
  if(h>.001){float edge=ss(.0008,.0,abs(max(y-top,bot-y)))*aa(abs(xn)-1.)*ss(.001,.003,h);col=mix(col,cLip*cSkin*vec3(.42,.24,.24),edge*.65);}
  return col;
}
`;
function build(cls,J,U,restToHead){
  const D=J.faces[cls],S=STYLE[cls],raw=Uint8Array.from(atob(D.d),c=>c.charCodeAt(0)),q=new Uint16Array(raw.buffer),n=J.nu*J.nv;
  const pos=new Float32Array(n*3),rest=new Float32Array(n*3);
  for(let i=0;i<n;i++){const v=[0,1,2].map(k=>D.lo[k]+q[i*3+k]/65535*(D.hi[k]-D.lo[k]));rest.set([v[0]-D.cx,v[1],v[2]],i*3);pos.set([v[0],v[2],-v[1]],i*3);}
  const ix=[];for(let a=0;a<J.nv-1;a++)for(let c=0;c<J.nu-1;c++){const i=a*J.nu+c;ix.push(i,i+J.nu,i+1,i+1,i+J.nu,i+J.nu+1);}
  const G=new THREE.BufferGeometry();G.setAttribute('position',new THREE.BufferAttribute(pos,3));G.setAttribute('fRest',new THREE.BufferAttribute(rest,3));
  const side=new Float32Array(n);for(let a=0;a<J.nv;a++)for(const [e,d] of [[J.side,-1],[J.nu-1-J.side,1]]){let s=0;for(let c=e+d;c>=0&&c<J.nu;c+=d){const i=(a*J.nu+c)*3,k=i-d*3;s+=Math.hypot(rest[i]-rest[k],rest[i+1]-rest[k+1],rest[i+2]-rest[k+2]);side[a*J.nu+c]=d*s;}}
  G.setAttribute('fSide',new THREE.BufferAttribute(side,1));G.setIndex(ix);G.computeVertexNormals();
  {const N=G.attributes.normal.array,nu=J.nu,nv=J.nv,T=N.slice(),e0=J.side,e1=nu-1-J.side,s=new Float32Array(nu);     // round the shading over the jawbone by true distance
   for(let a=0;a<nv;a++){const r=a*nu;s[0]=0;for(let c=1;c<nu;c++){const i=(r+c)*3,k=i-3;s[c]=s[c-1]+Math.hypot(rest[i]-rest[k],rest[i+1]-rest[k+1],rest[i+2]-rest[k+2]);}
    for(let c=0;c<nu;c++){const zz=rest[(r+e1)*3+2],lo=Math.max(0,Math.min(1,(D.mz+.014-zz)/.018)),RG=.040-.016*lo,SG=.017-.0075*lo;const near=Math.min(Math.abs(s[c]-s[e0]),Math.abs(s[c]-s[e1])),w=Math.max(0,1-near/RG);if(!w)continue;let x=0,y=0,z=0,W=0;
     for(let k=0;k<nu;k++){const d=(s[k]-s[c])/SG;if(Math.abs(d)>2.6)continue;const g=Math.exp(-d*d)*(s[Math.min(nu-1,k+1)]-s[Math.max(0,k-1)]),i=(r+k)*3;x+=T[i]*g;y+=T[i+1]*g;z+=T[i+2]*g;W+=g;}
     const i=(r+c)*3,q=w*w*(3-2*w);x=T[i]*(1-q)+x/W*q;y=T[i+1]*(1-q)+y/W*q;z=T[i+2]*(1-q)+z/W*q;const L=Math.hypot(x,y,z)||1;N[i]=x/L;N[i+1]=y/L;N[i+2]=z/L;}}}
  {const N=G.attributes.normal.array,nu=J.nu,und=new Float32Array(n),cl=v=>v<0?0:v>1?1:v;                                   // the two halves meet under the chin; mark the underside for its shadow
   {const r=(J.nv-1)*nu;for(let c=0;c<nu>>1;c++){const i=(r+c)*3,k=(r+nu-1-c)*3,y=N[i+1]+N[k+1],z=N[i+2]+N[k+2],L=Math.hypot(y,z)||1;N[i]=N[k]=0;N[i+1]=N[k+1]=y/L;N[i+2]=N[k+2]=z/L;}}
   for(let i=0;i<n;i++){const c=i%nu,o=Math.max(J.side-c,c-(nu-1-J.side),0),low=cl((D.mz+.012-rest[i*3+2])/.014);let u=cl((-N[i*3+1]-.30)/.6);if(o>7)u=Math.max(u,cl(1-(o-7)/6)*low);und[i]=u;}
   G.setAttribute('fUnd',new THREE.BufferAttribute(und,1));}
  const lin=c=>new THREE.Color(...c).convertSRGBToLinear();
  Object.assign(U,{fG:{value:new THREE.Vector3(D.ez,D.mz,D.bot)},sE:{value:new THREE.Vector4(...S.eye)},sT:{value:S.eye[4]},sF:{value:new THREE.Vector4(...S.iris,...S.lash)},sB:{value:new THREE.Vector4(...S.brow)},sM:{value:new THREE.Vector4(S.mouth[0],S.mouth[1],D.nz,0)},sL:{value:S.lid},sL2:{value:S.full||1},sV:{value:{vanguard:.55,arcanist:.9,berserker:1.15,ranger:1.15}[cls]},sH:{value:new THREE.Vector3(...S.hair)},
    cMid:{value:lin(S.mid)},cDark:{value:lin(S.dark)},cGlow:{value:lin(S.glow)},cLash:{value:lin(S.lashC)},cBrow:{value:lin(S.browC)},cLip:{value:lin(S.lip)}});
  const m=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.72,metalness:0,transparent:true});
  m.extensions={derivatives:true};
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);
    s.vertexShader=VERT+s.vertexShader.replace('#include <beginnormal_vertex>',`
      vec3 fq=fRest,fd=fMove(fq),n0=toB(normal),tx=normalize(cross(n0,vec3(0.,0.,1.))),tz=cross(tx,n0);
      vec3 e1=fMove(fq+tx*.0005)-fd,e2=fMove(fq+tz*.0005)-fd;vec3 nn=normalize(cross(e1,e2));if(dot(nn,n0)<0.)nn=-nn;
      vec3 objectNormal=toG(nn);`).replace('#include <begin_vertex>','vec3 transformed=position+toG(fd-fq);fP=fRest;fS=fSide;fJ=fUnd;');
    s.fragmentShader=FRAG+s.fragmentShader.replace('#include <color_fragment>',`
      vec2 fp=vec2(fP.x+fS,fP.z);vec3 sk=cSkin;
      {vec3 V=normalize(vViewPosition),Ng=normalize(vNormal),a1=dFdx(-vViewPosition),b1=dFdy(-vViewPosition),r1=cross(b1,Ng),r2=cross(Ng,a1);float dt=dot(a1,r1);
       if(abs(dt)>1e-16){vec2 o=(dot(V,r1)*dFdx(fp)+dot(V,r2)*dFdy(fp))/dt/max(dot(V,Ng),.35)*.0021;float l=length(o);fPar=-o*min(1.,.0030/max(l,1e-6));}}float ax=abs(fp.x);
      float cheek=exp(-pow((ax-.033)/.015,2.)-pow((fp.y-fG.x+.0215)/.0090,2.));
      sk*=1.-vec3(.03,.13,.12)*cheek*(1.0+1.5*fD.z);
      sk*=1.-vec3(.03,.125,.12)*exp(-pow(fp.x/0.009100,2.)-pow((fp.y-sM.z)/.007,2.));            // nose tip
      // Painted form, so pale skin keeps its shape in flat light: the face turns away at
      // the sides, dips under the cheekbone and beside the mouth, and rounds off at the chin.
      float jh=ss(fG.z,fG.x-.008,fp.y),jx=ax/mix(.017,.058,pow(jh,.62));
      float turn=ss(.50,1.30,jx)*(.45+.45*jh);
      float hollow=exp(-pow((ax-.041+.16*(fG.x-.030-fp.y))/.013,2.)-pow((fp.y-fG.x+.039)/.012,2.));
      float fold=exp(-pow((ax-.0215)/.0065,2.)-pow((fp.y-fG.y-.004)/.0095,2.));
      float chin=exp(-pow(fp.x/.013,2.)-pow((fp.y-fG.y+.0095)/.0038,2.));
      float nside=exp(-pow((ax-0.012663)/.0040,2.))*ss(-.006,.002,fp.y-sM.z)*ss(.026,.006,fp.y-sM.z);
      float low=ss(.013,.0,fp.y-fG.z);
      sk*=1.-sV*vec3(.20,.33,.345)*clamp(turn*.95+hollow*.42+fold*.20+chin*.28+nside*.26+low*.22,0.,1.25);
      float lit=exp(-pow((ax-.030)/.011,2.)-pow((fp.y-fG.x+.0165)/.0065,2.))*.8+exp(-pow(fp.x/.0022,2.))*ss(-.002,.003,fp.y-sM.z)*ss(.024,.004,fp.y-sM.z)+exp(-pow(fp.x/.0075,2.)-pow((fp.y-mix(fG.z,fG.y,.42))/.0050,2.))*.7;
      sk*=1.+sV*.10*lit;
      vec2 nq=vec2(fp.x,fp.y-sM.z);
      sk*=1.-vec3(.40,.50,.48)*exp(-pow((ax-.0046)/.0017,2.)-pow((nq.y+.0046-.20*(ax-.0046))/.00085,2.));     // nostrils
      {vec2 wq=vec2(ax-0.007800,(nq.y-.0008)*.92);float wr=length(wq);sk*=1.-vec3(.10,.17,.165)*exp(-pow((wr-.0051)/.0012,2.))*ss(.0005,.0032,wq.x)*ss(-.0045,-.0010,wq.y);}
      sk*=1.-vec3(.05,.09,.09)*exp(-pow(fp.x/0.007800,2.)-pow((nq.y+.0062)/.0016,2.));
      sk*=1.+vec3(1.00,.66,.58)*exp(-pow(fp.x/0.011050,4.)-pow((nq.y+.0046)/.0032,2.));           // light bounced up under the nose
      sk*=1.-vec3(.05,.08,.075)*ss(.0035,.0065,fp.x)*ss(0.014950,.0065,fp.x)*ss(-.003,.004,nq.y)*ss(.030,.010,nq.y);
      if(sV>1.1)sk*=mix(vec3(1.),vec3(.34,.22,.18),.9*ss(.0130,.0,fp.y-fG.z)*ss(.010,.024,fP.y));     // the neck falls into the shade of the collar
      sk=eyeDraw(sk,fp,1.,fA.x);sk=eyeDraw(sk,fp,-1.,fA.y);sk=mouthDraw(sk,fp);
      diffuseColor.rgb=sk;
      // The hairline: overlapping points of the fringe, instead of the edge of the surface.
      float hx=fp.x+.004*sin(fp.x*61.),c1=abs(fract(hx/.021+.37)-.5)*2.,c2=abs(fract(hx/.0135+.11)-.5)*2.;
      float hl=fG.x+sH.x-sH.y*max(pow(c1,1.5),.72*pow(c2,1.7))-.10*max(ax-.036,0.);
      float hair=aa(fp.y-hl);
      diffuseColor.rgb*=1.-.34*ss(.0050,.0,hl-fp.y);                                          // contact shade under the fringe
      diffuseColor.a*=hair*mix(1.,ss(fG.z-.0115,fG.z-.0025,fP.z),ss(.022,.030,fP.y));          // the new neck melts into the old one
      if(diffuseColor.a<.01)discard;`)
     .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      {vec2 q0=vec2(fP.x+fS,fP.z);const float ep=.00022;
       vec2 gr=vec2(lidH(q0+vec2(ep,0.))-lidH(q0-vec2(ep,0.))+noseH(q0+vec2(ep,0.))-noseH(q0-vec2(ep,0.)),lidH(q0+vec2(0.,ep))-lidH(q0-vec2(0.,ep))+noseH(q0+vec2(0.,ep))-noseH(q0-vec2(0.,ep)))/(2.*ep);
       gr*=min(1.,1.1/max(length(gr),1e-4));
       vec3 sX=dFdx(-vViewPosition),sY=dFdy(-vViewPosition),r1=cross(sY,normal),r2=cross(normal,sX);float dt=dot(sX,r1);
       vec3 gd=sign(dt)*(dot(gr,dFdx(q0))*r1+dot(gr,dFdy(q0))*r2);
       if(abs(dt)>1e-16)normal=normalize(abs(dt)*normal-gd);}`)
     .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,.62,fWet);')
     .replace('#include <tonemapping_fragment>',`
      float under=ss(fG.x+.004,fG.x+.030,fP.z);
      gl_FragColor.rgb*=1.-.30*under;                                                         // the fringe shades the forehead
      float jawU=clamp(fJ,0.,1.);
      gl_FragColor.rgb*=1.-vec3(.13,.19,.18)*jawU;
      gl_FragColor.rgb+=fFill*(1.-jawU)*diffuseColor.rgb*vec3(.17,.14,.135)*(1.-.5*under)+fSelf*.55+fGlint*(.55+.35*fFill);
      #include <tonemapping_fragment>`);};
  m.customProgramCacheKey=()=>'heroface4b';
  const o=new THREE.Mesh(G,m);o.name='HeroFace';o.frustumCulled=false;o.castShadow=false;o.receiveShadow=true;o.D=D;o.cls=cls;o.J=J;o.rest=rest;
  return o;
}
// Clean locks over the ragged rim the old low-poly fringe leaves: each is a tapered, slightly rounded ribbon laid on
// the hair that is there. [root x, root height over the eyes, tip x, tip height, half width, sweep] in mm.
const LOCKS={
 vanguard:{line:-.5,lift:.0010,root:[.90,.80,.615],tip:[.875,.765,.56],from:.3,f:[
  [-55,58,-56,-34,8.5,-4],[-61,50,-62,-54,10,-4],[55,60,56,-36,8.5,4],[61,50,62,-56,10,4]]},
 arcanist:{line:.0165,lift:.0012,root:[.755,.73,.79],tip:[.80,.765,.84],from:.3,f:[
  [-50,74,-56,10,9,-3],[-37,86,-46,17,10,-4],[-27,74,-34,20,10.5,-4],[-17,90,-23,14,10,-4],[-9,76,-10,1,11,-3],[2,86,0,-3,10,2],[13,75,17,13,10.5,4],[25,88,32,19,10.5,4],[38,75,46,17,10.5,4],[50,72,57,9,9,3],
  [-57,60,-56,-30,8.5,-5],[-61,54,-62,-52,10,-4],[57,62,56,-33,8.5,5],[61,54,62,-54,10,4]]},
 berserker:{line:.030,lift:.0022,root:[.300,.205,.212],tip:[.43,.165,.150],from:.55,f:[
  [-50,74,-55,2,9,-3],[-36,86,-44,12,10,-4],[-28,72,-31,16,11,-3],[-14,90,-19,8,11,-4],[0,96,1,20,11,2],[-8,74,-3,-4,11,4],[7,84,9,0,10.5,3],[17,76,24,15,11,4],[29,88,35,12,10.5,4],[40,75,47,9,10.5,4],[50,68,57,0,9,3],
  [-56,60,-54,-40,8.5,-6],[-60,52,-60,-64,10,-5],[56,62,54,-43,8.5,6],[60,52,60,-66,10,5]]},
 ranger:{line:.0165,root:[.345,.285,.228],tip:[.305,.245,.190],from:.3,f:[
  [-50,72,-55,7.5,9.5,-3],[-39,86,-46,14.5,10,-4],[-27,73,-33,16.5,11,-3],[-19,90,-21,11.5,10.5,-3],[-7,75,-9,3.5,11,-2],[4,88,4,10.5,10.5,2],[16,74,18,15.5,11,3],[26,87,33,13.5,10.5,4],[40,74,46,13.5,10.5,4],[50,68,56,3.5,9.5,3],
  [-56,60,-53,-38,8.5,-6],[-60,52,-59,-58,10,-5],[56,62,53,-40,8.5,6],[60,52,59,-60,10,5]]}
};
// Painted hair: light in two tones with an uneven edge; the shadow map darkens it but never to black.
const PAINTED=(g,e='')=>window.CR_PAINT&&CR_PAINT.on?'\n#ifndef CR_FILM\n'+g+'\n'+(e?'#else\n'+e+'\n':'')+'#endif\n':e;   // the painted world's finish, not in films
const HAIRCEL=(n,st,k)=>`${PAINTED('#define HC0 vec3(.38,.34,.35)\n#define HC1 vec3(.72)\n#define HOLD 0.','#define HC0 vec3(.36,.30,.38)\n#define HC1 vec3(.84)\n#define HOLD 1.')}
{vec3 cd=vec3(0.),was=vec3(0.);float nh,kh;
          #if NUM_DIR_LIGHTS > 0
          #pragma unroll_loop_start
          for(int i=0;i<NUM_DIR_LIGHTS;i++){nh=dot(${n},directionalLights[i].direction);kh=smoothstep(-.02,.14,nh+(${st}-.5)*.25);
            cd+=directionalLights[i].color*mix(HC0,HC1,kh);was+=directionalLights[i].color*max(nh,0.);}
          #pragma unroll_loop_end
          #endif
          ${PAINTED('cd=mix(vec3(dot(cd,vec3(.3,.59,.11))),cd,.25);{float hq=smoothstep(.13,.42,dot(diffuseColor.rgb,vec3(.3,.59,.11)));diffuseColor.rgb=pow(diffuseColor.rgb,vec3(1./mix(1.28,1.95,hq)));diffuseColor.rgb=max(vec3(0.),mix(vec3(dot(diffuseColor.rgb,vec3(.3,.59,.11))),diffuseColor.rgb,mix(1.30,.90,hq)))*mix(.82,.60,hq);vec3 hs=mix(vec3(dot(ambientLightColor,vec3(.3,.59,.11))),ambientLightColor,.6)*.85+vec3(.25,.24,.285);reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,hs*vec3(1.05,1.01,.88)*diffuseColor.rgb*1.24,'+k+');}')}
          float ew=dot(was,vec3(.33));hLit=mix(1.,.42+.58*clamp(dot(reflectedLight.directDiffuse,vec3(.33))/max(1e-4,dot(was*diffuseColor.rgb,vec3(.33))),0.,1.),smoothstep(.10,.35,ew));
          reflectedLight.directDiffuse=mix(reflectedLight.directDiffuse,cd*hLit*diffuseColor.rgb,${k});}`;
function growLocks(o,V,K,out,skin){
  const L=LOCKS[o.cls];if(!L)return;const D=o.D,ST=.002,X0=-.092,Z0=D.bot-.05,NX=92,NZ=Math.ceil((D.ez+.10-Z0)/ST),g=new Float32Array(NX*NZ).fill(9);
  for(let t=0;t<out.length;t+=3){const a=out[t]*3,b=out[t+1]*3,c=out[t+2]*3;                    // how far forward the hair stands, seen from the front
    if(Math.max(V[a+1],V[b+1],V[c+1])>.07)continue;const zc=(V[a+2]+V[b+2]+V[c+2])/3,xc=Math.abs(V[a]+V[b]+V[c])/3;if(xc<.052&&zc<D.ez+L.line+.004)continue;
    const x0=Math.min(V[a],V[b],V[c]),x1=Math.max(V[a],V[b],V[c]),z0=Math.min(V[a+2],V[b+2],V[c+2]),z1=Math.max(V[a+2],V[b+2],V[c+2]),d=(V[b+2]-V[c+2])*(V[a]-V[c])+(V[c]-V[b])*(V[a+2]-V[c+2]);if(Math.abs(d)<1e-12)continue;
    for(let i=Math.max(0,Math.ceil((x0-X0)/ST));i<NX&&X0+i*ST<=x1;i++)for(let j=Math.max(0,Math.ceil((z0-Z0)/ST));j<NZ&&Z0+j*ST<=z1;j++){const x=X0+i*ST,z=Z0+j*ST,
      p=((V[b+2]-V[c+2])*(x-V[c])+(V[c]-V[b])*(z-V[c+2]))/d,q=((V[c+2]-V[a+2])*(x-V[c])+(V[a]-V[c])*(z-V[c+2]))/d;if(p<0||q<0||p+q>1)continue;const y=p*V[a+1]+q*V[b+1]+(1-p-q)*V[c+1];if(y<g[j*NX+i])g[j*NX+i]=y;}}
  const J=o.J,Q=o.rest,row=J.nu,e0=J.side,e1=row-1-J.side,mid=row>>1,face=o.faceY||((x,z)=>{                        // depth of the new face at a point
    let a=0;while(a<J.nv-7&&Q[((a+1)*row+mid)*3+2]>z)a++;const at=r=>{const q=r*row;x=Math.max(-.075,x);for(let c=e0;c<e1;c++){const x1=Q[(q+c+1)*3];if(x<=x1||c===e1-1){const xa=Q[(q+c)*3],t=Math.max(-.4,Math.min(1.4,(x-xa)/((x1-xa)||1e-6)));return Q[(q+c)*3+1]*(1-t)+Q[(q+c+1)*3+1]*t;}}};
    const za=Q[(a*row+mid)*3+2],zb=Q[((a+1)*row+mid)*3+2],f=Math.max(0,Math.min(1,(za-z)/((za-zb)||1e-6)));return at(a)*(1-f)+at(a+1)*f;});
  const front=(x,z,w)=>{let m=face(x,z)-.0022;const i0=Math.round((x-X0)/ST),j0=Math.round((z-Z0)/ST),r=Math.max(1,Math.round(w*.9/ST));for(let i=i0-r;i<=i0+r;i++)for(let j=j0-1;j<=j0+1;j++){const y=i>=0&&i<NX&&j>=0&&j<NZ?g[j*NX+i]:9;if(y<9&&y>face(x,z)-.055)m=Math.min(m,y);}return m;};
  const NT=22,NW=7,pos=[],uv=[],id=[],ix=[];
  L.f.forEach(([x0,h0,x1,h1,w,sw],n)=>{const C=[],long=Math.abs(x0)>55;
    for(let k=0;k<=NT;k++){const t=k/NT,e=t*t*(3-2*t);C.push({t,x:(x0+(x1-x0)*e+sw*Math.sin(Math.PI*t))/1e3,z:D.ez+(h0+(h1-h0)*t)/1e3,w:w/1e3*(.62+.38*Math.min(1,t/.35))*Math.pow(Math.max(0,1-Math.pow(t,long?2.6:2.1)),.72)});}
    C.forEach(c=>{c.r=Math.min(1,c.t/.5);c.r*=c.r*(3-2*c.r);c.y=front(c.x,c.z,c.w)-.0005-((L.lift||.0006)+.0004*(n%3))*c.r;});   // flush at the root, standing free at the tip
    for(let it=0;it<6;it++){const y=C.map(c=>c.y);for(let k=1;k<NT;k++)C[k].y=Math.min(y[k],(y[k-1]+y[k]*2+y[k+1])/4+.0002);}
    for(let it=0;it<5;it++){const y=C.map(c=>c.y);for(let k=1;k<NT;k++)C[k].y=Math.min(y[k]+.0004,(y[k-1]+y[k]+y[k+1])/3);}
    const b=pos.length/3;for(const c of C)for(let m=0;m<=NW;m++){const u=m/NW*2-1,a=Math.atan2(c.x,.062);
      // the ribbon wraps round the brow and rounds off at its own edges
      pos.push(c.x+D.cx+u*c.w*Math.cos(a*.8),c.z,-(c.y+Math.abs(Math.sin(a*.8))*Math.sign(u*c.x)*Math.abs(u)*c.w*.9+u*u*c.w*.30*c.r-.0010*c.r*Math.sin(Math.PI*Math.min(1,c.t*1.1))));uv.push(u,c.t);id.push(n*7.31+x0);}
    for(let k=0;k<NT;k++)for(let m=0;m<NW;m++){const i=b+k*(NW+1)+m;ix.push(i,i+NW+1,i+1,i+1,i+NW+1,i+NW+2);}});
  const G=new THREE.BufferGeometry();G.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));G.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));G.setAttribute('lid',new THREE.Float32BufferAttribute(id,1));G.setIndex(ix);G.computeVertexNormals();const A6=!!o.edge;
  if(A6){const N=G.attributes.normal,v=new THREE.Vector3(),w=new THREE.Vector3();for(let i=0;i<N.count;i++){v.fromBufferAttribute(N,i);w.set(pos[i*3]-D.cx,(pos[i*3+1]-D.ez)*.35+.012,pos[i*3+2]+.045).normalize();if(v.dot(w)<0)v.negate();v.lerp(w,.80).normalize();N.setXYZ(i,v.x,v.y,v.z);}}
  const lin=c=>new THREE.Color(...c).convertSRGBToLinear(),m=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.95,metalness:0,transparent:true,side:THREE.DoubleSide});m.extensions={derivatives:true};
  m.onBeforeCompile=s=>{s.uniforms.lA={value:lin(L.root)};s.uniforms.lB={value:lin(L.tip)};
    s.vertexShader='attribute float lid;varying vec3 vL;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vL=vec3(uv,lid);');
    s.fragmentShader=`varying vec3 vL;uniform vec3 lA,lB;float hLit=1.;
float lh(vec2 p){p=fract(p*vec2(127.31,311.7));p+=dot(p,p+34.53);return fract(p.x*p.y);}
float ln(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(lh(i),lh(i+vec2(1.,0.)),f.x),mix(lh(i+vec2(0.,1.)),lh(i+vec2(1.,1.)),f.x),f.y);}
float lb(float a,float b,float f){return mix(.5,ln(vec2(a*f+vL.z,b+vL.z)),clamp(1.4-fwidth(a)*f*1.6,0.,1.));}
`+s.fragmentShader.replace('#include <color_fragment>',`
      float u=vL.x,t=vL.y,st=lb(u,t*1.7,1.6)*.42+lb(u,t*2.6,4.6)*.34+lb(u,t*4.,12.)*.24;
      vec3 c=mix(lA,lB,smoothstep(${L.from.toFixed(2)},1.,t));
      c*=${A6?'mix(.86,1.10,smoothstep(.42,.58,st))*mix(1.,.80,smoothstep(.80,.96,abs(u)))':'mix(.62,1.32,smoothstep(.2,.8,st))*mix(1.06,.74,u*u*u*u)'};
      diffuseColor.rgb=c;diffuseColor.a*=smoothstep(.03,.52,t+.36*(st-.5));if(diffuseColor.a<.02)discard;`)
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      reflectedLight.directSpecular*=.25;reflectedLight.indirectSpecular*=.4;
      ${A6?HAIRCEL('normal','st','1.'):''}`);};
  m.customProgramCacheKey=()=>'locks'+o.cls+(A6?'a':'');
  const k=new THREE.Mesh(G,m);k.name='HeroLocks';k.frustumCulled=false;k.renderOrder=2;k.receiveShadow=true;o.add(k);o.locks=k;
}
// Which vertices of the old head are skin, read from its own texture. Vertices that share a spot are judged together.
function skinTest(geo,map,cls){
  const W=1024,c=document.createElement('canvas');c.width=c.height=W;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(map.image,0,0,W,W);
  const px=g.getImageData(0,0,W,W).data,uv=geo.attributes.uv,P=geo.attributes.position,vote=new Map(),key=i=>[P.getX(i),P.getY(i),P.getZ(i)].map(v=>v.toFixed(5)).join();
  const T=new THREE.Vector2(),q=uv.normalized?1/(uv.array instanceof Uint8Array?255:65535):1;map.updateMatrix();
  const wrap=v=>Math.min(W-1,Math.floor((v-Math.floor(v))*W)),keys=[],hairy=[];
  for(let i=0;i<P.count;i++){T.set(uv.getX(i)*q,uv.getY(i)*q).applyMatrix3(map.matrix);const k=(wrap(map.flipY?1-T.y:T.y)*W+wrap(T.x))*4,r=px[k],gg=px[k+1],b=px[k+2];
    const t=b/(r+1),s=r>120&&r>=gg&&gg>=b-6&&(cls==='vanguard'?t>.74:cls==='arcanist'?t<.93:t>.5);
    hairy[i]=!s&&(cls==='vanguard'?t<.78&&r>110:cls==='arcanist'?t>.88:cls==='ranger'?r>=gg-2:true);
    const K=keys[i]=key(i),v=vote.get(K)||[0,0];v[s?1:0]++;vote.set(K,v);}
  const f=i=>{const v=vote.get(keys[i]);return v[1]>=v[0];};f.hair=i=>!!hairy[i];return f;
}
// The new surface replaces the old low-poly face: its skin triangles come out, every hair triangle stays exactly as modelled.
function* strip(geo,toRest,o,isSkin,cls,head){
  const D=o.D,J=o.J,R=o.rest,nu=J.nu,s0=J.side,s1=nu-1-J.side,nr=J.nv-5,mid=nu>>1,P=geo.attributes.position,n=P.count,q=D.q,p=new THREE.Vector3();
  const skin=(X,Z)=>{const x=X/.05,z=(Z-(D.ez+(D.bz||D.mz))/2)/.05,x2=x*x;return q[0]+q[1]*x2+q[2]*x2*x2+q[3]*z+q[4]*z*z+q[5]*z*z*z+q[6]*x2*z+q[7]*x2*z*z+q[8]*z*z*z*z;};
  const V=new Float32Array(n*3),K=new Uint8Array(n);
  for(let i=0;i<n;i++){p.fromBufferAttribute(P,i).applyMatrix4(toRest);V[i*3]=p.x-D.cx;V[i*3+1]=p.y;V[i*3+2]=p.z;K[i]=isSkin(i)?1:0;}
  const H=STYLE[cls].hair,dark=!!H[2],zTop=D.ez+H[0]-H[1]-.003,src=geo.index.array,cut=new Uint8Array(src.length/3);let gone=0,out=[];
  const edge=o.edge||(z=>{let a=0;while(a<nr-1&&R[(a*nu+mid)*3+2]>z)a++;return R[(a*nu+s1)*3];});
  for(let t=0;t<src.length;t+=3){const a=src[t],b=src[t+1],c=src[t+2],x=(V[a*3]+V[b*3]+V[c*3])/3,y=(V[a*3+1]+V[b*3+1]+V[c*3+1])/3,z=(V[a*3+2]+V[b*3+2]+V[c*3+2])/3,ax=Math.abs(x);
    let drop=false;
    if(ax<.074&&z>(D.b0||D.bot)+(y>.026?.003:cls==='vanguard'?-.009:-.004)&&z<zTop&&y<.052){const k=K[a]+K[b]+K[c],r=y-skin(Math.sign(x)*Math.min(ax,.056),z);
      if(k===3&&r>-.0065&&(!dark||ax<edge(z)+.003||Math.abs(r)<.006))drop=true;                                   // skin
      else if(!dark&&k===2&&r>-.0050&&r<(z<D.ez-.012?.030:.005)&&z<D.ez+.02)drop=true;
      else if(cls==='arcanist'&&r>-.003&&ax<.070&&ax<edge(z)+.018&&z<D.ez-.020)drop=true;      // lavender shading painted on the old jaw
      else if(ax<.050&&r>-.0034&&r<.020)drop=true;                    // old eyes, sockets, brows
      else if(ax<.034&&z<D.ez-.012&&r>-.013&&r<.020)drop=true;}        // old nose, mouth, chin
    if(ax<.036&&y>.004&&y<.072&&z>(D.b0||D.bot)+(cls==='ranger'?.008:.003)&&z<D.mz+.012&&(!dark||K[a]+K[b]+K[c]>1))drop=true;                                             // old throat, under the new one
    if(cls==='vanguard'&&ax<.034&&y>-.04&&y<.0355&&z<D.bot+.004&&z>D.bot-.024)drop=true;                       // what was left of her old chin, in front of the new neck
    if(cls==='berserker'&&ax<.056&&y>-.02&&y<.056&&z>(D.b0||D.bot)-.002&&z<D.mz+.004)drop=true;                         // red shards under the jaw
    if(o.edge&&K[a]+K[b]+K[c]===3&&z>D.bot-.002&&z<D.ez+.02&&y<.090&&ax<.074&&(!dark||y>.030||ax<edge(z)+.003))drop=true;     // version 6 has cheeks and a jaw back to the ear
    if(drop){gone++;cut[t/3]=1;}}
  yield;
  // trim the slivers left hanging along the cut: triangles that lost two or more neighbours
  const ids=new Map(),W=new Int32Array(n);for(let i=0;i<n;i++){const k=[V[i*3],V[i*3+1],V[i*3+2]].map(v=>v.toFixed(5)).join();let q=ids.get(k);if(q===undefined)ids.set(k,q=ids.size);W[i]=q;}
  const ek=(a,b)=>a<b?a*1e6+b:b*1e6+a,open=new Set(),edges=t=>{const a=W[src[t*3]],b=W[src[t*3+1]],c=W[src[t*3+2]];return [ek(a,b),ek(b,c),ek(c,a)];};
  for(let t=0;t<cut.length;t++)if(cut[t])edges(t).forEach(e=>open.add(e));
  for(let it=0;it<3;it++){const more=[];for(let t=0;t<cut.length;t++){if(cut[t])continue;const a=src[t*3]*3,b=src[t*3+1]*3,c=src[t*3+2]*3,z=(V[a+2]+V[b+2]+V[c+2])/3,y=(V[a+1]+V[b+1]+V[c+1])/3;
     if(z>D.ez-.004||z<D.bot-.012||y>.052)continue;if(Math.abs(V[a]+V[b]+V[c])/3<.040&&!K[src[t*3]]&&!K[src[t*3+1]]&&!K[src[t*3+2]])continue;if(edges(t).filter(e=>open.has(e)).length>=2)more.push(t);}
    if(!more.length)break;for(const t of more){cut[t]=1;gone++;edges(t).forEach(e=>open.add(e));}}
  yield;
  {const par=new Int32Array(ids.size).map((_,i)=>i),find=i=>{while(par[i]!==i)i=par[i]=par[par[i]];return i;},size=new Map(),hit=new Set();      // loose shards: little islands the cut left behind
   for(let t=0;t<cut.length;t++)if(!cut[t]){const a=find(W[src[t*3]]);par[find(W[src[t*3+1]])]=a;par[find(W[src[t*3+2]])]=find(a);}
   for(let t=0;t<cut.length;t++)if(!cut[t]){const r=find(W[src[t*3]]);size.set(r,(size.get(r)||0)+1);if(edges(t).some(e=>open.has(e)))hit.add(r);}
   for(let t=0;t<cut.length;t++)if(!cut[t]){const r=find(W[src[t*3]]);if(hit.has(r)&&size.get(r)<26&&V[src[t*3]*3+1]<.06&&(size.get(r)<6||Math.abs(V[src[t*3]*3])>.040)){cut[t]=1;gone++;}}}
  for(let t=0;t<cut.length;t++)if(!cut[t])out.push(src[t*3],src[t*3+1],src[t*3+2]);
  yield;
  growLocks(o,V,K,out,skin);
  if(o.edge&&LOCKS[cls]){       // the shader hides the old fringe under the new one, but soft shadows still saw it: take its triangles out for good
    const ln=LOCKS[cls].line,yf=o.faceY(0,D.ez+.02)-.004,vg=cls==='vanguard',wd=cls==='arcanist'?.061:.057,
      under=(x,y,z)=>{const hx=Math.abs(x);return y<.034&&z>D.mz-.022&&(hx<.053&&z<D.ez+ln+.05*Math.max(hx-.03,0)+Math.max(0,Math.min(.034,(yf-y)*1.05))||(!vg||hx>.037)&&hx<wd&&z<D.ez+(vg?.006:0));},keep=[];
    for(let t=0;t<out.length;t+=3){const i=out[t]*3,j=out[t+1]*3,k=out[t+2]*3;let c=0;for(const q of[i,j,k])if(under(V[q],V[q+1],V[q+2]))c++;
      if(c>1||under((V[i]+V[j]+V[k])/3,(V[i+1]+V[j+1]+V[k+1])/3,(V[i+2]+V[j+2]+V[k+2])/3)){gone++;continue;}keep.push(out[t],out[t+1],out[t+2]);}
    out=keep;}
  yield;
  // smooth hair normal and strand direction, shared by vertices at the same spot
  const NA=geo.attributes.normal,sn=new Float32Array(ids.size*3),hN=new Float32Array(n*3),hT=new Float32Array(n*3),toO=new THREE.Matrix3().setFromMatrix4(toRest.clone().invert()),v=new THREE.Vector3(),A=new THREE.Vector3(),B=new THREE.Vector3(),C=new THREE.Vector3(),nR=new THREE.Matrix3().setFromMatrix4(toRest);
  for(let t=0;t<cut.length;t++){const i=[0,1,2].map(k=>src[t*3+k]);A.fromArray(V,i[0]*3);B.fromArray(V,i[1]*3).sub(A);C.fromArray(V,i[2]*3).sub(A);v.crossVectors(B,C);
    p.fromBufferAttribute(NA,i[0]).applyMatrix3(nR);if(v.dot(p)<0)v.negate();for(const q of i){const k=W[q]*3;sn[k]+=v.x;sn[k+1]+=v.y;sn[k+2]+=v.z;}}
  for(let it=0;it<2;it++){const s2=sn.slice();for(let t=0;t<cut.length;t++)for(const [a,b] of [[0,1],[1,2],[2,0]]){const x=W[src[t*3+a]]*3,y=W[src[t*3+b]]*3,d=sn[x]*sn[y]+sn[x+1]*sn[y+1]+sn[x+2]*sn[y+2];if(d>0)for(let k=0;k<3;k++){s2[x+k]+=sn[y+k]*.35;s2[y+k]+=sn[x+k]*.35;}}sn.set(s2);}
  for(let i=0;i<n;i++){const k=W[i]*3;v.set(sn[k],sn[k+1],sn[k+2]).normalize();A.set(V[i*3+1]-.045,-V[i*3],0).normalize();B.crossVectors(v,A).normalize();if(B.z>0)B.negate();
    v.applyMatrix3(toO).normalize().toArray(hN,i*3);B.applyMatrix3(toO).normalize().toArray(hT,i*3);}
  yield;
  const g=geo.clone();g.setAttribute('hN',new THREE.BufferAttribute(hN,3));g.setAttribute('hT',new THREE.BufferAttribute(hT,3));
  const hh=new Float32Array(n),si=geo.attributes.skinIndex,sw=geo.attributes.skinWeight,wk=sw.normalized?1/(sw.array instanceof Uint8Array?255:65535):1;
  for(let i=0;i<n;i++){let w=0;if(si.getX(i)===head)w+=sw.getX(i);if(si.getY(i)===head)w+=sw.getY(i);if(si.getZ(i)===head)w+=sw.getZ(i);if(si.getW(i)===head)w+=sw.getW(i);
    hh[i]=isSkin.hair(i)?Math.min(1,Math.max(0,(w*wk-.25)*2.5)):0;}
  {const pos=geo.attributes.position.clone(),inv=toRest.clone().invert();          // the old forehead sinks behind the new one instead of being cut in steps
   const flt=new THREE.BufferAttribute(new Float32Array(n*3),3);for(let i=0;i<n;i++)flt.setXYZ(i,pos.getX(i),pos.getY(i),pos.getZ(i));
   for(let i=0;i<n;i++){const x=V[i*3],y=V[i*3+1],z=V[i*3+2],ax=Math.abs(x);if(ax>.064||z<D.ez-.004||z>zTop+.026)continue;const r=y-skin(Math.sign(x)*Math.min(ax,.056),z);if(r<-.0036||r>.008)continue;
     const u=Math.max(0,Math.min(1,(z-zTop-.006)/.020)),k=1-u*u*(3-2*u);p.set(x+D.cx,y+(.0085-Math.max(r,0))*k,z).applyMatrix4(inv);flt.setXYZ(i,p.x,p.y,p.z);}
   if(!dark)for(let i=0;i<n;i++){const x=V[i*3],y=V[i*3+1]-.072,z=V[i*3+2],r=Math.hypot(x,y),k=Math.max(0,Math.min(1,(z-D.bot+.004)/.004));if(!k||z>D.bot+.016||r>.043||r<.02||y>.012)continue;
     const f=1-k*Math.max(0,r-.030)/r;p.set(x*f+D.cx,y*f+.072,z).applyMatrix4(inv);flt.setXYZ(i,p.x,p.y,p.z);}
   g.setAttribute('position',flt);}
  g.setAttribute('hHair',new THREE.BufferAttribute(hh,1));g.setIndex(out);g.clearGroups();
  {const L=[];                                                       // the outline skips the fringe and the forehead under it: seen through the gap it made a dark blot
   for(let t=0;t<out.length;t+=3){const a=out[t]*3,b=out[t+1]*3,c=out[t+2]*3,x=Math.abs(V[a]+V[b]+V[c])/3,y=(V[a+1]+V[b+1]+V[c+1])/3,z=(V[a+2]+V[b+2]+V[c+2])/3;
     if(x<.072&&y<.062&&z>D.bot-.004&&z<D.ez+.062)continue;L.push(out[t],out[t+1],out[t+2]);}
   g.userData.ink=new THREE.BufferAttribute(new (n>65535?Uint32Array:Uint16Array)(L),1);}
  return {g,gone};
}
const CR_FACE4=window.CR_FACE4={STYLE,LOCKS,attachSync(g,f,cls,data){const it=this.steps(g,f,cls,data);while(!it.next().done);},*steps(g,f,cls,data){
  let mesh;g.scene.traverse(o=>{if(!mesh&&o.isSkinnedMesh)mesh=o;});const u=f.uniforms,rest=u.hfRest.value;
  const U={fA:{value:new THREE.Vector4()},fB:{value:new THREE.Vector4()},fC:{value:new THREE.Vector4()},fD:{value:new THREE.Vector4()},fFill:{value:1},cSkin:{value:u.hfL0.value.clone().lerp(u.hfL1.value,.5).multiply(new THREE.Color(u.hfVC.value.x,u.hfVC.value.y,u.hfVC.value.z))}};
  if(STYLE[cls].tone)U.cSkin.value.multiply(new THREE.Color(...STYLE[cls].tone));
  const o=(data.v===6?CR_FACE4.build6:build)(cls,data,U);yield;{const mt=[].concat(mesh.material)[0],test=skinTest(mesh.geometry,mt.map,cls);yield;const r=yield* strip(mesh.geometry,rest,o,test,cls,mesh.skeleton.bones.findIndex(b=>b.name==='Head'));mesh.geometry=r.g;o.stripped=r.gone;}u.hfIrisOn.value=0;
  const sk=mesh.skeleton,i=sk.bones.findIndex(b=>b.name==='Head');
  const toBl=new THREE.Matrix4().set(1,0,0,0,0,0,-1,0,0,1,0,0,0,0,0,1);
  o.matrixAutoUpdate=false;o.matrix.copy(sk.boneInverses[i]).multiply(mesh.bindMatrix).multiply(rest.clone().invert()).multiply(toBl);
  sk.bones[i].add(o);f.uniforms4=U;f.mesh4=o;
  const dark=!!STYLE[cls].hair[2],F=x=>x.toFixed(4);
  f.dress4=m=>{const prev=m.onBeforeCompile,key=m.customProgramCacheKey.bind(m);
    m.onBeforeCompile=(s,r)=>{prev.call(m,s,r);
      s.vertexShader='attribute float hHair; attribute vec3 hN,hT; varying float vHair; varying vec3 vHN,vHT;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vHair=hHair;').replace('#include <skinnormal_vertex>','#include <skinnormal_vertex>\n vHN=normalMatrix*vec3(skinMatrix*vec4(hN,0.));vHT=normalMatrix*vec3(skinMatrix*vec4(hT,0.));');
      s.fragmentShader=`varying float vHair; varying vec3 vHN,vHT; float hLit=1.,hSt=.5,hW=0.,hFine=.5;
float hh1(vec2 p){p=fract(p*vec2(127.31,311.7));p+=dot(p,p+34.53);return fract(p.x*p.y);}
float hNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh1(i),hh1(i+vec2(1.,0.)),f.x),mix(hh1(i+vec2(0.,1.)),hh1(i+vec2(1.,1.)),f.x),f.y);}
float hBand(float s,float z,float f,float zf,float w){return mix(.5,hNoise(vec2(s*f,z*zf)),clamp(1.4-w*f*1.6,0.,1.));}   // fades out before it can shimmer
`+s.fragmentShader.replace('#include <roughnessmap_fragment>',`
      ${dark?`{vec3 hc=hfHairC*hfVC,c=diffuseColor.rgb;float lc=dot(c,vec3(.33)),lh=dot(hc,vec3(.33));
       float box=step(abs(hfP.x),.078)*step(hfP.y,.03)*step(${F(o.D.bot+.006)},hfP.z)*step(hfP.z,${F(o.D.ez+.06)});
       vec3 k=c/max(lc,.01),ks=hfSkin/dot(hfSkin,vec3(.33));
       float skinny=smoothstep(1.7*lh,3.2*lh,lc)*(1.-smoothstep(.28,.60,length(k-ks)));
       diffuseColor.rgb=mix(c,hc*(.8+.25*smoothstep(0.,.5,lc)),box*skinny);}`:''}
      ${o.edge&&!dark?`{vec3 hc=hfHairC*hfVC;float br=diffuseColor.b/max(diffuseColor.r,.02)*hc.r/max(hc.b,.01),hx=abs(hfP.x-(${F(o.D.cx)}));     // skin left on the old side hair takes the hair's colour
       float k=${cls==='vanguard'?'smoothstep(1.03,1.13,br)':'smoothstep(.88,.76,br)'}*step(.030,hx)*step(hx,.085)*step(hfP.y,.095)*smoothstep(${F(o.D.ez+.004)},${F(o.D.ez-.006)},hfP.z)*step(${F(o.D.bot-.004)},hfP.z);
       diffuseColor.rgb=mix(diffuseColor.rgb,hc*clamp(dot(diffuseColor.rgb,vec3(.45)),.35,1.),k);}`:''}
      ${cls==='vanguard'?`if(abs(hfP.x-(${F(o.D.cx)}))<.050&&hfP.y<.040&&hfP.z<${F(o.D.mz-.018)}&&hfP.z>${F(o.D.bot-.004)})discard;`:''}
      ${LOCKS[cls]?`{float hx=abs(hfP.x-(${F(o.D.cx)}));if(hfP.y<.034&&(hx<.053&&hfP.z<${F(o.D.ez+(LOCKS[cls]?.line||0))}+.05*max(hx-.03,0.)${o.edge?`+clamp((${F(o.faceY(0,o.D.ez+.02)-.004)}-hfP.y)*1.05,0.,.034)`:''}||${cls==='vanguard'?'hx>.037&&':''}hx<${cls==='arcanist'?'.061':'.057'}&&hfP.z<${F(o.D.ez+(cls==='vanguard'?.006:0))})&&hfP.z>${F(o.D.mz-.022)})discard;}`:''}
      hW=smoothstep(.35,.8,vHair);
      { // strands fall from the crown, so they follow the angle round the head
        vec2 h=vec2(hfP.x-(${F(o.D.cx)}),hfP.y-.045);float rr=max(length(h),.02),an=atan(h.x,-h.y),s=an*.085+.0035*sin(hfP.z*38.+an*5.)+.0012*sin(hfP.z*95.+an*11.);
        vec2 dx=dFdx(hfP.xy),dy=dFdy(hfP.xy);float w=.085*(abs(dx.x*h.y-dx.y*h.x)+abs(dy.x*h.y-dy.y*h.x))/(rr*rr);
        float lock=hBand(s,hfP.z,150.,9.,w),mid=hBand(s+3.1,hfP.z,430.,14.,w);hFine=hBand(s+7.7,hfP.z,1250.,22.,w);
        hSt=lock*.40+mid*.36+hFine*.24;
        vec3 c=diffuseColor.rgb;float l=dot(c,vec3(.3,.55,.15));
        float tip=smoothstep(${F(o.D.ez+.10)},${F(o.D.bot-.02)},hfP.z);
        c*=${o.edge?'mix(.84,1.12,smoothstep(.40,.60,lock*.75+mid*.25))':'mix(.60,1.34,smoothstep(.18,.82,hSt))'};                                             // light and dark strands
        c=mix(vec3(l),c,1.0+.14*(1.-hSt));                                                   // the dark ones keep more colour
        c*=mix(.93,1.05,tip);
        diffuseColor.rgb=mix(diffuseColor.rgb,max(c,0.),hW);
      }
      #include <roughnessmap_fragment>`)
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n {vec3 hn=normalize(vHN+vec3(1e-6));if(dot(hn,normal)<0.)hn=-hn;normal=normalize(mix(normal,hn,'+(o.edge?'.88':'.6')+'*hW));}')
      .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n metalnessFactor=mix(metalnessFactor,0.,hW);roughnessFactor=mix(roughnessFactor,1.,hW);')
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      if(hW>.01){ // the sheen runs across the strands in soft broken bands, as on real hair, instead of a plastic glint
        reflectedLight.directSpecular*=1.-.9*hW;reflectedLight.indirectSpecular*=1.-.6*hW;
        vec3 T=normalize(vHT+vec3(1e-6)),Nn=normalize(vHN+vec3(1e-6)),V=geometry.viewDir,hv=vec3(0.),L,tint=mix(diffuseColor.rgb*3.,vec3(1.),${dark?'.12':'.45'});float sh=(hSt-.5)*.36,a1,a2,nl;
        if(dot(Nn,V)<0.)Nn=-Nn;
        vec3 T1=normalize(T+Nn*(sh-.06)),T2=normalize(T+Nn*(sh+.12));
        #if NUM_DIR_LIGHTS > 0
        #pragma unroll_loop_start
        for(int i=0;i<NUM_DIR_LIGHTS;i++){
          L=normalize(directionalLights[i].direction+V);nl=clamp(dot(Nn,directionalLights[i].direction)*.8+.2,0.,1.);
          a1=dot(T1,L);a2=dot(T2,L);
          hv+=directionalLights[i].color*nl*(pow(max(1.-a1*a1,0.),70.)*.13*tint+pow(max(1.-a2*a2,0.),16.)*.20*diffuseColor.rgb*2.2)*(.35+1.3*hFine);
        }
        #pragma unroll_loop_end
        #endif
        ${o.edge?HAIRCEL('Nn','hSt','hW')+`{ hv*=.12;                             // one glossy band round the crown, broken up strand by strand
          vec2 h=vec2(hfP.x-(${F(o.D.cx)}),hfP.y-.045);float an=atan(h.x,-h.y),n1=hNoise(vec2(an*9.,3.)),n2=hNoise(vec2(an*30.,9.)),
            zb=${F(o.D.ez+.082)}+.008*cos(an)+.010*(n1-.5),wd=.0015+.010*smoothstep(.25,.85,n1*.6+n2*.4),bd=smoothstep(wd,wd*.35,abs(hfP.z-zb)),
            fc=smoothstep(.40,.85,dot(Nn,V))*smoothstep(.30,.55,hNoise(vec2(an*5.+4.,1.)));
          reflectedLight.indirectDiffuse+=hW*bd*fc*(hfHairC*hfVC*${dark?'1.3':'.42'}+vec3(${dark?'.016,.010,.012':'.06,.06,.07'}))*(.35+.65*hLit)*HOLD;}`:''}
        reflectedLight.directSpecular+=hv*hW;
        ${PAINTED(`{ // painted world: two bands of shine, crown and lengths, that slide as the camera moves and fray strand by strand
          vec2 h=vec2(hfP.x-(${F(o.D.cx)}),hfP.y-.045);float an=atan(h.x,-h.y),n1=hNoise(vec2(an*6.,3.)),n2=hNoise(vec2(an*22.,9.)),n3=hNoise(vec2(an*60.,5.)),
            cu=dot(V,viewMatrix[1].xyz),wd=.013+.016*n1+.013*(n3-.5),z1=${F(o.D.ez+.080)}+.034*cu+.012*(n1-.5)+.016*(n2-.5),z2=${F(o.D.ez-.150)}+.060*cu+.060*(n1-.5)+.040*(n2-.5),
            b1=smoothstep(wd,wd*.40,abs(hfP.z-z1)),b2=smoothstep(wd*2.1,wd*.5,abs(hfP.z-z2))*.80,fc=smoothstep(.42,.86,dot(Nn,V));
          vec3 hc=diffuseColor.rgb;
          reflectedLight.indirectDiffuse+=hW*(b1+b2)*fc*(hc*${dark?'1.5':'.50'}+vec3(${dark?'.022,.015,.014':'.11,.11,.115'}))*(.55+.45*hLit);
          float ed=smoothstep(.55,.78,1.-abs(dot(Nn,V)));reflectedLight.indirectDiffuse+=hW*ed*(hc*.55+.035)*(.35+.65*hLit);
          reflectedLight.indirectDiffuse+=hW*hc*vec3(.20,.17,.18)*smoothstep(${F(o.D.ez-.05)},${F(o.D.ez-.42)},hfP.z);
        }`)}
      }`);};
    m.customProgramCacheKey=()=>key()+'|v5hair'+cls+(o.edge?'b':'');m.needsUpdate=true;};
  if(!f.bare)[].concat(mesh.material).forEach(f.dress4);
  f.pose=e=>{U.fA.value.set(e.bl??e.b??0,e.br??e.b??0,e.sq||0,e.open||0);U.fB.value.set(e.smile||0,e.frown||0,e.wide||0,e.round||0);U.fC.value.set(e.up||0,e.inn||0,e.smirk||0,e.puff||0);U.fD.value.set(e.x||0,e.y||0,e.blush||0,e.tear||0);};
  return f;}};
// Films: the face data travels with the film's other files, then follows the same expression tracks as the older face.
let faces4=null;const loading={};
// one small file per heroine: nobody waits for the other three. Answers with all the faces that are in so far.
CR_FACE4.load=cls=>{const k=CR_FACE4.build6?cls:'all';return loading[k]||(loading[k]=fetch(CR_FACE4.build6?'assets/models/heroes/hero_face6_'+cls+'.json?v=1':'assets/models/heroes/hero_faces4.json?v=5').then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json();}).then(d=>{if(faces4)Object.assign(faces4.faces,d.faces);else faces4=d;return faces4;}).catch(e=>{delete loading[k];console.warn('[face4]',e);return null;}));};
CR_FACE4.wear=(model,f,cls,fill=1)=>{const it=CR_FACE4.wearSteps(model,f,cls,fill);let r;while(!(r=it.next()).done);return r.value;};
// The same work in slices of a few milliseconds, for a film that is prepared while the player is still fighting.
CR_FACE4.wearSteps=function*(model,f,cls,fill=1){
  if(!faces4?.faces?.[cls]||!STYLE[cls])return false;
  try{yield* CR_FACE4.steps({scene:model},f,cls,faces4);}catch(e){console.warn('[face4]',e);return false;}
  const u=f.uniforms;f.uniforms4.fFill.value=fill;
  f.mesh4.onBeforeRender=()=>{const a=u.hfA.value,b=u.hfB.value,w=u.hfBrow.value,g=u.fmAim.value;
    f.pose({br:a.x,bl:a.y,sq:a.z,open:a.w*.75,smile:b.x,frown:Math.min(1,b.y*1.7),wide:b.z,round:b.w,up:w.x,inn:Math.max(-1,Math.min(1,w.y)),x:g.x,y:g.y-.11,tear:Math.max(0,w.y-.6)*1.2});};
  return true;};
})();
