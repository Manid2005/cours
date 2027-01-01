/* Le fond du forage : mille colonnes de basalte sur un lac de lave. */
(function () {
  'use strict';
  const M3 = window.Moteur3D;
  if (!M3) return;
  const THREE = window.THREE, T = window.Terrain;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, 0.5, 90);
  const traces = Array.from({ length: 12 }, () => new THREE.Vector3(0, 0, 0)), chocs = Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 99, 0));
  const U = { t: { value: 0 }, traces: { value: traces }, chocs: { value: chocs } };
  let hote = null, n = 0, nc = 0;

  const COMMUN = `
    uniform float t; uniform vec3 traces[12]; uniform vec4 chocs[4];
    float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float bruit(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
    vec3 feu(float k){return mix(mix(vec3(.45,.03,.03),vec3(.94,.2,.08),smoothstep(0.,.4,k)),mix(vec3(1.,.55,.15),vec3(1.,.93,.45),smoothstep(.7,1.15,k)),smoothstep(.35,.8,k));}`;

  const colonnes = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: COMMUN + `
      varying vec3 vN; varying vec3 vP; varying float vHaut; varying float vChaud; varying float vGrain; varying vec2 vBord;
      void main(){
        vec4 c=instanceMatrix*vec4(0.,0.,0.,1.); float g=h1(c.xz), chaud=0., onde=0.;
        for(int i=0;i<12;i++){vec2 d=c.xz-traces[i].xy;chaud+=traces[i].z*exp(-dot(d,d)*.2);}
        for(int i=0;i<4;i++){float d=distance(c.xz,chocs[i].xy),a=chocs[i].z;
          float front=exp(-pow((d-a*11.)*.42,2.));onde+=chocs[i].w*front*exp(-a*.9)*2.6;chaud+=chocs[i].w*front*exp(-a*1.1)*.7;}
        chaud=min(chaud,1.5);
        float haut=.75*sin(c.x*.33+t*.45)*cos(c.z*.4-t*.3)+.4*sin(c.x*.16-c.z*.24+t*.25)+g*.75-chaud*1.1+onde;
        float puits=smoothstep(.86,.9,g); haut-=puits*2.1; chaud+=puits*(.75+.25*sin(t*.9+g*60.));
        vec4 p=instanceMatrix*vec4(position,1.); p.y=mix(-5.,haut,position.y+.5);
        vN=normalize(mat3(instanceMatrix)*normal); vP=p.xyz; vHaut=haut; vChaud=chaud; vGrain=g; vBord=position.xz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader: COMMUN + `
      varying vec3 vN; varying vec3 vP; varying float vHaut; varying float vChaud; varying float vGrain; varying vec2 vBord;
      void main(){
        vec3 encre=vec3(.114,.102,.2), c; float pouls=.85+.15*sin(t*1.3+vP.x*.5+vP.z*.3);
        if(vN.y>.5){
          float r=length(vBord)*2.; float grain=bruit(vP.xz*5.+vGrain*20.);
          c=mix(encre*1.15,encre*2.1+vec3(.02,.0,.05),grain*.6+vGrain*.35);
          c+=vec3(.5,.55,.8)*.07*smoothstep(.7,.98,r);
          c=mix(c,feu(vChaud*.9+grain*.35),smoothstep(.15,1.,vChaud*(.6+grain*.8)));
        }else{
          float lum=.55+.45*max(0.,dot(vN,normalize(vec3(-.5,0.,.8))));
          float prof=vHaut-vP.y; float braise=smoothstep(.05,2.,prof-vHaut*.3+vChaud*.9)*pouls;
          c=encre*1.5*lum; c=mix(c,feu(braise*1.15+bruit(vec2(vP.x*3.+vP.z*3.,vP.y*2.-t*.3))*.3),smoothstep(.12,.8,braise)*lum);
        }
        float loin=smoothstep(-5.,-19.,vP.z);
        gl_FragColor=vec4(mix(c,encre,loin),1.);
      }`,
  });
  const lave = new THREE.Mesh(new THREE.PlaneGeometry(120, 60).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: U, vertexShader: 'varying vec3 vP;void main(){vP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}',
    fragmentShader: COMMUN + 'varying vec3 vP;void main(){float b=bruit(vP.xz*.9+vec2(t*.25,-t*.2))+.5*bruit(vP.xz*2.3-t*.3);gl_FragColor=vec4(mix(feu(.35+b*.6),vec3(.114,.102,.2),smoothstep(-5.,-19.,vP.z)),1.);}',
  }));
  lave.position.y = -1.35;

  const rayon = new THREE.Raycaster(), sol = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ndc = new THREE.Vector2(), derive = { x: 0, v: 0 };
  let souris = 0;
  const vue = M3.ajouter({
    scene, camera, permanente: true, densite: 0.9,
    construire() {
      const R = 0.6, dx = R * 1.732, dz = R * 1.5, nx = 46, nz = 27, g = new THREE.CylinderGeometry(R * 0.9, R * 0.9, 1, 6, 1);
      const nappe = new THREE.InstancedMesh(g, colonnes, nx * nz), m = new THREE.Matrix4();
      for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) nappe.setMatrixAt(k * nx + i, m.makeTranslation((i - nx / 2 + (k % 2) / 2) * dx, 0, 5.5 - k * dz));
      nappe.frustumCulled = false; scene.add(nappe, lave);
    },
    animer(dt, t) {
      U.t.value = T.calme.matches ? 3 : t;
      for (const p of traces) p.z *= Math.exp(-dt * 1.1);
      for (const c of chocs) c.z += dt;
      M3.ressort(derive, souris, 20, 8, dt);
      camera.position.set(derive.x * 1.6, 9.2, 13.5); camera.lookAt(derive.x * 0.5, 0, -2.6);
    },
  });
  vue.canvas.className = 'magma';

  function installer(h) {
    hote = h; h.prepend(vue.canvas);
    const point = (e) => {
      const r = h.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2); souris = ndc.x;
      rayon.setFromCamera(ndc, camera); return rayon.ray.intersectPlane(sol, new THREE.Vector3());
    };
    let dernier = new THREE.Vector3(99, 0, 99);
    h.addEventListener('pointermove', (e) => { const p = point(e); if (!p || p.distanceTo(dernier) < 0.55) return; dernier = p; traces[n = (n + 1) % 12].set(p.x, p.z, 0.75); });
    h.addEventListener('pointerdown', (e) => {
      const p = point(e); if (!p || T.calme.matches) return;
      chocs[nc = (nc + 1) % 4].set(p.x, p.z, 0, 1);
      T.jaillir(e.clientX, e.clientY, ['#f04028', '#fd9a52', '#ffe619'], 90, 15); T.seisme(e.clientX, e.clientY + scrollY, 20);
    });
  }
  window.Basalte = { installer };
})();
