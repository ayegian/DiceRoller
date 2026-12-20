import * as THREE from 'three';
import { createArcaneOrrery } from "./idleIntricate.js"
import { createManaCrystal }  from "./idleSimple.js"
import { createFluxCore }     from "./idleCustom.js"


var slowDown = false;
var lerpTimeSlow = 1;
var lerpTimeCur = 1;
var lerpVal = 1;
const runeCodes = [
  0x16A0, 0x16A2, 0x16A6, 0x16A8, 0x16B1, 0x16B2, 0x16B7, 0x16B9, // First Ætt
  0x16BA, 0x16BE, 0x16C1, 0x16C3, 0x16C7, 0x16C8, 0x16C9, 0x16CA, // Second Ætt
  0x16CB, 0x16CF, 0x16D2, 0x16D7, 0x16DA, 0x16DC, 0x16DE, 0x16DF  // Third Ætt
];
var runeTextures = [];
var diceNumTextures = [];
var dice = []
let lastTime = 0;


runeCodes.forEach(element => {
  runeTextures.push(makeRuneTexture(element,false));
});

for (let index = 1; index <= 20; index++) {
  diceNumTextures.push(makeRuneTexture(index,true));  
}


const clampedLerp = (start, end, t) => {
  const clampedT = Math.min(1, Math.max(0, t));
  return start * (1 - clampedT) + end * clampedT;
};

const CreateDie = (geometry, color) => {
  const group = new THREE.Group();
  let runeDecals=[];
  const indices = Array.from({ length: runeCodes.length }, (_, i) => i);
  const coreMaterial = new THREE.MeshBasicMaterial({
    color: color,
    transparent: true,
    opacity: 0.5
  });

  const coreMesh = new THREE.Mesh(geometry, coreMaterial);


  const edgesGeometry = new THREE.EdgesGeometry(geometry);
  const edgesMaterial = new THREE.LineBasicMaterial({ color: color });
  const wireframe = new THREE.LineSegments(edgesGeometry, edgesMaterial);

  group.add(coreMesh);
  group.add(wireframe);

  const faces = getUniqueFaces(geometry);
  faces.forEach(face => {
    const ind = Math.floor(Math.random() * indices.length)
    const runeTexture = runeTextures[indices[ind]]
    indices.splice(ind, 1);
    const runeMaterial = new THREE.MeshBasicMaterial({
      map: runeTexture,
      color: 0xffffff,
      transparent: true,
      depthWrite: false
    });
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(face.size, face.size), runeMaterial)

    decal.position.copy(face.center).addScaledVector(face.normal, 0.015);
    decal.lookAt(face.center.clone().add(face.normal));
    group.add(decal)
    runeDecals.push(decal);
  });
  group.userData.faceSize=faces[0].size;
  group.userData.faceNormals = faces.map((f) => f.normal);
  group.userData.faceCenters = faces.map((f) => f.center);
  group.userData.runeDecals=runeDecals;
  group.userData.startQuat = new THREE.Quaternion();
  group.userData.targetQuat = new THREE.Quaternion();
  group.userData.hiddenRune = null;
  group.userData.dieNumDecal=null;
  return group;
}

function prepareSlowdown(die, camera) {

  console.log("SLOWDOWN");

  const startQuat = die.userData.startQuat.copy(die.quaternion);

  // Direction from this die toward the camera
  const toCamera = camera.position.clone().sub(die.position).normalize();

  // Find which face is currently pointing closest to the camera
  let bestIndex = null;
  let bestScore = -Infinity;

  for (let index = 0; index < die.userData.faceNormals.length; index++)
 {
    const worldNormal = die.userData.faceNormals[index].clone().applyQuaternion(startQuat);
    const score = worldNormal.dot(toCamera);
    die.updateMatrixWorld(); // ensures the die's latest rotation/position is applied
    const worldCenter = die.userData.faceCenters[index].clone();
    die.localToWorld(worldCenter);
    if (score > bestScore) {
      bestScore = score;
      bestIndex = index;
    }
  }

  // Calculate the shortest turn from that face to straight at the camera
  const deltaQuat = new THREE.Quaternion().setFromUnitVectors(die.userData.faceNormals[bestIndex].clone().applyQuaternion(startQuat), toCamera);
  die.userData.targetQuat.copy(deltaQuat).multiply(startQuat);
  

  console.log("TEXTURE: "+diceNumTextures[0]);

  const decalMaterial = new THREE.MeshBasicMaterial({
    map: diceNumTextures[0],
    color: 0xffffff,
    transparent: true,
    depthWrite: false
  });


  const decal = new THREE.Mesh(new THREE.PlaneGeometry(die.userData.faceSize, die.userData.faceSize), decalMaterial)

  decal.position.copy(die.userData.faceCenters[bestIndex]).addScaledVector(die.userData.faceNormals[bestIndex], 0.025);
  decal.lookAt(die.userData.faceCenters[bestIndex].clone().add(die.userData.faceNormals[bestIndex]));
  die.add(decal)
  die.userData.dieNumDecal=decal;
  die.userData.hiddenRune=die.userData.runeDecals[bestIndex];
  //die.userData.hiddenRune.material.opacity = 0;
}

function getUniqueFaces(geometry) {
  const pos = geometry.attributes.position;
  const index = geometry.index;
  const triangleCount = index ? index.count / 3 : pos.count / 3;

  const faces = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const tri = new THREE.Triangle();
  const normal = new THREE.Vector3();
  const centroid = new THREE.Vector3();

  for (let i = 0; i < triangleCount; i++) {
    // 1. Read the 3 vertex indices for this triangle
    const i0 = index ? index.getX(i * 3) : i * 3;
    const i1 = index ? index.getX(i * 3 + 1) : i * 3 + 1;
    const i2 = index ? index.getX(i * 3 + 2) : i * 3 + 2;

    // 2. Load the 3 corner coordinates into reusable vectors
    a.fromBufferAttribute(pos, i0);
    b.fromBufferAttribute(pos, i1);
    c.fromBufferAttribute(pos, i2);

    // 3. Compute outward normal, midpoint, and area
    tri.set(a, b, c);
    tri.getNormal(normal);
    tri.getMidpoint(centroid);
    const area = tri.getArea();

    if (area === 0) continue;

    // 4. Merge triangles that point in the exact same direction
    const existing = faces.find((f) => f.normal.dot(normal) > 0.99);

    if (existing) {
      existing.weightedCenter.pushScaledVector(centroid, area);
      existing.totalArea += area;
    } else {
      faces.push({
        normal: normal.clone(),
        weightedCenter: centroid.clone().multiplyScalar(area),
        totalArea: area,
      });
    }
  }

  // 5. Return clean { center, normal } pairs
  return faces.map((f) => ({
    normal: f.normal,
    center: f.weightedCenter.divideScalar(f.totalArea),
    size: Math.sqrt(f.totalArea) * 0.75, // ~75% of the face's width in world units
  }));
}
function makeRuneTexture(symbol,dieNum) {
  // 1. Create a standard HTML <canvas> in memory (invisible, never added to the page)
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;

  // 2. Grab its 2D drawing context
  const ctx = canvas.getContext('2d');

  // 3. Draw the glowing white symbol on a transparent background
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = 'bold 72px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 18;

  // Draw twice so the core stays crisp while the outer glow builds up
  if(dieNum){
    console.log("DIE NUM: "+String(symbol));
    ctx.fillText(String(symbol), canvas.width / 2, canvas.height / 2);
    ctx.fillText(String(symbol), canvas.width / 2, canvas.height / 2);
  }
  else{
    ctx.fillText(String.fromCodePoint(symbol), canvas.width / 2, canvas.height / 2);
    ctx.fillText(String.fromCodePoint(symbol), canvas.width / 2, canvas.height / 2);
  }
  
  // 4. Wrap the HTML canvas in a Three.js texture
  return new THREE.CanvasTexture(canvas);
}


var particles = [];
const count = 100;
const die_radius = 1;

function MakeParticles() {
  for (let i = 0; i < count; i++) {
    particles[i] = {
      radius: RandBetween(die_radius*1.2,die_radius*1.2),
      angle: RandBetween(0,2*Math.PI),
      angular_speed: RandBetween(.5, 1.0),
      tilt_quaternion: new THREE.Quaternion().random(),
      phase: RandBetween(0, 2*Math.PI)
    };
  }
}

function RandBetween(min,max)
{
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function on_each_frame(dt, roll_speed_factor, now) {

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    p.angle += p.angular_speed * roll_speed_factor * dt;

    //# Point on a flat circle, then rotated into this particle's tilted orbital plane
    const local_pos = new THREE.Vector3(
      Math.cos(p.angle) * p.radius,
      0,
      Math.sin(p.angle) * p.radius
    );
    const world_pos = local_pos.clone().applyQuaternion(p.tilt_quaternion);
    //positions[i] = world_pos;
    geo.attributes.position.setXYZ(i, world_pos.x, world_pos.y, world_pos.z);
    //# Subtle twinkle + fade out cleanly as roll_speed_factor drops to 0
    const twinkle = 0.65 + 0.35 * Math.sin(now * 6 + p.phase);
    geo.attributes.color.setXYZ(geo.attributes.color.getX(i)*twinkle, geo.attributes.color.getY(i)*twinkle, geo.attributes.color.getZ(i) * twinkle);
    //colors[i] = base_die_color * twinkle * roll_speed_factor;
  }

  geo.attributes.position.needsUpdate = true;
  geo.attributes.color.needsUpdate = true;
}

function createD20(){
  const pointsMaterial = new THREE.PointsMaterial({
   color: 0x00ffff,
    size: 0.12,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const positions = new Float32Array(count * 3)   //       # raw flat list: [x0,y0,z0, x1,y1,z1, ...]
  const colors = new Float32Array(count*3)

  const geo = new THREE.BufferGeometry()
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3))
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  const sparks = new THREE.Points(geo, pointsMaterial)

  MakeParticles();

  const geometry = new THREE.IcosahedronGeometry(die_radius, 0);

  const die = CreateDie(geometry, 0x00ffff);
  die.add(sparks);
  return die;
}


function animate(now) {
  requestAnimationFrame(animate);

  const dt = (now - lastTime) / 1000;
  lastTime = now;

  lerpTimeCur += dt / lerpTimeSlow;
  lerpTimeCur = Math.min(1, lerpTimeCur);

  lerpVal = clampedLerp(slowDown ? 1 : 0, slowDown ? 0 : 1, lerpTimeCur);

  // if (slowDown) {
  //   // Cubic ease-out: starts moving immediately, then gently settles to a stop
  //   const eased = 1 - Math.pow(1 - lerpTimeCur, 3);
  //   console.log("SLOWING DOWN EASE: "+eased);
  //   dice.forEach((die) => {
  //     die.quaternion.slerpQuaternions(
  //       die.userData.startQuat,
  //       die.userData.targetQuat,
  //       eased
  //     );
  //     if(die.userData.hiddenRune){
  //       console.log("NEW OPACITY RUNE SLOW: "+clampedLerp(0,1,eased));
  //       die.userData.hiddenRune.material.opacity=clampedLerp(1,0,eased);
  //     }
  //     if(die.userData.dieNumDecal){
  //       die.userData.dieNumDecal.material.opacity=clampedLerp(0,1,eased);
  //     }
  //   });
  // } else {
  //   const eased = 1 - Math.pow(1 - lerpTimeCur, 3);

  //   dice.forEach((die) => {
  //     die.rotation.x += 0.6 * dt * eased;
  //     die.rotation.y += 1.0 * dt * eased;
  //     if(die.userData.hiddenRune){
  //       console.log("NEW OPACITY RUNE NO SLOW: "+clampedLerp(0,1,eased));
  //       die.userData.hiddenRune.material.opacity=clampedLerp(0,1,eased);
  //     }
  //     if(die.userData.dieNumDecal){
  //       die.userData.dieNumDecal.material.opacity=clampedLerp(1,0,eased);
  //       console.log("DIE NUM DECAL OPACITY: "+die.userData.dieNumDecal.material.opacity);
  //       if(die.userData.dieNumDecal.material.opacity==0){
  //         die.remove(die.userData.dieNumDecal);
  //         die.userData.dieNumDecal.geometry.dispose();
  //         die.userData.dieNumDecal.material.dispose();
  //         die.userData.dieNumDecal = null;
  //       }
  //     }
      
  //   });    
  // }
  // on_each_frame(dt, 1, now);
  //console.log('Children on die:', die.children.length);
  orrery.update(dt, now / 1000, camera)
  crystal.update(dt, now / 1000, camera)
  flux.update(dt, now / 1000, camera)
  renderer.render(scene, camera);
}

// const scene = new THREE.Scene();
// scene.background = new THREE.Color(0x000000);

// // 2. Camera
// const camera = new THREE.PerspectiveCamera(
//   50,
//   window.innerWidth / window.innerHeight,
//   0.1,
//   100
// );
// camera.position.z = 5;

// // 3. Renderer
// const renderer = new THREE.WebGLRenderer({ antialias: true });
// renderer.setSize(window.innerWidth, window.innerHeight);
// renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
// document.body.appendChild(renderer.domElement);

// const orrery  = createArcaneOrrery(runeTextures, 0x00ffff)
const crystal = createManaCrystal(0x00ffff)
const flux    = createFluxCore(0x00ffff)

//scene.add(orrery.group)
//scene.add(crystal.group)
//scene.add(flux.group)

//requestAnimationFrame(animate);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);

// 2. Camera
const camera = new THREE.PerspectiveCamera(
  50,
  window.innerWidth / window.innerHeight,
  0.1,
  100
);
camera.position.z = 5;

// 3. Renderer
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

// 4. Groups
const masterParent = new THREE.Group();
const dieParent = new THREE.Group();
const idleParent = new THREE.Group();

masterParent.add(idleParent);
masterParent.add(dieParent);

const orrery = createArcaneOrrery(runeTextures, 0x00ffff);
idleParent.add(orrery.group);

scene.add(masterParent);

// Frees GPU memory for everything inside a group while keeping the group itself
function clearGroupChildren(parentGroup) {
  while (parentGroup.children.length > 0) {
    const child = parentGroup.children[0];

    child.traverse((obj) => {
      if (obj.geometry && !obj.geometry.userData?.shared) {
        obj.geometry.dispose();
      }

      if (obj.material) {
        const materials = Array.isArray(obj.material)
          ? obj.material
          : [obj.material];

        for (const mat of materials) {
          for (const value of Object.values(mat)) {
            if (value && value.isTexture && !value.userData?.shared) {
              value.dispose();
            }
          }
          if (!mat.userData?.shared) {
            mat.dispose();
          }
        }
      }
    });

    parentGroup.remove(child);
  }
}

function showIdleScreen() {
  idleParent.visible = true;
  clearGroupChildren(dieParent);
}

function showRollingDie(){
  orrery.group.visible=false;
  const die = createD20();
  dieParent.add(die);
}

function showNumberedDie(){
  slowDown = !slowDown;
  lerpTimeCur = 0;
  dieParent.forEach((die) => prepareSlowdown(die, camera));
}

function connectRigSocket() {
  const ws = new WebSocket("ws://localhost:8765");

  ws.onmessage = (event) => {
    const data = JSON.parse(event.data);

    if (data.state === "idle") {
      showIdleScreen();            // <-- your Three.js idle animation
    } else if (data.state === "rolling") {
      showRollingDie();            // <-- your in-progress rune die
    } else if (data.state === "result") {
      showNumberedDie(data.value); // <-- your settled die with number (1–20)
    }
  };

  // Auto-reconnect if Python restarts after Chromium is already open
  ws.onclose = () => setTimeout(connectRigSocket, 1000);
}

connectRigSocket();

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  document.addEventListener('keydown', (event) => {
    console.log('Key pressed:', event.key);

    if (event.key === 'Enter') {
      slowDown = !slowDown;
      lerpTimeCur = 0;
      if (slowDown) {
        console.log("SLOWING DOWN");
        dice.forEach((die) => prepareSlowdown(die, camera));
      }
      else{
      // if(die.userData.dieNumDecal){
      //   die.userData.dieNumDecal.geometry.dispose();
      //   die.userData.dieNumDecal.material.dispose();
      //   die.userData.dieNumDecal = null;
      // }
      //die.userData.hiddenRune.material.opacity=1;
      }
    }
  });
  requestAnimationFrame(animate);