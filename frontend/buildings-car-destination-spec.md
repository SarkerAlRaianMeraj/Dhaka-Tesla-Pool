# Buildings + Car + Destination – 3D Scene Spec (top-right of "PRODUCT PAGES" hero)

Measured from `original.jpg` (800×600 canvas). Pixel values = canvas px. Scene unit for 3D = **1 unit = 10 canvas px**.

## 1. What is in the scene (back → front)
1. **Platform**: flat end of the black ribbon road (x 570→730, y 255→270), matte black.
2. **Buildings** (the white 3D bar-chart blocks, 5 objects).
3. **Destination**: big glossy red map pin + red glossy sphere.
4. **Car**: small black sedan parked in front of the buildings, nose pointing LEFT toward the destination pin.

## 2. Colors / materials
| Thing | Color | Material |
|---|---|---|
| Buildings | `#f4f4f5` (lit) / `#c8c8cb` (shade) | matte (roughness 0.85, metalness 0), slight bevel |
| Platform / ribbon | `#2f2d30` (hi `#3e3c3f`, shadow `#1e1c1f`) | matte paper (roughness 0.9) |
| Destination pin + sphere | `#f24a50` (hi `#ff6d6d`, dark `#7a2423`) | glossy (roughness 0.25, clearcoat), faint red emissive `#f24a50` @ 0.25 |
| Car body | `#151517` | glossy black paint (roughness 0.2, metalness 0.6) |
| Car windows | `#0b0b0c` | glass-dark, reflective |
| Car headlights | `#ffffff` | emissive white |
| Wheels | `#cfcfd2` rims, `#0d0d0d` tyres | metal / rubber |
| Background | `#222224` | – |

## 3. Buildings (exact layout)
| # | Name | x-range | y-range | Width | Visible height | Notes |
|---|---|---|---|---|---|---|
| B1 | Short left block | 610 → 634 | 211 → 255 | 24 | 44 | single plain block, behind the pin |
| B2 | Segmented tower | 637 → 664 | 156 → 263 | 27 | 107 | **6 stacked cubes**, each ≈ 17.5 px tall with 1 px dark gap |
| B3 | **Tallest tower** | 667 → 694 | 130 → ~245 | 27 | ~115 | **one solid tall block**, no segments, right behind B2 |
| B4 | Right lower block | 689 → 717 | 230 → 267 | 28 | 37 | sits on platform, in front |
| B5 | Right upper block | 695 → 720 | 175 → 214 | 25 | 39 | **floats on top of the red sphere** (no contact with B4) |

- Red sphere between B4 and B5: x 696→713, y 213→229, **⌀ ≈ 18 px, centre (704, 221)**.
- Depth of every block ≈ equal to its width (square footprint).
- Soft contact shadows on the platform (blur ≈ 8 px, `rgba(0,0,0,.55)`), shadows fall to the lower-right.

## 4. Destination
- **Big red pin**: x 615 → 636, y 229 → 258 → **≈ 22 × 30 px**, tip touches the platform at ≈ **(626, 258)**.
- Shape: sphere head (⌀ ≈ 22 px) + cone tapering to a point, glossy, soft red glow on the platform under the tip.
- Position: in front of B1/B2, immediately left of the car's nose.

## 5. Car
- Bounds: x **634 → 689**, y **242 → 266** → **≈ 55 px long × 24 px tall**.
- Black sedan, 3/4 front-left view, **nose points left** (white headlights on the left end), light-grey rims.
- Parked on the platform, its rear is partly in front of B2's bottom and the white B4 block is just behind its right end.
- Size in scene units: **length 5.5, height 1.6, width 2.4**.

## 6. Camera + lighting
- Camera: perspective, **FOV 30°**, elevated ≈ **25° above the platform**, looking slightly from the front-left (azimuth ≈ −20°), target at the centre of the buildings.
- Key light: soft directional from **top-left-front**, intensity 2.2, soft shadows.
- Fill: hemisphere light `#6a6a70` / `#1a1a1c`, intensity 0.5.
- Rim/glow: small red point light (`#f24a50`, intensity 15, distance 6) near the pin tip.
- Tone mapping: ACES, exposure ≈ 1.0. Transparent canvas (`alpha:true`) so the page bg `#222224` shows through.

## 7. Three.js starter (single `scene.html`, opens in a browser)
```html
<!doctype html>
<html><head><meta charset="utf-8"><title>Scene</title>
<style>html,body{margin:0;background:#222224;height:100%}canvas{display:block}</style>
<script type="importmap">{"imports":{
 "three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js",
 "three/addons/":"https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"}}</script>
</head><body>
<script type="module">
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
renderer.setSize(innerWidth,innerHeight); renderer.setPixelRatio(devicePixelRatio);
renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(30,innerWidth/innerHeight,0.1,100);
camera.position.set(-6,7,18); camera.lookAt(0,5,0);

// lights
scene.add(new THREE.HemisphereLight(0x6a6a70,0x1a1a1c,0.5));
const key=new THREE.DirectionalLight(0xffffff,2.2);
key.position.set(-8,14,10); key.castShadow=true; key.shadow.mapSize.set(2048,2048);
key.shadow.radius=6; Object.assign(key.shadow.camera,{left:-12,right:12,top:12,bottom:-12});
scene.add(key);
const glow=new THREE.PointLight(0xf24a50,15,6); glow.position.set(-2.5,0.8,2.2); scene.add(glow);

// materials
const white=new THREE.MeshStandardMaterial({color:0xf4f4f5,roughness:.85});
const paper=new THREE.MeshStandardMaterial({color:0x2f2d30,roughness:.9});
const red=new THREE.MeshPhysicalMaterial({color:0xf24a50,roughness:.25,clearcoat:1,emissive:0xf24a50,emissiveIntensity:.25});
const paint=new THREE.MeshPhysicalMaterial({color:0x151517,roughness:.2,metalness:.6,clearcoat:1});
const glass=new THREE.MeshStandardMaterial({color:0x0b0b0c,roughness:.05,metalness:.9});
const tyre=new THREE.MeshStandardMaterial({color:0x0d0d0d,roughness:.8});
const rim=new THREE.MeshStandardMaterial({color:0xcfcfd2,roughness:.3,metalness:.9});
const lamp=new THREE.MeshBasicMaterial({color:0xffffff});

function add(m){m.castShadow=true;m.receiveShadow=true;scene.add(m);return m;}

// platform (ribbon end)
const plat=new THREE.Mesh(new RoundedBoxGeometry(18,.4,9,3,.15),paper);
plat.position.set(0,-.2,0); plat.receiveShadow=true; scene.add(plat);

// buildings: [w, h, d, x, z]   (units = 10 canvas px)
const B=[
 [2.4,4.4,2.4,-4.2,-1.2],     // B1 short left
 [2.7,0,2.7,-1.4,-0.8],       // B2 segmented (built below)
 [2.7,11.5,2.7, 1.6,-1.6],    // B3 tallest solid
 [2.8,3.7,2.8, 5.2, 0.8],     // B4 right lower
];
[B[0],B[2],B[3]].forEach(([w,h,d,x,z])=>{
  const m=add(new THREE.Mesh(new RoundedBoxGeometry(w,h,d,2,.06),white)); m.position.set(x,h/2,z);
});
// B2: 6 stacked cubes (~1.75 each, 0.1 gap)
for(let i=0;i<6;i++){
  const m=add(new THREE.Mesh(new RoundedBoxGeometry(2.7-(i%2)*.05,1.65,2.7,2,.05),white));
  m.position.set(-1.4+(i%2?.04:-.04),.83+i*1.75,-.8);
}
// red sphere + floating B5
const sphere=add(new THREE.Mesh(new THREE.SphereGeometry(.9,48,32),red)); sphere.position.set(5.2,3.7+.9,.8);
const b5=add(new THREE.Mesh(new RoundedBoxGeometry(2.5,3.9,2.5,2,.06),white)); b5.position.set(5.2,3.7+1.8+1.95,.8);

// destination pin
function pin(s=1){
  const g=new THREE.Group();
  const head=new THREE.Mesh(new THREE.SphereGeometry(1.1,48,32),red); head.position.y=2.3;
  const cone=new THREE.Mesh(new THREE.ConeGeometry(1.0,1.9,48),red); cone.rotation.x=Math.PI; cone.position.y=.95;
  [head,cone].forEach(m=>{m.castShadow=true;g.add(m)});
  g.scale.setScalar(s); return g;
}
const dest=pin(1); dest.position.set(-2.5,0,2.2); scene.add(dest);

// car (length 5.5, width 2.4, height 1.6), nose = -X
const car=new THREE.Group();
const body=add(new THREE.Mesh(new RoundedBoxGeometry(5.5,.85,2.4,4,.3),paint)); body.position.y=.75; car.add(body);
const cabin=add(new THREE.Mesh(new RoundedBoxGeometry(2.9,.7,2.1,4,.3),glass)); cabin.position.set(.3,1.35,0); car.add(cabin);
[[-1.7,1],[ -1.7,-1],[1.7,1],[1.7,-1]].forEach(([x,z])=>{
  const t=new THREE.Mesh(new THREE.CylinderGeometry(.45,.45,.3,32),tyre); t.rotation.x=Math.PI/2; t.position.set(x,.45,z*1.1);
  const r=new THREE.Mesh(new THREE.CylinderGeometry(.28,.28,.32,24),rim); r.rotation.x=Math.PI/2; r.position.copy(t.position);
  car.add(t,r);
});
[.7,-.7].forEach(z=>{ const l=new THREE.Mesh(new THREE.SphereGeometry(.16,16,12),lamp); l.position.set(-2.75,.8,z); car.add(l); });
car.position.set(-.4,0,3.2); car.rotation.y=.35; scene.add(car);

// optional slow idle
(function loop(t){ dest.position.y=Math.sin(t/900)*.06; renderer.render(scene,camera); requestAnimationFrame(loop); })(0);
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
</script></body></html>
```

## 8. If you only want it as a flat image (simplest in the hero)
Crop from `original.jpg`: **x 600 → 730, y 120 → 275**, export transparent PNG/WebP, place at **left 600, top 120** on the 800×600 canvas.

## 9. Notes
- The starter is an approximation of the proportions above, so tweak positions with the table values (1 unit = 10 px).
- Keep the red pin glow subtle; the original shows soft red light on the platform only under the tip.
- Do not segment the tallest tower (B3); only B2 is segmented.
