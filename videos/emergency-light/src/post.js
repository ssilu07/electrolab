// Supersampled ink-outline pass with ambient occlusion, bloom, rim light and background blur.
import * as THREE from 'three';
const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const RT = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.round(w), Math.round(h), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
export function makePost(renderer, W, H, SS = 1.4) {
  const w = Math.round(W * SS), h = Math.round(H * SS), near = 0.1, far = 80;
  const color = RT(w, h, { samples: 2, depthBuffer: true }), nd = RT(w, h, { type: THREE.UnsignedByteType, depthBuffer: true });
  nd.depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType); nd.depthTexture.minFilter = nd.depthTexture.magFilter = THREE.NearestFilter;
  const ao = RT(W / 2, H / 2, { type: THREE.UnsignedByteType }), q1 = RT(W / 4, H / 4), q2 = RT(W / 4, H / 4), b1 = RT(W / 4, H / 4), b2 = RT(W / 4, H / 4), c1 = RT(W / 12, H / 12), c2 = RT(W / 12, H / 12), comp = RT(w, h, { type: THREE.UnsignedByteType });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), fs = new THREE.Scene(); fs.add(quad); const oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), nm = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
  const mat = (u, f) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: 'varying vec2 v;' + f, depthTest: false, depthWrite: false }); const U = (x) => ({ value: x });
  const D = `uniform sampler2D tD;const float N=${near},F=${far}.;float dz(vec2 u){float d=texture2D(tD,u).r;return 1./((1.-d)/N+d/F);}`;
  const mAO = mat({ tD: U(nd.depthTexture), tN: U(nd.texture), tan2: U(new THREE.Vector2()) }, `${D}uniform sampler2D tN;uniform vec2 tan2;
    vec3 P(vec2 u){float z=dz(u);return vec3((u*2.-1.)*tan2*z,-z);} float h2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){vec3 p=P(v),n=normalize(texture2D(tN,v).xyz*2.-1.);float r=.34,a=h2(gl_FragCoord.xy)*6.283,o=0.;vec2 s=r/(-p.z)/tan2*.5;
      for(int i=0;i<12;i++){float k=(float(i)+.5)/12.;float t=a+float(i)*2.4;vec3 q=P(v+vec2(cos(t),sin(t))*s*sqrt(k))-p;float l=dot(q,q);o+=max(0.,dot(q,n)-.012-.002*-p.z)/(l+.012)*step(l,r*r*2.5);}
      gl_FragColor=vec4(vec3(clamp(1.-o*.034,0.,1.)),1.);}`);
  const mCopy = mat({ t: U(null), thr: U(0) }, 'uniform sampler2D t;uniform float thr;void main(){vec3 c=vec3(0);vec2 e=1.5/vec2(textureSize(t,0));for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)c+=min(texture2D(t,v+e*vec2(x,y)).rgb,vec3(6.));c/=9.;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*(thr>0.?smoothstep(thr,thr+.5,l):1.),1.);}');
  const mBlur = mat({ t: U(null), d: U(new THREE.Vector2()) }, 'uniform sampler2D t;uniform vec2 d;void main(){vec3 c=vec3(0);float W=0.;for(int i=-6;i<=6;i++){float w=exp(-float(i*i)/14.);c+=texture2D(t,v+d*float(i)).rgb*w;W+=w;}gl_FragColor=vec4(c/W,1.);}');
  const u = { tC: U(color.texture), tN: U(nd.texture), tD: U(nd.depthTexture), tA: U(ao.texture), tQ: U(q1.texture), tB: U(b1.texture), tG: U(c1.texture), res: U(new THREE.Vector2(w, h)), ss: U(SS), blur: U(new THREE.Vector2()), night: U(0), flash: U(0), focus: U(6), dof: U(0), rim: U(new THREE.Color(0.25, 0.22, 0.18)), glow: U(0.7), seed: U(0) };
  const mComp = mat(u, `${D}uniform sampler2D tC,tN,tA,tQ,tB,tG;uniform vec2 res,blur;uniform float ss,night,flash,focus,dof,glow,seed;uniform vec3 rim;
    float h2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
    float edge(vec2 u,float w){vec2 e=w/res;float c=1./dz(u);float a=0.,b=0.;vec2 o[4];o[0]=vec2(1,0);o[1]=vec2(0,1);o[2]=vec2(.7,.7);o[3]=vec2(.7,-.7);
      for(int i=0;i<4;i++){vec2 q=o[i]*e;a+=abs(1./dz(u+q)+1./dz(u-q)-2.*c)/c;b=max(b,distance(texture2D(tN,u+q).xyz,texture2D(tN,u-q).xyz));}
      return max(smoothstep(.018,.05,a),smoothstep(.38,.62,b));}
    vec3 px(vec2 u){vec3 c=texture2D(tC,u).rgb;float d=dz(u);vec3 n=texture2D(tN,u).xyz*2.-1.;vec2 e=1.4/(res/ss*.5);
      float A=(texture2D(tA,u+e*vec2(.5,.5)).r+texture2D(tA,u+e*vec2(-.5,.5)).r+texture2D(tA,u+e*vec2(.5,-.5)).r+texture2D(tA,u-e*.5).r+texture2D(tA,u+e*vec2(1.3,0)).r+texture2D(tA,u-e*vec2(1.3,0)).r+texture2D(tA,u+e*vec2(0,1.3)).r+texture2D(tA,u-e*vec2(0,1.3)).r)/8.;
      float near_=1.-smoothstep(12.,26.,d); c*=mix(vec3(1.),mix(vec3(.42,.3,.38),vec3(1.),A),near_);
      c+=rim*pow(clamp(1.-n.z,0.,1.),2.5)*smoothstep(-.35,.7,n.y)*near_*step(d,70.);
      vec2 w=vec2(ns(u*res/ss/38.)-.5,ns(u*res/ss/38.+9.)-.5)*2.2*ss/res; float th=clamp(2.35-d*.075,.9,2.05)*ss,E=edge(u+w,th);
      vec3 ink=mix(vec3(.085,.035,.025),vec3(.008,.01,.035),night); c=mix(c,ink,E*mix(.95,.4,smoothstep(12.,34.,d)));
      float k=dof*smoothstep(focus+1.,focus+5.,d); return mix(c,texture2D(tQ,u).rgb,k);}
    void main(){vec3 c;if(length(blur*res)<3.){c=px(v);}else{c=vec3(0);float j=h2(v*res)-.5;for(int i=0;i<14;i++)c+=px(v+blur*((float(i)+j)/13.-.5));c/=14.;}
      c+=(texture2D(tB,v).rgb*.55+texture2D(tG,v).rgb*.6)*glow;
      float g=ns(v*res/ss/3.)*.6+ns(v*res/ss/90.)*.4; c*=mix(.965,1.035,g); vec2 q=v-.5; c*=1.-dot(q,q)*mix(.4,.6,night);
      c*=1.08; float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.17); c=mix(c,vec3(1.,.96,.85),flash); vec3 s=max(c-.78,0.); c=min(c,.78)+s/(1.+s*2.6); c=pow(clamp(c,0.,1.),vec3(1./2.2)); gl_FragColor=vec4(c+(h2(v*res+seed)-.5)/200.,1.);}`);
  comp.texture.minFilter = THREE.LinearFilter; const mOut = mat({ t: U(comp.texture), e: U(new THREE.Vector2(0.36 / W, 0.36 / H)) }, 'uniform sampler2D t;uniform vec2 e;void main(){vec3 c=(texture2D(t,v+e*vec2(1,.4)).rgb+texture2D(t,v+e*vec2(-.4,1)).rgb+texture2D(t,v-e*vec2(1,.4)).rgb+texture2D(t,v-e*vec2(-.4,1)).rgb)*.25;gl_FragColor=vec4(c,1.);}');
  const pass = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(fs, oc); };
  const blurP = (a, b, sx) => { mBlur.uniforms.t.value = a.texture; mBlur.uniforms.d.value.set(sx / a.width, 0); pass(mBlur, b); mBlur.uniforms.t.value = b.texture; mBlur.uniforms.d.value.set(0, sx / a.height); pass(mBlur, a); };
  return { u, render(scene, cam) {
    cam.layers.enableAll(); renderer.setRenderTarget(color); renderer.render(scene, cam);
    cam.layers.set(0); scene.overrideMaterial = nm; const au = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0x8080ff, 1); renderer.setRenderTarget(nd); renderer.clear(); renderer.render(scene, cam); scene.overrideMaterial = null; renderer.shadowMap.autoUpdate = au;
    const ty = Math.tan((cam.fov * Math.PI) / 360); mAO.uniforms.tan2.value.set(ty * cam.aspect, ty); pass(mAO, ao);
    mCopy.uniforms.t.value = color.texture; mCopy.uniforms.thr.value = 0; pass(mCopy, q1); mCopy.uniforms.thr.value = 0.95; pass(mCopy, b1); blurP(q1, q2, 0.9); blurP(b1, b2, 1); mCopy.uniforms.t.value = b1.texture; mCopy.uniforms.thr.value = 0; pass(mCopy, c1); blurP(c1, c2, 1.3);
    pass(mComp, comp); pass(mOut, null);
  } };
}
