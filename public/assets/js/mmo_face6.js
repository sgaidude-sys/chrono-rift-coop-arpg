// Heroine face, version 6: real anatomy. One adult head is bent to each heroine's own eye line, mouth, neck and hair, then
// given her own bones (tools: sculpt6.py, Blender). The features are still drawn on the skin, so every expression, blink,
// glance and speech shape of version 4 works unchanged. Off (version 4 shows) when the new look is off.
(function(){
'use strict';
const F4=window.CR_FACE4;if(!F4)return;
const Q=new URLSearchParams(location.search),K=window.CR_PBR;
if(K?!K.on:(Q.get('pbr')==='0'||Q.get('fx')==='low'||!!(window.matchMedia&&matchMedia('(pointer: coarse)').matches)))return;
const STYLE={ // metres. eye: x, half width, upper, lower, tilt; iris rx, ry; lash; wing; brow: height, thick, tilt, length; mouth: half width, corner; lips: upper, lower, fullness
 vanguard:{eye:[.0320,.0170,.0088,.0048,.09],iris:[.0088,.0100],lash:[.0017,.0030],brow:[.0160,.0021,.03,.0190],mouth:[.0186,.95],lips:[.0063,.0080,.90],mid:[.86,.55,.20],dark:[.36,.16,.05],glow:[1,.80,.42],lashC:[.17,.09,.07],browC:[.52,.37,.23],lip:[.82,.52,.53],lid:.09,nose:[.0044,.0050]},
 arcanist:{eye:[.0320,.0174,.0085,.0044,.15],iris:[.0088,.0099],lash:[.0017,.0044],brow:[.0158,.0018,.07,.0192],mouth:[.0174,.9],lips:[.0060,.0076,.85],mid:[.56,.33,.86],dark:[.20,.08,.40],glow:[.86,.68,1],lashC:[.15,.10,.22],browC:[.46,.40,.57],lip:[.79,.49,.56],lid:.14,nose:[.0044,.0050]},
 berserker:{eye:[.0318,.0172,.0081,.0043,.17],iris:[.0085,.0095],lash:[.0020,.0044],brow:[.0142,.0026,-.10,.0196],mouth:[.0190,1],lips:[.0061,.0076,.85],mid:[.90,.47,.13],dark:[.40,.12,.04],glow:[1,.72,.30],lashC:[.11,.05,.05],browC:[.30,.15,.12],lip:[.76,.44,.44],lid:.13,nose:[.0044,.0050]},
 ranger:{eye:[.0314,.0168,.0085,.0044,.09],iris:[.0086,.0098],lash:[.0017,.0032],brow:[.0148,.0021,.02,.0186],mouth:[.0180,1.05],lips:[.0058,.0073,.85],mid:[.28,.64,.42],dark:[.05,.25,.16],glow:[.70,.95,.55],lashC:[.13,.08,.06],browC:[.34,.24,.17],tone:[1.03,.955,.95],lip:[.79,.50,.50],lid:.10,nose:[.0044,.0050]}
};
// Two more locks a side, where the skull now turns away and the cut ends of the old fringe would show. Same units as LOCKS.
const TEMPLE=[[-44,72,-49,-4,9,-4],[-49,68,-53,-20,8.5,-5],[44,72,49,-4,9,4],[49,68,53,-20,8.5,5]];
for(const c in STYLE)F4.LOCKS[c].f.push(...TEMPLE);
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
  return f*(max(a*sst(-.0014,.0002,y-top)*.0036,b*sst(-.0014,.0002,bot-y)*.0047)*(1.-.18*sm-.40*ro));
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
  float yu=hu*pow(tu,.66)+lift-.0010*ss(-.55,-1.,xn);
  yu-=mad*.0030*ss(.35,-.9,xn)*sqrt(t);yu-=sad*.0020*ss(-.2,.95,xn)*sqrt(t);                  // angry: inner lid presses down; sad: outer lid falls
  float kl=xn-.18*t,tl=max(0.,1.-kl*kl);
  float yl=-hl*pow(tl,.86)+lift*.9-.0010*ss(-.55,-1.,xn),low=yl+(yu-yl)*(.30*fA.z+.16*joy)+.0010*fA.z*t;     // squint
  float close=clamp(lid+sL,0.,1.);
  float shutY=mix(-hl*.55-.0016*t,.0040*t-.0020,joy)+lift*.7;                                // closed: a soft lower arc, or a happy upward one
  float up=mix(yu,shutY,close),dn=mix(low,shutY,close*close);
  return vec4(up,dn,yu+hu*.30*pow(t,.45)-close*.0016+.0003,t);
}
// Height of the skin around and inside the eye (metres, towards the viewer), from the same curves the lids are drawn with.
float lidH(vec2 p){
  float side=p.x<0.?-1.:1.,lid=p.x<0.?fA.y:fA.x;vec2 q=vec2(p.x*side-sE.x,p.y-fG.x);
  if(abs(q.x)>.030||q.y>.026||q.y<-.022)return 0.;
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
  if(abs(q.x)>.032||abs(q.y)>.030)return col;
  float a=sE.y,hu=sE.z,xn=q.x/a,close=clamp(lid+sL,0.,1.),sad=max(fC.y,0.),mad=max(-fC.y,0.),joy=fB.x*fA.z,tilt=sT-.14*sad+.10*mad,lift=tilt*q.x;
  vec4 L=lids(q,lid);float up=L.x,dn=L.y,ycr=L.z,t=L.w,open=ss(.0003,.0014,up-dn);
  float in0=aa(max(q.y-up,dn-q.y))*aa(abs(xn)-.985)*open,E=ss(1.25,.75,abs(xn));
  // lids and sockets: thin skin, a little warmer and darker, falling away beside the bridge and under the brow
  col*=1.-vec3(.07,.15,.13)*ss(-.0004,.0010,q.y-up)*ss(ycr+.0012,ycr-.0010,q.y)*E;
  col*=1.-vec3(.24,.36,.34)*exp(-pow((q.y-ycr)/.00075,2.))*ss(1.10,.70,abs(xn))*ss(-1.0,-.1,xn);
  col*=1.-vec3(.05,.10,.095)*exp(-pow((q.x+a*.98)/.0050,2.)-pow((q.y-.0056)/.0080,2.));
  col*=1.-vec3(.06,.11,.10)*exp(-pow((q.x-a*.20)/.0140,2.)-pow((q.y-ycr-.0016)/.0028,2.));
  col*=1.-vec3(.035,.075,.055)*exp(-pow((q.x+a*.22)/.0110,2.)-pow((q.y-dn+.0058)/.0026,2.));     // and a trace of it under the eye
  col=mix(col,cSkin*vec3(1.0,.74,.69),.60*ss(-.0002,.0002,dn-q.y)*ss(.0010,.0004,dn-q.y)*sqrt(t)*(1.-close));   // the wet rim of the lower lid
  col*=1.-vec3(.09,.16,.15)*exp(-pow((dn-q.y-.0016)/.0009,2.))*sqrt(t)*ss(-1.,.2,xn);
  if(in0>0.){
    vec3 w=vec3(.74,.705,.70);
    w=mix(w,vec3(.72,.45,.42),ss(.66,1.,abs(xn))*.7);w*=1.-vec3(.42,.45,.44)*ss(.25,1.,abs(xn));w*=1.-vec3(.18,.20,.18)*ss(.0022,.0,q.y-dn);   // the ball curves away into the corners
    vec2 c=vec2(-.0010+fD.x*.0058*side,.0016+fD.y*.0046+lift*.3);
    vec2 d=(q-fPar*vec2(side,1.)-c)/vec2(sF.x,sF.y)/(1.-.07*fC.x-.03*fA.w);
    float e=length(d),g=clamp(.5-d.y*.5,0.,1.),iw=ss(1.05,.93,e);
    float an=atan(d.y,d.x),fi=sin(an*31.+sin(an*9.)*1.7)*.5+.5,f2=sin(an*57.+e*5.)*.5+.5;
    vec3 i=mix(cDark*1.25,cMid,ss(.22,.92,g));
    i=mix(i,cGlow,ss(.62,1.05,g)*.45*ss(.95,.6,e));
    i*=1.+(.34*fi+.18*f2-.26)*ss(.36,.55,e)*ss(.98,.80,e);                                    // fibres
    i*=1.-.45*ss(.35,-.75,g*2.-1.);i=mix(i,mix(cMid,cGlow,.5)*.9,ss(.58,.42,e)*ss(.30,.40,e)*.5);                           // the lighter ring round the pupil
    i=mix(i,cDark*.36,ss(.76,.98,e));                                                         // limbus
    i=mix(i,vec3(.010,.008,.012),ss(.375,.32,e));
    w=mix(w,i,iw);
    w*=1.-vec3(.74,.72,.68)*ss(up-.0058,up-.0002,q.y);                                        // the lid's shadow on the eyeball
    vec2 h=q-fPar*.4*vec2(side,1.)-c;h.x*=side;                                               // one window of light and a faint reply, the same side in both eyes
    float k1=ss(1.10,.72,length((h-vec2(-.0029,.0031))/vec2(.0016,.0019))),k2=ss(1.2,.5,length((h-vec2(.0032,-.0036))/vec2(.0011,.0010)));
    fGlint+=in0*(1.-close)*(k1*vec3(.85)+k2*vec3(.16)+ss(.60,.95,g)*ss(1.,.70,e)*.10*cGlow*iw);
    fGlint+=in0*ss(.0009,.0002,abs(q.y-dn-.0006))*t*(.26+fD.w*.9)*vec3(.55);                  // tear line
    col=mix(col,w,in0);fSelf+=in0*iw*i*.12;fWet=max(fWet,in0);
  }
  // upper lash: a fine tapered line, thickest over the outer third, with single lashes sweeping out of it
  float th=sF.z*mix(.40,1.18,ss(-1.,.70,xn))*(1.-.15*close),over=up+th*.30;
  float lash=aa(abs(q.y-over)-th*.52*ss(-1.03,-.45,xn)*ss(1.10,.92,xn))*aa(abs(xn)-1.02);
  vec2 cor=vec2(a*.90,tilt*a*.90+mix(hu*.30,-hu*.12,close));vec2 wv=q-cor;float wl=sF.w*(1.-.3*close),wd=clamp(wv.x/wl,0.,1.);
  float wing=aa(abs(wv.y-(-.16+.52*wd-.25*sad-.10*close)*wv.x)-th*.50*pow(1.-wd,.9))*step(0.,wv.x)*aa(wv.x-wl);
  float smudge=ss(.0024,.0,abs(q.y-over)-th*.45)*ss(-1.0,-.1,xn)*ss(1.12,.85,xn);
  col*=1.-vec3(.24,.32,.32)*smudge*(1.-in0*.6);
  col=mix(col,cLash*.42,max(lash,wing));
  float ll=ss(.0007,.0001,abs(q.y-dn+.0002))*ss(-.2,.75,xn)*ss(1.02,.90,abs(xn))*(1.-close);
  col=mix(col,mix(cLash,cSkin,.25),ll*.60);
  // brow: short hairs that lean outward, soft at the root end, bending with the feeling
  float bl=sB.w,bx=(q.x+.0010)/bl;
  float by=sB.x+.0050*fC.x-.0022*mad+.0002*joy+sB.z*q.x+.0026*(1.-(bx-.25)*(bx-.25));
  by+=-.0046*mad*ss(.75,-1.,bx)+.0050*sad*ss(.45,-1.,bx)-.0016*sad*ss(-.2,1.,bx)+.0014*mad*ss(0.,1.,bx);
  float bt=sB.y*mix(1.12,.34,ss(-.4,1.,bx))*ss(1.04,.80,-bx),bv=q.y-by;
  float hs=fNo(vec2(q.x*1500.-bv*1500.,(bv+q.x*.35)*260.)),bw=ss(bt*1.35+.0004,bt*.35,abs(bv)+(hs-.5)*.0009)*ss(1.04,.80,bx)*ss(-1.06,-.62,bx);
  col=mix(col,cBrow*cSkin*(.62+.45*hs),bw*.86);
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
  float u=sP.x*pow(t,.80)*(1.-.28*abs(sm))-.0019*exp(-xn*xn*34.),l=sP.y*pow(t,.72)*(1.-.20*sm);
  float upL=ss(.0006,-.0012,y-top-u)*ss(.0,-.0004,top-y)*step(abs(xn),1.),loL=ss(.0008,-.0018,bot-l-y)*ss(.0,-.0005,y-bot)*step(abs(xn),1.);
  float grain=.94+.12*fNo(vec2(x*1500.,y*160.));                                              // fine upright lines
  col=mix(col,cLip*cSkin*mix(.92,.74,ss(-.001,.004,y-top))*grain,upL*ss(1.,.72,abs(xn))*.86);
  col=mix(col,cLip*cSkin*mix(.86,1.12,ss(.0,.0040,bot-y)*ss(.0095,.0050,bot-y))*grain,loL*ss(1.,.70,abs(xn))*.80);
  fLipW=max(upL*.7,loL)*ss(1.,.7,abs(xn));
  col*=1.-vec3(.10,.15,.15)*exp(-pow(x/(w*.60),2.)-pow((y-bot+l+.0016)/.0016,2.));               // under the lower lip
  if(inside>0.){
    float v=clamp((top-y)/max(h,.0005),0.,1.);
    vec3 c=mix(vec3(.26,.050,.055),vec3(.060,.010,.014),ss(.05,.6,v));
    float tw=ss(.0002,-.0004,(top-y)-min(.0030,h*.36)-.0004*t)*ss(.94,.80,abs(xn))*(1.-ro);
    c=mix(c,vec3(.66,.59,.55)*(1.-.35*ss(.3,.95,abs(xn)))*(1.-.30*ss(.0012,.0,top-y)),tw*ss(.0025,.005,h));
    float tg=length(vec2(x/(w*.60),(y-bot-h*.06)/(h*.36+.0002)));
    c=mix(c,vec3(.58,.21,.21),ss(1.1,.70,tg)*.85);
    col=mix(col,c,inside);fLipW*=1.-inside;
  }
  // the lip line: darkest at the corners, soft in the middle
  float ln=(.00036+.00028*ss(.35,.95,abs(xn))*(1.+.3*sm+.5*fr))*(1.-ss(.70,.97,abs(xn)));
  float line=ss(ln+.00035,ln*.4,abs(y-mid))*aa(abs(xn)-1.)*(1.-ss(.0012,.003,h));
  col=mix(col,cLip*cSkin*vec3(.26,.17,.18),line*mix(.80,1.,ss(.2,.9,abs(xn))));
  float dim=exp(-pow((abs(x)-w-.0008)/.0012,2.)-pow((y-corner*.65)/.0020,2.));
  col*=1.-vec3(.16,.24,.24)*dim*(.55+.45*min(1.,sm+.7*fr+wi*.4));
  if(h>.001){float edge=ss(.0008,.0,abs(max(y-top,bot-y)))*aa(abs(xn)-1.)*ss(.001,.003,h);col=mix(col,cLip*cSkin*vec3(.42,.24,.24),edge*.65);}
  return col;
}
`;
const cl=v=>v<0?0:v>1?1:v;
F4.build6=function(cls,J,U){
  const D=J.faces[cls],N0=D.n,S=STYLE[cls],raw=Uint8Array.from(atob(D.d),c=>c.charCodeAt(0)),q=new Uint16Array(raw.buffer),nv=J.nv,nu=J.nu,half=(nu+1)/2,n=nu*nv,mid=half-1;
  const pos=new Float32Array(n*3),rest=new Float32Array(n*3),fl=new Float32Array(n),und=new Float32Array(n),ix=[];
  for(let k=0,i=0;k<3;k++)for(let a=0;a<nv;a++){let v=0;for(let c=0;c<half;c++,i++){v=(v+q[i])&65535;const p=D.lo[k]+v/65535*(D.hi[k]-D.lo[k]),r=(a*nu+mid+c)*3+k,l=(a*nu+mid-c)*3+k;rest[r]=p;rest[l]=k?p:-p;}}
  for(let i=0;i<n;i++)pos.set([rest[i*3]+D.cx,rest[i*3+2],-rest[i*3+1]],i*3);
  // the drawing plane: straight from the front, then wrapping round the sides so nothing smears
  for(let a=0;a<nv;a++)for(const d of [-1,1]){let s=0;for(let c=1;c<half;c++){const i=(a*nu+mid+c*d)*3,k=i-d*3,dx=Math.abs(rest[i])-Math.abs(rest[k]),L=Math.hypot(dx,rest[i+1]-rest[k+1],rest[i+2]-rest[k+2]);s+=Math.max(L*.62,dx)-dx;fl[a*nu+mid+c*d]=s*d;}}
  for(let a=0;a<nv-1;a++)for(let c=0;c<nu-1;c++){const i=a*nu+c;ix.push(i,i+nu,i+1,i+1,i+nu,i+nu+1);}
  const G=new THREE.BufferGeometry(),A=(k,v,s)=>G.setAttribute(k,new THREE.BufferAttribute(v,s));A('position',pos,3);A('fRest',rest,3);A('fSide',fl,1);G.setIndex(ix);G.computeVertexNormals();
  const N=G.attributes.normal.array;let chin=0;while(chin<nv-1&&rest[(chin*nu+mid)*3+2]>N0.bot+.0012)chin++;
  for(let i=0;i<n;i++){const a=Math.floor(i/nu),z=rest[i*3+2];und[i]=Math.max(cl((-N[i*3+1]-.22)/.65),a>chin?cl(1-(N0.bot-.004-z)/.030)*.9:0);}          // shade under the jaw, easing down the neck
  A('fUnd',und,1);
  const lin=c=>new THREE.Color(...c).convertSRGBToLinear(),V4=(...a)=>new THREE.Vector4(...a),H=F4.STYLE[cls].hair,val=o=>{const r={};for(const k in o)r[k]={value:o[k]};return r;};
  Object.assign(U,val({fG:new THREE.Vector3(D.ez,N0.mz,N0.bot),fO:D.bot,sE:V4(...S.eye),sT:S.eye[4],sF:V4(...S.iris,...S.lash),sB:V4(...S.brow),sM:V4(S.mouth[0],S.mouth[1],N0.nz,0),sP:new THREE.Vector3(...S.lips),sN:new THREE.Vector2(...S.nose),sL:S.lid,
    sV:{vanguard:.55,arcanist:.7,berserker:.9,ranger:.9}[cls],sH:new THREE.Vector3(.0405,.006,0),cMid:lin(S.mid),cDark:lin(S.dark),cGlow:lin(S.glow),cLash:lin(S.lashC),cBrow:lin(S.browC),cLip:lin(S.lip)}));
  const m=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.62,metalness:0,transparent:true});m.extensions={derivatives:true};
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);
    s.vertexShader=VERT+s.vertexShader.replace('#include <beginnormal_vertex>',`
      vec3 fq=fRest,fd=fMove(fq),n0=toB(normal),tx=normalize(cross(n0,vec3(0.,0.,1.))+vec3(1e-6,0.,0.)),tz=cross(tx,n0);
      vec3 e1=fMove(fq+tx*.0005)-fd,e2=fMove(fq+tz*.0005)-fd;vec3 nn=normalize(cross(e1,e2));if(dot(nn,n0)<0.)nn=-nn;
      vec3 objectNormal=toG(nn);`).replace('#include <begin_vertex>','vec3 transformed=position+toG(fd-fq);fP=fRest;fS=fSide;fJ=fUnd;');
    s.fragmentShader=FRAG+s.fragmentShader.replace('#include <color_fragment>',`
      vec2 fp=vec2(fP.x+fS,fP.z);vec3 sk=cSkin;
      {vec3 V=normalize(vViewPosition),Ng=normalize(vNormal),a1=dFdx(-vViewPosition),b1=dFdy(-vViewPosition),r1=cross(b1,Ng),r2=cross(Ng,a1);float dt=dot(a1,r1);
       if(abs(dt)>1e-16){vec2 o=(dot(V,r1)*dFdx(fp)+dot(V,r2)*dFdy(fp))/dt/max(dot(V,Ng),.35)*.0021;float l=length(o);fPar=-o*min(1.,.0030/max(l,1e-6));}}
      float ax=abs(fp.x);vec2 nq=vec2(fp.x,fp.y-sM.z);
      // blood under the skin: cheeks, nose, chin and lids warmer, forehead and jaw paler, all of it uneven
      float mott=fNo(fp*170.+7.)*.6+fNo(fp*420.)*.4-.5,cheek=exp(-pow((ax-.031)/.0135,2.)-pow((fp.y-fG.x+.0230)/.0095,2.));
      sk*=1.+vec3(.020,-.030,-.035)*mott;
      sk*=1.-vec3(.02,.17,.155)*cheek*(1.0+1.5*fD.z)*(1.+.8*mott);
      sk*=1.-vec3(.02,.10,.095)*exp(-pow(fp.x/.0085,2.)-pow(nq.y/.0065,2.));
      sk*=1.-vec3(.01,.055,.05)*exp(-pow(fp.x/.012,2.)-pow((fp.y-fG.z-.009)/.007,2.));
      // a little painted form, so pale skin keeps its shape in flat light
      float hollow=exp(-pow((ax-.040+.16*(fG.x-.032-fp.y))/.0115,2.)-pow((fp.y-fG.x+.040)/.0105,2.));
      sk*=1.-sV*vec3(.13,.21,.215)*clamp(hollow*.55+ss(.040,.058,ax)*.75,0.,1.);
      sk*=1.-vec3(.42,.52,.50)*exp(-pow((ax-sN.x)/.0019,2.)-pow((nq.y+sN.y-.16*(ax-sN.x))/.00115,2.));    // nostrils
      sk=eyeDraw(sk,fp,1.,fA.x);sk=eyeDraw(sk,fp,-1.,fA.y);sk=mouthDraw(sk,fp);
      diffuseColor.rgb=sk;
      // The hairline: overlapping points of the fringe, instead of the edge of the surface.
      float hx=fp.x+.004*sin(fp.x*61.),c1=abs(fract(hx/.021+.37)-.5)*2.,c2=abs(fract(hx/.0135+.11)-.5)*2.;
      float hl=fG.x+sH.x-sH.y*max(pow(c1,1.5),.72*pow(c2,1.7))-.10*max(ax-.036,0.);
      float hair=aa(fp.y-hl);
      diffuseColor.rgb*=1.-.34*ss(.0050,.0,hl-fp.y);                                          // contact shade under the fringe
      diffuseColor.a*=hair*mix(1.,ss(fO-.0115,fO-.0025,fP.z),ss(.016,.026,fP.y));              // the new neck melts into the old one
      if(diffuseColor.a<.01)discard;`)
     .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      {float un=exp(-pow(fP.x/.0125,4.)-pow((fP.z-sM.z+.0065)/.0042,2.));vec3 fw=normalize(vViewPosition);      // light bounced up under the nose: it never goes black
       normal=normalize(mix(normal,fw,.52*un));}
      {vec2 q0=vec2(fP.x+fS,fP.z);const float ep=.00020;
       vec2 gr=vec2(lidH(q0+vec2(ep,0.))-lidH(q0-vec2(ep,0.)),lidH(q0+vec2(0.,ep))-lidH(q0-vec2(0.,ep)))/(2.*ep);
       gr*=min(1.,1.1/max(length(gr),1e-4));
       {float px=max(length(dFdx(q0)),length(dFdy(q0))),k=ss(.00045,.00012,px)*(1.-fWet);          // pores, only when the face fills the screen
        if(k>0.){vec2 g0=q0*2600.;float h0=fNo(g0);gr+=k*.055*vec2(fNo(g0+vec2(.35,0.))-h0,fNo(g0+vec2(0.,.35))-h0)/.35*(1.+2.*fLipW);}}
       vec3 sX=dFdx(-vViewPosition),sY=dFdy(-vViewPosition),r1=cross(sY,normal),r2=cross(normal,sX);float dt=dot(sX,r1);
       vec3 gd=sign(dt)*(dot(gr,dFdx(q0))*r1+dot(gr,dFdy(q0))*r2);
       if(abs(dt)>1e-16)normal=normalize(abs(dt)*normal-gd);}`)
     .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(mix(roughnessFactor,.46,fLipW),.30,fWet);')
     .replace('#include <tonemapping_fragment>',`
      float under=ss(fG.x+.006,fG.x+.030,fP.z),jawU=clamp(fJ,0.,1.);
      gl_FragColor.rgb*=1.-.26*under;                                                          // the fringe shades the forehead
      gl_FragColor.rgb*=1.-vec3(.40,.47,.47)*jawU;
      {// A large soft light over the camera's left shoulder, as a portrait would have. Skin lets red light through where it turns away.
       vec3 Vv=normalize(vViewPosition),Lk=vec3(-.46,.48,.747);float ndl=dot(normal,Lk);
       vec3 d3=clamp((vec3(ndl)+vec3(.72,.54,.50))/vec3(1.72,1.54,1.50),0.,1.);d3*=d3*(1.3-.3*d3);d3=mix(d3,vec3(.80),fWet);
       float hs=max(dot(normal,normalize(Lk+Vv)),0.),fre=.35+.65*pow(1.-max(dot(normal,Vv),0.),2.);
       float sp=pow(hs,22.)*.050*fre+fLipW*pow(hs,60.)*.11;
       gl_FragColor.rgb+=fFill*(1.-.85*jawU)*(1.-.55*under)*(diffuseColor.rgb*(d3*vec3(.225,.180,.165)+vec3(.022,.019,.021))+sp*(1.-fWet)*vec3(1.,.93,.88));}
      gl_FragColor.rgb+=fSelf*.5+fGlint*(.50+.35*fFill);
      #include <tonemapping_fragment>`);};
  m.customProgramCacheKey=()=>'heroface6';
  const o=new THREE.Mesh(G,m);o.name='HeroFace';o.frustumCulled=false;o.castShadow=false;o.receiveShadow=true;o.D=D;o.cls=cls;o.J=J;o.rest=rest;
  const z0=D.bot,zs=(D.ez+.04-D.bot)/23;o.edge=z=>{const t=Math.max(0,Math.min(22.999,(z-z0)/zs)),i=t|0;return D.ew[i]+(D.ew[i+1]-D.ew[i])*(t-i);};
  // depth of the skin at a point seen from the front, for the locks laid over it
  o.faceY=(x,z)=>{let a=0;while(a<chin-1&&rest[((a+1)*nu+mid)*3+2]>z)a++;x=Math.abs(x);
    const at=r=>{let c=mid;while(c<nu-2&&rest[(r*nu+c+1)*3]<x&&rest[(r*nu+c+1)*3+1]<.045)c++;const i=(r*nu+c)*3,w=rest[i+3]-rest[i];return rest[i+1]+(rest[i+4]-rest[i+1])*(w>1e-5?cl((x-rest[i])/w):1);};
    const za=rest[(a*nu+mid)*3+2],zb=rest[((a+1)*nu+mid)*3+2],f=cl((za-z)/((za-zb)||1e-6));return at(a)*(1-f)+at(a+1)*f;};
  return o;
};
})();
