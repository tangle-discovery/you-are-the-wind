// ---------- what the picture is made of ----------
const LIGHTS = 12
const flat = `void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,1.,1.);}`
const common = `
uniform mat4 VP;uniform vec3 cam,F,R;uniform vec4 lens;uniform vec2 size;uniform float time;
uniform vec4 La[${LIGHTS}],Lb[${LIGHTS}];uniform vec3 Lc[${LIGHTS}];uniform int Ln;
uniform sampler2D skyTex,noiseTex;uniform sampler3D noise3;uniform vec3 moon;uniform vec4 flameSky;
vec3 rayOf(vec2 ndc){return normalize(F+R*ndc.x*lens.x+vec3(0,1,0)*(ndc.y*lens.y+lens.z));}
vec3 clouds(vec3 d,float lod){
  float az=atan(dot(d,R0x),dot(d,-R0z)),el=asin(clamp(d.y,-.02,1.));
  vec2 uv=vec2(.5+az/1.92+time*.00035,1.-clamp(el/1.012,0.,1.));uv.x=abs(fract(uv.x*.5)*2.-1.);uv.x=1.-uv.x;
  vec3 c=textureLod(skyTex,uv,lod).rgb;c*=c;float l=dot(c,vec3(.3,.6,.1));
  vec3 night=mix(vec3(.0021,.0032,.0055),vec3(.045,.06,.082),pow(smoothstep(.08,.62,l),1.7));
  night+=vec3(.20,.235,.26)*pow(smoothstep(.40,.86,l),2.);night*=.62;
  float haze=exp(-max(d.y,0.)*15.);night=mix(night,vec3(.0095,.0115,.0145)+.012*smoothstep(.15,.5,l),haze*.75);
  // The flame lights the clouds over it.
  vec3 f=flameSky.xyz-cam;float up=900.-cam.y;vec3 hit=cam+d*(up/max(d.y,.05));float far=length(hit-flameSky.xyz);
  float glow=flameSky.w*(1.-haze)*exp(-length(hit-cam)/7000.);
  night+=vec3(1.,.62,.34)*glow*(.25+1.6*l)*(80000./(far*far+60000.));
  return night;}
`.replace('R0x', 'vec3(.9397,0,-.342)').replace('R0z', 'vec3(.342,0,.9397)')
const near2 = `
vec3 nearest(int i,vec3 p){vec3 a=La[i].xyz,b=Lb[i].xyz-a;float t=clamp(dot(p-a,b)/max(dot(b,b),1e-4),0.,1.);return a+b*t;}`

// A gust where it touches the water or the deck: seconds it starts, lasts, seconds a metre, strength. The same sum as pawAt() in air.js.
const paw = `uniform vec4 Gu[3];uniform vec2 Gt;
float paws(vec3 P){float s=(P.x-Gt.y)*.94-P.z*.342,n=texture(noiseTex,P.xz/170.).r+.5*texture(noiseTex,P.xz/47.).g-.75,g=0.;
for(int i=0;i<3;i++)if(Gu[i].y>0.){float q=(Gt.x+.3-s*Gu[i].z+n*.55-Gu[i].x)/Gu[i].y;g+=Gu[i].w*smoothstep(0.,.2,q)*smoothstep(1.25,.6,q);}return clamp(g,-1.2,1.2)*exp(-P.z*P.z/48400.);}`

const shaders = {
  // Waves: every wave has a whole number of crests across the tile, so the tile repeats without a seam.
  waves: [flat, `uniform vec4 W[44];uniform float tile,grid;out vec4 o;void main(){vec2 p=gl_FragCoord.xy/grid;vec4 s=vec4(0);
for(int i=0;i<44;i++){float a=6.2831853*dot(p,W[i].xy)+W[i].w,c=cos(a),n=sin(a);float k=6.2831853/tile;s.x+=W[i].z*c;s.yz-=W[i].z*n*W[i].xy*k;}
s.w=dot(s.yz,s.yz);o=s;}`],
  sky: [`out vec2 ndc;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);ndc=p*2.-1.;gl_Position=vec4(ndc,1.,1.);}`, common + `in vec2 ndc;out vec4 o;void main(){o=vec4(clouds(rayOf(ndc),0.),1);}`],
  sea: [common + `layout(location=0)in vec2 g;uniform sampler2D w0,w1;uniform float seaY,swell;out vec3 P;
void main(){float hor=-lens.z/lens.y;vec2 n=vec2(g.x*1.25,mix(-1.12,hor-.0004,1.-pow(1.-g.y,1.7)));vec3 d=F+R*n.x*lens.x+vec3(0,1,0)*(n.y*lens.y+lens.z);
float t=min((seaY-cam.y)/min(d.y,-1e-5),9000.);P=cam+d*t;P.y=seaY;float far=length(P-cam),k=exp(-far/330.);
P.y+=swell*k*(textureLod(w0,P.xz/260.,0.).x+.6*textureLod(w0,(mat2(.8,.6,-.6,.8)*P.xz)/610.,0.).x*1.4+textureLod(w1,P.xz/37.,1.).x*exp(-far/200.));
gl_Position=VP*vec4(P,1);}`,
  common + near2 + paw + `in vec3 P;uniform sampler2D w0,w1,mirror;uniform float swell;uniform vec4 wash;out vec4 o;
void main(){vec3 V=normalize(cam-P);float far=length(cam-P);
vec4 a=texture(w0,P.xz/260.),b=texture(w0,(mat2(.8,.6,-.6,.8)*P.xz)/610.),c=texture(w1,P.xz/37.),d=texture(w1,(mat2(.6,-.8,.8,.6)*P.xz)/14.3+.37);
vec2 s=(a.yz+(b.yz*mat2(.8,.6,-.6,.8))*.75)*swell+c.yz+(d.yz*mat2(.6,-.8,.8,.6))*.8;
float var=(a.w-dot(a.yz,a.yz)+(b.w-dot(b.yz,b.yz))*.55)*swell*swell+(c.w-dot(c.yz,c.yz))+(d.w-dot(d.yz,d.yz))*.64+.0011;
// Water pressed flat and torn by the engine's jet
vec2 q=P.xz-wash.xy;float r=length(q),ring=wash.w*exp(-r*r/(wash.z*wash.z));
s+=q/(r+.1)*sin(r*1.1-time*17.)*.22*ring;var+=ring*.05;
// and by a gust that runs over it: a dark, rough patch, with foam drawn out in lines along the wind
float g=paws(P),ag=abs(g),near1=exp(-far/420.);vec2 al2=vec2(dot(P.xz,vec2(.94,-.342)),dot(P.xz,vec2(.342,.94)));
vec4 fine=texture(w1,P.xz/7.3+vec2(-time*1.3*sign(g),0.)),fine2=texture(w1,(mat2(.8,.6,-.6,.8)*P.xz)/3.1+vec2(-time*2.1*sign(g),.3));
s+=(fine.yz*1.1+fine2.yz*.8*near1)*ag;var+=ag*(.010+.022*(1.-near1));
vec3 N=normalize(vec3(-s.x,1.,-s.y));float nv=max(dot(N,V),.03),fres=.02+.98*pow(1.-nv,5.)/(1.+18.*var);
vec3 rf=reflect(-V,N);rf.y=abs(rf.y)+.02;vec3 sky=clouds(normalize(rf),3.5+2.*smoothstep(0.,.05,var));
// What stands on the water, upside down
vec4 cp=VP*vec4(P.x,P.y,P.z,1);vec2 uv=cp.xy/cp.w*.5+.5;vec4 m=vec4(0);
float st=clamp(30./far,.03,.5);for(int i=0;i<5;i++){float k=float(i)/4.;m+=texture(mirror,uv+vec2(s.x*.10,-abs(s.y)*.18-k*.10*(.3+abs(s.y)*4.))*st*2.);}m/=5.;
vec3 col=mix(sky*(1.-.62*min(ag,1.)),m.rgb/max(m.a,.001),clamp(m.a,0.,1.)*.94)*fres;
vec3 deep=vec3(.0016,.0042,.0055),lit=vec3(0);
// Light on the waves: each facet is a small mirror, and the slopes are spread by var
for(int i=0;i<Ln;i++){vec3 L=nearest(i,P)-P;float d2=dot(L,L);L/=sqrt(d2);if(L.y<0.)L.y=-L.y;vec3 H=normalize(L+V);vec2 hs=-H.xz/max(H.y,.02),e=hs-s;
  float v2=var+La[i].w*La[i].w/(d2+1.)*.12;float p=exp(-dot(e,e)/(2.*v2))/(6.283*v2);float fh=.02+.98*pow(1.-max(dot(H,V),0.),5.);
  vec3 E=Lc[i]/(d2+La[i].w*La[i].w);if(Lb[i].w>.5){vec3 m=normalize(vec3(0,9,0)-La[i].xyz);E*=mix(.05,1.,smoothstep(.35,.93,dot(-L,m)));}col+=E*min(fh*p/(4.*max(nv,.09)*pow(max(H.y,.2),4.)),14.);lit+=E*L.y;}
{vec3 H=normalize(moon+V);vec2 e=-H.xz/H.y-s;float v2=var+.002;float p=exp(-dot(e,e)/(2.*v2))/(6.283*v2);col+=vec3(.55,.66,.78)*.07*p*(.02+.98*pow(1.-max(dot(H,V),0.),5.))/(4.*max(nv,.12));}
col+=deep+lit*vec3(.006,.020,.019)*(1.-fres);
// White water
float h=(a.x+b.x*.8)*swell+c.x*.6;vec4 fz=texture(noiseTex,P.xz/23.+time*.004),f2=texture(noiseTex,P.xz/5.7-time*.01);
float foam=smoothstep(.95,2.1,h+(fz.r-.5)*2.2+abs(g)*.35)*smoothstep(.45,.8,f2.g+abs(g)*.15)*.55+ring*smoothstep(.35,.8,fz.g*.6+f2.r*.6+ring*.3)*.9;
float ride=al2.x-sign(g)*time*13.,wv=al2.y+s.x*1.8+(texture(noiseTex,P.xz/41.).b-.5)*9.,ln=texture(noiseTex,vec2(ride/70.,wv/9.)).r*.5+texture(noiseTex,vec2(ride/29.+.3,wv/2.6)).a*.62,brk=texture(noiseTex,vec2(ride/31.,al2.y/21.)+.6).g*.6+texture(noiseTex,P.xz/5.1).a*.4;
foam=max(foam,smoothstep(.70,.88,ln+(brk-.5)*.5+(h-.5)*.09)*smoothstep(.12,.7,ag)*.85);
foam*=exp(-far/1500.);col=mix(col,(mix(lit,vec3(dot(lit,vec3(.3,.55,.15))),.6*min(ag,1.))*(.11+.10*min(ag,1.))+vec3(.006,.0078,.0095)*(1.+1.9*min(ag,1.))),clamp(foam,0.,1.));
float fog=1.-exp(-far/3800.);vec3 hz=clouds(normalize(vec3(-V.x,.004,-V.z)),4.);o=vec4(mix(col,hz,fog),1);}`],
  mesh: [common + `layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in float m;uniform mat4 model;uniform float flip;out vec3 P,N,Q;flat out float mat;
void main(){vec4 w=model*vec4(p,1);P=w.xyz;N=mat3(model)*n;Q=p;mat=m;vec3 q=P;if(flip!=0.)q.y=2.*flip-q.y;gl_Position=VP*vec4(q,1);}`,
  common + near2 + paw + `in vec3 P,N,Q;flat in float mat;uniform vec4 cut;uniform float seaY,scorch,lampOn,redOn,shine;uniform vec3 heat;out vec4 o;
float line(float v,float w){float f=fwidth(v);return smoothstep(w+f,w-f,abs(v))*min(1.,w*2./max(f,1e-4)+.15);}
void main(){int id=int(mat+.5);vec3 n=normalize(N),V=normalize(cam-P);vec3 al=vec3(.3);float ro=.6,me=0.;vec3 em=vec3(0);
if(cut.w>.5){float y=(cut.z>.5?Q.y:Q.y);vec4 t=texture(noiseTex,vec2(atan(Q.z,Q.x)*.5,Q.y*.12));float e=(t.r-.5)*3.4+(t.g-.5)*2.;if(y<cut.x+e||y>cut.y+e)discard;float d=min(abs(y-cut.x-e),abs(y-cut.y-e));em+=vec3(1.,.28,.05)*heat.x*exp(-d*2.6)*1.6;}
if(id==0){float a=atan(Q.z,Q.x);vec4 t=texture(noiseTex,vec2(a*.48,Q.y*.012)),u=texture(noiseTex,vec2(a*1.9,Q.y*.05));
  float soot=smoothstep(30.,6.,Q.y+(t.r-.5)*20.+(u.g-.5)*5.);soot=max(soot,.42*smoothstep(.5,.75,t.b)*smoothstep(39.,20.,Q.y));float tank=smoothstep(19.4,19.6,Q.y)*smoothstep(22.6,22.4,Q.y);
  al=mix(vec3(.74,.74,.72),vec3(.09,.083,.078),soot*.86);al=mix(al,vec3(.10),tank*.8);al*=.9+.2*u.r;al*=1.-.25*line(fract(Q.y/4.35+.5)-.5,.004);ro=mix(.32,.7,soot);}
else if(id==1){al=vec3(.032);ro=.5;}else if(id==2){al=vec3(.36,.31,.27);ro=.35;me=1.;}
else if(id==3){vec2 x=P.xz-heat.yz;if(n.y>.5){x=Q.xz;}vec4 t=texture(noiseTex,x/31.),u=texture(noiseTex,x/6.3);float r=length(x);
  al=vec3(.105,.108,.112)*(.65+.7*u.r);float seam=max(line(fract(x.x/6.5+.5)-.5,.006),line(fract(x.y/6.5+.5)-.5,.006));al*=1.-.5*seam;
  float wear=smoothstep(.72,.42,u.g*.6+t.r*.45),mark=line(r-14.,.55);mark=max(mark,line(r-5.,.28));mark=max(mark,max(line(x.x,.28)*step(5.,abs(x.y)),line(x.y,.28)*step(5.,abs(x.x)))*step(r,20.)*step(9.,r));
  float edge=step(24.4,abs(x.x))*step(abs(x.x),25.3);mark=max(mark,edge*step(.5,fract((x.x+x.y)*.35)));al=mix(al,vec3(.80,.78,.70),mark*max(wear,.45)*step(.5,n.y));
  float burnt=smoothstep(11.,1.,r+(t.g-.5)*13.)*.75+scorch*smoothstep(13.,2.,length(x-heat.yz)+(u.g-.5)*7.)*.6;al*=1.-.8*clamp(burnt,0.,1.);
  float wet=smoothstep(.46,.60,t.b*.7+u.b*.35);ro=mix(.52,.10,wet);al*=mix(1.,.55,wet);if(n.y>.5){float g=paws(P);n=normalize(n+vec3(u.r-.5,0,u.g-.5)*mix(.10,.02,wet));if(abs(g)>.02){vec4 v=texture(noiseTex,vec2(P.x-sign(g)*time*9.,P.z*2.6)/9.),v2=texture(noiseTex,vec2(P.x-sign(g)*time*14.,P.z*3.4)/3.3);
   n=normalize(n+vec3(v.r+v2.r-1.,0.,v.g+v2.g-1.)*.34*abs(g)*(.3+.7*wet));ro=mix(ro,.30,abs(g)*wet*.6);al*=1.-.35*min(abs(g),1.)*smoothstep(.4,.62,v.r);}}}
else if(id==4){vec4 t=texture(noiseTex,vec2(Q.x+Q.z,Q.y)/17.);al=mix(vec3(.055,.06,.07),vec3(.12,.05,.028),smoothstep(.55,.8,t.r)*smoothstep(-1.,-6.,Q.y));ro=.6;}
else if(id==5){al=vec3(.17,.175,.18);ro=.5;}else if(id==6){al=vec3(.5);em=vec3(1.,.93,.8)*26.*lampOn;}
else if(id==7){vec4 t=texture(noiseTex,Q.xy*.12);al=mix(vec3(.55),vec3(.05),smoothstep(.62,.38,t.r+Q.y*.02));ro=.45;}
else if(id==8){al=vec3(.26,.23,.21);ro=.4;me=.7;}else if(id==9){al=vec3(.2,.02,.02);em=vec3(1.,.05,.02)*10.*redOn;}else{al=vec3(.12,.15,.17)*(.8+.25*step(.5,fract((Q.x+Q.z)*1.4)));}
vec3 c=al*(vec3(.0085,.0105,.0135)*(.6+.5*n.y)+vec3(.030,.036,.043)*max(dot(n,moon),0.)*.8);
float nv=max(dot(n,V),.02);vec3 f0=mix(vec3(.04),al,me);
vec3 rf=reflect(-V,n);c+=f0*clouds(normalize(vec3(rf.x,abs(rf.y)+.02,rf.z)),4.)*(1.-ro)*.9+pow(1.-nv,5.)*(1.-ro)*.35*clouds(normalize(vec3(rf.x,abs(rf.y)+.02,rf.z)),4.);
for(int i=0;i<Ln;i++){vec3 L=nearest(i,P)-P;float d2=dot(L,L),d=sqrt(d2);L/=d;float w=La[i].w/(d+La[i].w);float nl=clamp((dot(n,L)+w*.55)/(1.+w*.55),0.,1.);vec3 E=Lc[i]/(d2+La[i].w*La[i].w);if(Lb[i].w>.5){vec3 m=normalize(vec3(0,9,0)-La[i].xyz);E*=mix(.30,1.,smoothstep(.35,.93,dot(-L,m)));}
  vec3 H=normalize(L+V);float a=max(ro*ro+La[i].w/(d*2.+1.)*.5,.02),nh=max(dot(n,H),0.),k=nh*nh*(a*a-1.)+1.;float D=a*a/(3.1416*k*k)*min(1.,ro*ro*ro*ro/(a*a)*6.);
  vec3 fs=f0+(1.-f0)*pow(1.-max(dot(H,V),0.),5.);c+=E*nl*(al*(1.-me)*.318+fs*min(D,40.)*.25/max(nv,.12));}
// The plume wraps the tail of the rocket in its own light.
if(shine>0.&&(id<3||id>6))c+=al*vec3(1.,.55,.24)*shine*exp(-max(Q.y-1.,0.)*.115)*(id==2?1.6:.55);
o=vec4(c+em,1.);float far=length(cam-P);o.rgb=mix(o.rgb,vec3(.0095,.0115,.0145),1.-exp(-far/5200.));}`],
  // Smoke, steam, spray and fire: soft pieces whose light was worked out before (three directions in one picture).
  puff: [common + `layout(location=0)in vec4 a;layout(location=1)in vec4 b;layout(location=2)in vec4 c;layout(location=3)in vec4 d;out vec2 uv,q;flat out vec4 B,C,D_;
void main(){vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1);q=k*2.-1.;float s=sin(b.x),e=cos(b.x);vec2 r=mat2(e,s,-s,e)*q;vec3 p=a.xyz+R*r.x*a.w*(1.+(c.w>9.?c.w-10.:max(c.w-3.5,0.)))+vec3(0,1,0)*r.y*a.w*(c.w>9.?.55:1.);
float t=floor(b.y);uv=(vec2(mod(t,4.),floor(t/4.))+k*.98+.01)/4.;B=b;C=c;D_=vec4(mat3(e,-s,0,s,e,0,0,0,1)*d.xyz,d.w);gl_Position=VP*vec4(p,1);}`,
  `in vec2 uv,q;flat in vec4 B,C,D_;uniform sampler2D puffs,noiseTex;uniform float time;out vec4 o;
vec3 hot(float t){return vec3(1.,.42*t+.12*t*t,.10*t*t*t)*pow(t,2.2);}
void main(){if(C.w>9.){ // spray in the wind: threads drawn out along it, torn at the edges, no outline
  float ax=C.w-9.,fr=B.y*.137;vec2 z=vec2(q.x*ax*.05+fr-time*.12,q.y*.15+q.x*.02*sin(fr*9.)+fr*1.7);float n=texture(noiseTex,z).r*.55+texture(noiseTex,z*vec2(2.3,3.1)+.4).g*.45;
  float A=exp(-(q.x*q.x*3.4+pow(abs(q.y+.15*sin(q.x*3.+fr*7.)),2.)*(q.y>0.?3.:5.5)))*(1.-dot(q,q)*.5>0.?1.:0.)*smoothstep(.40+D_.w,.90+D_.w*.5,n)*B.z*1.15;if(A<.002)discard;float lu=dot(C.rgb,vec3(.3,.55,.15));o=vec4((mix(vec3(lu),C.rgb,.62)*.75+vec3(.0062,.0074,.0092))*A,A*.35);return;}
 vec4 s=texture(puffs,uv);float A=smoothstep(D_.w,min(D_.w+.62,1.02),s.a)*B.z;if(A<.002)discard;vec3 l=D_.xyz;
float r=l.x>0.?s.r:1.-s.r,t=l.y>0.?s.g:1.-s.g,z=l.z>0.?s.b:(1.-s.a)*.8+.1;vec3 w=abs(l);float k=(r*w.x+t*w.y+z*w.z)/max(w.x+w.y+w.z,.01);
vec3 amb=vec3(.0062,.0074,.0092)*(.4+.9*s.g);vec3 al=C.w>.5&&C.w<1.5?vec3(.075,.070,.068):vec3(.82);vec3 c=al*(C.rgb*(k*1.15+.10)+amb);
float h=B.w;if(h>0.){float e=clamp(h*(.35+1.05*(1.-s.b*.55)*s.a)*(.62+.75*s.g),0.,1.5);c+=hot(e)*15.*smoothstep(.05,.5,h);}
o=vec4(c*A,A);}`],
  // Rain and spray drawn as the short lines they leave in the picture, and sparks the same way.
  streak: [common + `layout(location=0)in vec4 a;layout(location=1)in vec4 b;layout(location=2)in vec4 c;out vec4 col;out float side;
void main(){vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1);vec3 p=a.xyz,e=p-b.xyz;vec4 A=VP*vec4(p,1),E=VP*vec4(e,1);vec2 s0=A.xy/A.w*size,s1=E.xy/E.w*size;vec2 d=s0-s1;float l=length(d);d=l>.001?d/l:vec2(0,1);
float w=max(a.w*size.y/(lens.y*A.w),1.3);vec2 n=vec2(-d.y,d.x);vec2 s=mix(s1-d*w*.5,s0+d*w*.5,k.y)+n*(k.x*2.-1.)*w;side=k.x*2.-1.;float thin=a.w*size.y/(lens.y*A.w)/w;
col=vec4(c.rgb*c.a*mix(.0,1.,k.y)*max(thin,.5),1);gl_Position=vec4(s/size*A.w,A.z,A.w);if(A.w<1.)gl_Position=vec4(2,2,2,1);}`,
  `in vec4 col;in float side;out vec4 o;void main(){o=vec4(col.rgb*(1.-side*side),0);}`],
  // The engine's plume: walked through step by step, bent by the wind and spread by what it hits.
  plume: [`uniform vec4 box;out vec2 ndc;void main(){vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1);ndc=mix(box.xy,box.zw,k);gl_Position=vec4(ndc,0,1);}`, common + `in vec2 ndc;uniform vec3 nozzle,axis;uniform vec4 burn;uniform vec4 floorAt;uniform float wideBy;out vec4 o;
void main(){vec3 d=rayOf(ndc);float L=burn.y,th=burn.x;vec3 mid=nozzle+axis*L*.45;float tc=dot(mid-cam,d),rb=L*.62+floorAt.w*13.;float stp=2.*rb/34.;
float j=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))+time*7.13);vec3 sum=vec3(0);vec3 sx=normalize(vec3(-axis.y,axis.x,0.));
float sh=(floorAt.x-nozzle.y)/min(axis.y,-.2);
vec3 b0=(vec3(-26.,-9.,-45.5)-cam)/d,b1=(vec3(26.,-.05,45.5)-cam)/d,m0=min(b0,b1),m1=max(b0,b1);float in0=max(max(m0.x,m0.y),m0.z),stop=in0<min(min(m1.x,m1.y),m1.z)&&floorAt.x<-1.?in0:1e6; // the barge stands before what is behind it
for(int i=0;i<34;i++){float t=tc-rb+(float(i)+j)*stp;vec3 p=cam+d*t;if(p.y<floorAt.x-.05||t<1.||t>stop)continue;vec3 q=p-nozzle;float s=dot(q,axis);
 vec3 e=vec3(0);if(s>-.2&&s<L*1.5){float u=max(s,0.);vec3 c=axis*s+sx*burn.z*u*u*.00034;float r=length(q-c);
  float n=texture(noise3,vec3(q.x,q.z,s*.38-time*31.)*.085).r,n2=texture(noise3,vec3(q.x,q.z,s*.55-time*47.)*.21).g;
  float r0=(.5+.085*u-.0006*u*u+wideBy)*(1.+(n-.5)*1.5*smoothstep(1.5,15.,u)+(n2-.5)*.7*smoothstep(3.,20.,u));float k=r/r0,core=exp(-k*k*1.9),rim=exp(-k*k*.75);
  float ax=smoothstep(-.2,.5,s)*exp(-pow(u/(L*.62),1.7)*1.5);float dia=1.+.8*cos(u*2.5)*exp(-u*.34)*core;float keep=mix(1.,smoothstep(-1.5,1.5,sh-s),floorAt.w);
  e+=(vec3(1.,.80,.56)*core*core*2.4*dia+vec3(1.,.42,.12)*rim*.62*smoothstep(.2,.55,n*.6+n2*.5+core*.4)+vec3(.35,.5,1.)*exp(-k*k*.5)*exp(-u*.9)*.35)*ax*keep;}
 if(floorAt.w>.01){vec3 hit=nozzle+axis*sh;hit.x+=sx.x*burn.z*sh*sh*.00034;vec2 rr=p.xz-hit.xz;float r=length(rr),z=p.y-floorAt.x,a2=atan(rr.y,rr.x);float n=texture(noise3,vec3(rr*.11-rr/(r+.1)*time*2.6,z*.2+time)).r,n2=texture(noise3,vec3(rr*.30-rr/(r+.1)*time*5.,z*.5)).g;
  float thk=.35+.11*r*(.3+n*1.5),ss=(sh+r*1.25)/L;float w=exp(-z/thk)*exp(-ss*ss*2.1)*smoothstep(.0,.9,r+.4);
  e+=mix(vec3(1.,.40,.11),vec3(1.,.78,.5),exp(-r*.16))*w*(.35+1.5*smoothstep(.34,.7,n*.65+n2*.4))*.62*floorAt.w*smoothstep(1.,.55,r/(L*.92))*smoothstep(0.,-1.,(z-5.)/4.);}
 sum+=e*stp;}
o=vec4(sum*th*burn.w,0);}`],
  down: [flat, `uniform sampler2D t;uniform vec2 px;uniform float first;out vec4 o;void main(){vec2 u=gl_FragCoord.xy*px*2.;vec2 h=px;vec3 c=vec3(0);float w=0.;
for(int i=0;i<4;i++){vec2 k=vec2(i&1,i>>1)*2.-1.;vec3 s=min(texture(t,u+k*h).rgb,vec3(60.));float g=first>.5?1./(1.+max(s.r,s.g)*.25):1.;c+=s*g;w+=g;}vec3 m=min(texture(t,u).rgb,vec3(60.));float g=first>.5?1./(1.+max(m.r,m.g)*.25):1.;o=vec4((c+m*g*2.)/(w+g*2.),1);}`],
  lay: [flat, `uniform sampler2D t;uniform vec2 px;out vec4 o;void main(){o=texture(t,gl_FragCoord.xy*px);}`],
  last: [flat, `uniform sampler2D t,b;uniform vec2 px;uniform float ev,time,gain;uniform vec4 hot;uniform vec3 fade;uniform vec4 hand;out vec4 o;
vec3 tone(vec3 c){c=mat3(.842,.0784,.0792,.0423,.8785,.0792,.0423,.0784,.8791)*c;c=clamp((log2(max(c,1e-9))+12.47393)/16.5,0.,1.);vec3 x=c*c,y=x*x;c=15.5*y*x-40.14*y*c+31.96*y-6.868*x*c+.4298*x+.1191*c-.00232;
 float l=dot(c,vec3(.2126,.7152,.0722));c=pow(max(c,0.),vec3(1.42));l=pow(max(l,0.),1.42);c=(l+(c-l)*1.42)*1.12;return max(mat3(1.1969,-.0980,-.0990,-.0529,1.1519,-.0990,-.0529,-.0980,1.1511)*c,0.);}
float hash(vec2 p){p=fract(p*vec2(123.34,345.45)+time);p+=dot(p,p+34.345);return fract(p.x*p.y);}
void main(){vec2 u=gl_FragCoord.xy*px;vec2 q=u;float a=px.y/px.x; // hot air bends what is behind it
 vec2 e=(u-hot.xy)*vec2(px.y/px.x,1);float w=exp(-dot(e,e)/(hot.z*hot.z))*hot.w;q+=vec2(sin(u.y*420.+time*31.)+sin(u.y*190.-time*23.+u.x*90.),cos(u.x*300.+time*19.))*.0009*w;
 vec3 c=texture(t,q).rgb,g=texture(b,q).rgb;c=c*.9+g*gain;c*=ev;vec2 v=(u-.5)*vec2(1.,1.);c*=1.-dot(v,v)*.55;c=tone(c);
 c=pow(c,vec3(1.));c+=(hash(gl_FragCoord.xy)-.5)*.022*(1.-c*.6);c=mix(c,fade,0.);o=vec4(c,1);}`],
}
