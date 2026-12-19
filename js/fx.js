// Всё огненное, дымное и летучее: шейдеры без состояния, считается на видеокарте.
import * as THREE from '../vendor/three.js';
import { rand, pick } from './util.js';

const NOISE = /* glsl */`
float h21(vec2 p){p=mod(floor(p+.5),289.);vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s;}`;

const quad = () => { const g = new THREE.PlaneGeometry(1, 1); g.translate(0, .5, 0); return g; };

export function makeFlame(seed) {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { t: { value: 0 }, life: { value: 0 }, wind: { value: 0 }, seed: { value: seed } },
    vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 vUv;uniform float t,life,wind,seed;${NOISE}
    void main(){
      if(life<=.002)discard;
      vec2 p=vec2((vUv.x-.5)*2.,(vUv.y-.1)/.8);
      float calm=1.-min(abs(wind),1.)*.35;
      float y=p.y/max(life*calm,.05);
      float yy=max(p.y,0.);
      p.x-=wind*yy*yy*1.5+wind*yy*.35;
      p.x-=(fbm(vec2(seed,p.y*1.6-t*2.4))-.47)*.42*yy*(1.+abs(wind)*2.5);
      float w=.30*pow(clamp(y+.03,0.,1.),.5)*pow(clamp(1.-y,0.,1.),.72)*(.6+.4*life)*1.35;
      float d=abs(p.x)/max(w,.001);
      float body=smoothstep(1.,.15,d)*step(-.03,y)*step(y,1.);
      float core=smoothstep(.75,0.,d)*smoothstep(.95,.25,y)*smoothstep(-.02,.22,y);
      vec3 c=mix(vec3(1.,.26,.03),vec3(1.,.72,.28),core);
      c=mix(c,vec3(1.,.93,.72),core*core);
      vec3 blue=vec3(.08,.2,1.)*smoothstep(.26,.0,y)*body*.9;
      float hollow=mix(.35,1.,smoothstep(.02,.28,y));
      float glow=exp(-dot(vec2(p.x*1.7,p.y-.42),vec2(p.x*1.7,p.y-.42))*5.)*.16;
      float edge=smoothstep(1.,.7,abs(vUv.x-.5)*2.)*smoothstep(0.,.08,vUv.y)*smoothstep(1.,.85,vUv.y);
      gl_FragColor=vec4((c*body*hollow*(1.1+2.6*core)+blue+vec3(1.,.4,.1)*glow*life)*min(life*2.,1.)*edge,1.);
    }`,
  });
  const o = new THREE.Mesh(quad(), m); o.scale.set(.62, .78, 1); o.renderOrder = 5; o.frustumCulled = false;
  return o;
}

export function makeSmoke(seed) {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { t: { value: 0 }, age: { value: 99 }, seed: { value: seed }, drift: { value: 0 } },
    vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 vUv;uniform float t,age,seed,drift;${NOISE}
    void main(){
      if(age>9.)discard;
      float y=vUv.y,x=(vUv.x-.5)*2.;
      float w1=(fbm(vec2(seed,y*2.6-t*.55))-.47)*1.9*y+sin(y*9.-t*2.1+seed)*.06*y+drift*y*y;
      float w2=(fbm(vec2(seed+9.,y*3.1-t*.6))-.47)*2.3*y+sin(y*7.-t*1.7+seed*2.)*.1*y+drift*y*y;
      float th=.022+y*.14;
      float a=exp(-pow((x-w1)/th,2.))*.85+exp(-pow((x-w2)/(th*1.7),2.))*.45;
      a*=.45+.8*fbm(vec2(x*5.,y*6.-t*1.1)+seed);
      float head=age*.62;
      a*=smoothstep(head,head-.3,y)*smoothstep(1.,.45,y)*smoothstep(0.,.02,y);
      a*=smoothstep(6.5,2.2,age);
      a*=smoothstep(1.,.75,abs(x));
      gl_FragColor=vec4(vec3(.62,.56,.54),a*.30);
    }`,
  });
  const o = new THREE.Mesh(quad(), m); o.scale.set(1.7, 3.4, 1); o.renderOrder = 6; o.frustumCulled = false;
  return o;
}

// Холодные фонтаны из свечей
export class Sparks {
  constructor(tips, n = 1100) {
    const g = new THREE.InstancedBufferGeometry(); g.index = new THREE.PlaneGeometry(1, 1).index;
    g.setAttribute('position', new THREE.PlaneGeometry(1, 1).attributes.position);
    const s = new Float32Array(n * 4), k = new Float32Array(n);
    for (let i = 0; i < n; i++) { for (let j = 0; j < 4; j++) s[i * 4 + j] = Math.random(); k[i] = i % tips.length; }
    g.setAttribute('s', new THREE.InstancedBufferAttribute(s, 4)); g.setAttribute('k', new THREE.InstancedBufferAttribute(k, 1));
    g.instanceCount = n;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { t: { value: 0 }, power: { value: 0 }, tips: { value: tips } },
      vertexShader: `attribute vec4 s;attribute float k;uniform float t,power;uniform vec3 tips[${tips.length}];varying vec2 q;varying float l;
      void main(){
        float life=mix(.35,1.,s.x);float ph=fract(t/life+s.y);float a=ph*life;float cyc=floor(t/life+s.y);
        float r1=fract(sin(cyc*12.9+s.z*78.2)*43758.5),r2=fract(sin(cyc*39.3+s.w*11.1)*24634.6);
        float on=step(s.z,power);
        float an=r1*6.283,sp=mix(.1,.95,r2*r2);
        vec3 v0=vec3(cos(an)*sp,mix(2.6,5.2,s.w)*(.45+.55*power),sin(an)*sp);
        vec3 p=tips[int(k)]+v0*a+vec3(0.,-4.6,0.)*a*a*.5;
        vec3 v=v0+vec3(0.,-4.6,0.)*a;
        vec4 A=modelViewMatrix*vec4(p,1.),B=modelViewMatrix*vec4(p-v*.035,1.);
        vec2 d=normalize(A.xy-B.xy+1e-5);vec2 nn=vec2(-d.y,d.x);
        vec4 c=mix(B,A,position.y+.5);c.xy+=nn*position.x*.028*(1.-ph*.6);
        q=position.xy*2.;l=(1.-ph)*on;
        gl_Position=on>.5?projectionMatrix*c:vec4(2.,2.,2.,1.);
      }`,
      fragmentShader: `varying vec2 q;varying float l;void main(){float a=smoothstep(1.,0.,abs(q.x))*smoothstep(1.,.2,abs(q.y));
        gl_FragColor=vec4(mix(vec3(1.,.42,.1),vec3(1.,.9,.66),l)*a*l*4.2,1.);}`,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7;
  }
}

// Конфетти: залпы (кольцевой буфер) + вечный снегопад
export class Confetti {
  constructor(n, ambient, colors) {
    this.n = n; this.i = 0; this.colors = colors.map((c) => new THREE.Color(c));
    const total = n + ambient, pl = new THREE.PlaneGeometry(1, 1, 1, 3), g = new THREE.InstancedBufferGeometry();
    g.index = pl.index; g.setAttribute('position', pl.attributes.position);
    const A = (name, sz) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(total * sz), sz); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.p = A('p0', 4); this.v = A('v0', 4); this.c = A('col', 3); this.r = A('rr', 4);
    for (let i = 0; i < total; i++) {
      const c = pick(this.colors); this.c.setXYZ(i, c.r, c.g, c.b);
      this.r.setXYZW(i, Math.random(), Math.random(), Math.random(), Math.random());
      if (i < n) { this.p.setXYZW(i, 0, 0, 0, -99); this.v.setXYZW(i, 0, 0, 0, 0); }
      else { this.p.setXYZW(i, rand(-1, 1), rand(), rand(-3, 4), 0); this.v.setXYZW(i, 0, 0, 0, 1); }
    }
    g.instanceCount = total;
    this.mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true,
      uniforms: { t: { value: 0 }, view: { value: new THREE.Vector2(16, 10) }, amb: { value: 0 }, scroll: { value: 0 } },
      vertexShader: `attribute vec4 p0,v0,rr;attribute vec3 col;uniform float t,amb,scroll;uniform vec2 view;varying vec3 c;varying float sh;varying float al;
      mat3 rot(vec3 a,float g){float s=sin(g),o=cos(g),i=1.-o;return mat3(o+a.x*a.x*i,a.y*a.x*i+a.z*s,a.z*a.x*i-a.y*s,a.x*a.y*i-a.z*s,o+a.y*a.y*i,a.z*a.y*i+a.x*s,a.x*a.z*i+a.y*s,a.y*a.z*i-a.x*s,o+a.z*a.z*i);}
      void main(){
        vec3 P;float age,vis=1.;
        if(v0.w<.5){ // залп: сопротивление воздуха, потом плавное падение
          age=t-p0.w;float k=1.9+rr.x*1.3;vec3 V=v0.xyz;
          P=p0.xyz+V*(1.-exp(-k*age))/k;
          float fall=.75+rr.y*.85;P.y-=fall*(age-(1.-exp(-k*age))/k);
          P.x+=sin(age*(1.5+rr.z*2.)+rr.w*6.28)*.28*min(age,1.);
          vis=step(0.,age)*step(age,14.);al=1.;
        }else{
          age=t;float sp=.5+rr.y*.7;float H=view.y*1.3;
          P=vec3(p0.x*view.x*.56+sin(t*(.6+rr.z)+rr.w*6.28)*.45,0.,p0.z);
          P.y=H*.5-mod(p0.y*H+t*sp-scroll*(.55+rr.x*.35),H);
          al=amb;vis=step(rr.x*.98+.01,amb);
        }
        vec3 ax=normalize(vec3(rr.x-.5,rr.y-.5,rr.z-.5)+.001);
        mat3 R=rot(ax,age*(2.5+rr.w*6.)+rr.x*6.28);
        vec3 q=position;q.x*=.085+rr.z*.05;q.y*=.14+rr.w*.1;
        q.z+=sin(position.y*3.)*.035;
        vec3 n=R*vec3(0.,-cos(position.y*3.)*.3,1.);n=normalize(n);
        vec4 mv=viewMatrix*vec4(P+R*q,1.);
        float nl=n.y*.5+n.z*.6;sh=.62+.38*abs(nl)+pow(max(abs(dot(n,normalize(vec3(.3,.5,.8)))),0.),24.)*1.1;
        c=col;gl_Position=vis>.5?projectionMatrix*mv:vec4(2.,2.,2.,1.);
      }`,
      fragmentShader: `varying vec3 c;varying float sh,al;void main(){gl_FragColor=vec4(c*sh,al);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4;
  }
  burst(x, y, z, { n = 120, power = 9, spread = 1, dx = 0, dy = 1, dz = .25 } = {}) {
    const now = this.mat.uniforms.t.value;
    for (let j = 0; j < n; j++) {
      const i = this.i; this.i = (this.i + 1) % this.n;
      let a = rand(0, 6.283), b = Math.acos(rand(-1, 1)), s = spread, p = power * (0.25 + .75 * Math.sqrt(Math.random()));
      const vx = dx + Math.cos(a) * Math.sin(b) * s, vy = dy + Math.sin(a) * Math.sin(b) * s, vz = dz + Math.cos(b) * s * .6;
      this.p.setXYZW(i, x, y, z, now + Math.random() * .05); this.v.setXYZW(i, vx * p, vy * p, vz * p, 0);
    }
    this.p.needsUpdate = this.v.needsUpdate = true;
  }
}

// Фон: цветные этажи страницы, между ними стекает глазурь.
// Заливка дешёвая и на весь экран; сама глазурь дорогая и считается только в узкой полосе у границы.
export const MAXB = 5;
const OUT = `
#include <tonemapping_fragment>
#include <colorspace_fragment>`;
const VIGNETTE = `float shade(vec2 px,vec2 R,float pulse){vec2 q=(px-R*vec2(.5,.45))/max(R.x,R.y);return 1.1-1.2*dot(q,q)+pulse*.05;}`;

export function makeBackdrop(colors) {
  const cols = colors.map((c) => new THREE.Color(c));
  const uniforms = {
    res: { value: new THREE.Vector2(1, 1) }, off: { value: 0 }, dpr: { value: 1 }, t: { value: 0 }, flood: { value: 0 }, center: { value: new THREE.Vector2(.5, .5) },
    bounds: { value: new Float32Array(MAXB).fill(1e5) }, cols: { value: cols },
    ball: { value: new THREE.Vector3(0, 0, 0) }, spots: { value: 0 }, pulse: { value: 0 }, glow: { value: 0 },
  };
  const flat = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms,
    vertexShader: `void main(){gl_Position=vec4(position.xy*2.,1.,1.);}`,
    fragmentShader: `uniform vec2 res,center;uniform float off,dpr,t,flood,bounds[${MAXB}],spots,pulse,glow;uniform vec3 cols[${MAXB + 1}],ball;${NOISE}${VIGNETTE}
    void main(){
      vec2 px=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y)/dpr-vec2(0.,off);vec2 R=res/dpr-vec2(0.,2.*off);
      vec3 col=cols[${MAXB}];float dark=1.;
      for(int i=${MAXB - 1};i>=0;i--)if(px.y<bounds[i]){col=cols[i];dark=0.;}
      col*=shade(px,R,pulse);
      if(spots>.003&&dark<.5){ // зайчики от диско-шара
        vec2 v=px-ball.xy;float r=length(v)/ball.z,an=atan(v.y,v.x);
        float rr=log(r+.25)*5.2,row=floor(rr),n=14.+mod(row,2.)*2.;
        float sp=an/6.2832*n+t*(.16+.05*mod(row,3.))*(mod(row,2.)*2.-1.);
        vec2 cell=vec2(fract(sp)-.5,fract(rr)-.5);float id=h21(vec2(mod(floor(sp),n),row));
        float s=smoothstep(.36,.12,length(cell*vec2(1.,.95)))*step(.3,id)*(.35+.65*id)*smoothstep(1.,1.5,r)*smoothstep(9.,3.,r);
        col+=s*spots*vec3(.36,.40,.52)*(.6+.8*pulse);
      }
      if(dark>.5||flood<4.){
        vec2 c=px-center*R;
        vec3 night=vec3(.0030,.0010,.0012)+vec3(.05,.016,.006)*glow*exp(-dot(c,c)/(R.y*R.y*.13));
        if(dark>.5)col=night;
        if(flood<4.){ // волна цвета от свечей
          vec2 v=c/R.y;float an=atan(v.y,v.x);
          float fr=length(v)-flood*(1.+.10*sin(an*5.+1.)+.07*sin(an*8.-t*3.)+.04*sin(an*13.+t*5.));
          col=mix(night,col,smoothstep(.003,-.003,fr)*step(.001,flood));
          col+=vec3(1.4,1.05,.6)*smoothstep(.035,0.,abs(fr+.02))*step(.01,flood);
        }
      }
      gl_FragColor=vec4(col,1.);${OUT}
    }`,
  }));
  flat.frustumCulled = false; flat.renderOrder = -10;

  const strips = cols.slice(0, MAXB).map((c, i) => {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, transparent: false, // рисуем сразу за заливкой, до торта и шаров
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...uniforms, b: { value: 0 }, fi: { value: i }, tint: { value: c }, fade: { value: 1 } },
      vertexShader: `uniform vec2 res;uniform float dpr,off,b;
      void main(){float top=b-46.,h=230.,y=top+(.5-position.y)*h+off;gl_Position=vec4(position.x*2.,1.-y*dpr/res.y*2.,1.,1.);}`,
      fragmentShader: `uniform vec2 res;uniform float off,dpr,t,pulse,b,fi,fade;uniform vec3 tint;${NOISE}${VIGNETTE}
      // Расстояние до глазури: полоса + капли-капсулы, слитые плавным минимумом
      float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
      float W,grow;
      float icing(vec2 p){
        float x=p.x+fi*37.,y=p.y-b,c0=floor(x/W),d=y+sin(x*.011+fi)*5.;
        for(int j=-1;j<=1;j++){
          float c=c0+float(j),r=h21(vec2(c,fi+3.)),r2=h21(vec2(c+7.,fi+1.));
          float rad=W*mix(.20,.36,r2),L=(W*.35+r*r*W*1.2)*grow+sin(t*.7+r2*6.28)*3.;
          float cx=(c+.5+(r-.5)*.25)*W,neck=1.-.18*smoothstep(0.,L,y)+.18*smoothstep(L-rad*3.,L,y);
          d=smin(d,length(vec2(x-cx,max(y-(L-rad),0.)))-rad*neck,W*.34);
        }
        return -d;
      }
      void main(){
        vec2 px=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y)/dpr-vec2(0.,off);vec2 R=res/dpr-vec2(0.,2.*off);
        W=clamp(R.x*.062,44.,92.);grow=mix(1.,.3,clamp(b/R.y,0.,1.));
        float d=icing(px);
        if(d<-.7){ // только мягкая тень под каплей
          float sh=d<-40.?0.:.26*smoothstep(-16.,6.,icing(px-vec2(5.,11.)));
          gl_FragColor=vec4(0.,0.,0.,sh*fade);return;
        }
        vec3 cc=tint;
        if(d<26.){
          vec2 n=-vec2(icing(px+vec2(1.,0.))-d,icing(px+vec2(0.,1.))-d);
          float rim=smoothstep(22.,0.,d);
          float hi=smoothstep(5.,8.,d)*smoothstep(14.,10.,d)*smoothstep(.55,.95,dot(n,normalize(vec2(-.8,.6))));
          float sh=smoothstep(20.,0.,d)*smoothstep(.2,1.,dot(n,normalize(vec2(.7,.7))));
          cc=cc*(1.-rim*rim*.12-sh*.22)+hi*.8;
        }
        cc*=shade(px,R,pulse);
        gl_FragColor=vec4(cc,1.);${OUT}
        gl_FragColor*=smoothstep(-.7,.7,d)*smoothstep(34.,18.,d)*fade; // глубже полоса прозрачна: там видна обычная заливка
      }`,
    }));
    o.frustumCulled = false; o.renderOrder = -9; return o;
  });
  return { flat, strips, uniforms };
}

export const FinalShader = {
  uniforms: { tDiffuse: { value: null }, t: { value: 0 }, vig: { value: 1 }, ab: { value: 0 }, flash: { value: 0 }, shock: { value: 0 }, center: { value: new THREE.Vector2(.5, .5) }, asp: { value: 1 } },
  vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `varying vec2 vUv;uniform sampler2D tDiffuse;uniform float t,vig,ab,flash,shock,asp;uniform vec2 center;
  void main(){
    vec2 uv=vUv,d=uv-center;float r=length(d*vec2(asp,1.));
    float w=smoothstep(.16,0.,abs(r-shock*1.9))*(1.-smoothstep(.3,1.1,shock))*step(.001,shock);
    uv-=normalize(d+1e-5)*w*.06;
    vec3 c;
    if(ab>.001){vec2 o=d*ab*.05;c=vec3(texture2D(tDiffuse,uv+o).r,texture2D(tDiffuse,uv).g,texture2D(tDiffuse,uv-o).b);}
    else c=texture2D(tDiffuse,uv).rgb;
    vec2 q=vUv-.5;c*=1.-vig*smoothstep(.15,.85,dot(q,q)*2.4);
    c+=flash*vec3(1.,.78,.5);
    c+=(fract(sin(dot(gl_FragCoord.xy+t*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.006;
    gl_FragColor=vec4(max(c,0.),1.);
  }`,
};

// Дешёвое сглаживание для слабых видеокарт (вместо MSAA)
export const FxaaShader = {
  uniforms: { tDiffuse: { value: null }, px: { value: new THREE.Vector2(1, 1) } },
  vertexShader: FinalShader.vertexShader,
  fragmentShader: `varying vec2 vUv;uniform sampler2D tDiffuse;uniform vec2 px;
  float L(vec2 o){return dot(texture2D(tDiffuse,vUv+o*px).rgb,vec3(.299,.587,.114));}
  void main(){
    float nw=L(vec2(-1.,-1.)),ne=L(vec2(1.,-1.)),sw=L(vec2(-1.,1.)),se=L(vec2(1.,1.)),m=L(vec2(0.));
    float lo=min(m,min(min(nw,ne),min(sw,se))),hi=max(m,max(max(nw,ne),max(sw,se)));
    vec2 d=vec2((sw+se)-(nw+ne),(nw+sw)-(ne+se));
    float r=max((nw+ne+sw+se)*.03125,.0078);
    d=clamp(d/(min(abs(d.x),abs(d.y))+r),-8.,8.)*px;
    vec3 a=.5*(texture2D(tDiffuse,vUv-d/6.).rgb+texture2D(tDiffuse,vUv+d/6.).rgb);
    vec3 b=a*.5+.25*(texture2D(tDiffuse,vUv-d*.5).rgb+texture2D(tDiffuse,vUv+d*.5).rgb);
    float l=dot(b,vec3(.299,.587,.114));
    gl_FragColor=vec4(l<lo||l>hi?a:b,1.);
  }`,
};
