import * as THREE from 'three';

export function createArcaneOrrery(runeTextures = [], accentColor = 0x00ffff) {
  const root = new THREE.Group();

  // 1. Pulsing core
  const coreGroup = new THREE.Group();
  const coreMesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.45, 0),
    new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    })
  );
  const coreWire = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.52, 0)),
    new THREE.LineBasicMaterial({ color: accentColor })
  );
  coreGroup.add(coreMesh, coreWire);
  root.add(coreGroup);

  // 2. Three nested gimbal rings
  const rings = [];
  const ringConfigs = [
    { radius: 1.0, tube: 0.018, speed: { x: 0.9, y: 0.4, z: 0.2 }, init: [0.4, 0.2, 0.0] },
    { radius: 1.35, tube: 0.015, speed: { x: -0.5, y: 0.7, z: -0.3 }, init: [1.1, 0.6, 0.5] },
    { radius: 1.7, tube: 0.012, speed: { x: 0.2, y: -0.35, z: 0.5 }, init: [0.3, 1.4, 1.0] },
  ];

  const ringMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  ringConfigs.forEach((cfg) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(cfg.radius, cfg.tube, 12, 48),
      ringMat
    );
    ring.rotation.set(cfg.init[0], cfg.init[1], cfg.init[2]);
    ring.userData.speed = cfg.speed;
    root.add(ring);
    rings.push(ring);
  });

  // 3. Orbiting rune belt (reuses your existing runeTextures)
  const runeRing = new THREE.Group();
  const runePlanes = [];
  if (runeTextures.length > 0) {
    const runeCount = 8;
    const runeGeo = new THREE.PlaneGeometry(0.32, 0.32);

    for (let i = 0; i < runeCount; i++) {
      const angle = (i / runeCount) * Math.PI * 2;
      const mat = new THREE.MeshBasicMaterial({
        map: runeTextures[i % runeTextures.length],
        color: 0xffffff,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const plane = new THREE.Mesh(runeGeo, mat);
      plane.position.set(Math.cos(angle) * 1.35, 0, Math.sin(angle) * 1.35);
      runeRing.add(plane);
      runePlanes.push(plane);
    }
  }
  root.add(runeRing);

  // 4. Three outer orbiting mana shards
  const nodes = [];
  const nodeGeo = new THREE.OctahedronGeometry(0.09, 0);
  const nodeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  for (let i = 0; i < 3; i++) {
    const node = new THREE.Mesh(nodeGeo, nodeMat);
    node.userData = {
      angle: i * ((Math.PI * 2) / 3),
      radius: 2.0,
      tiltQuat: new THREE.Quaternion().random(),
    };
    root.add(node);
    nodes.push(node);
  }

  const tempPos = new THREE.Vector3();

  function update(dt, nowSec, camera) {
    root.position.y = Math.sin(nowSec * 1.2) * 0.12;

    const pulse = 1.0 + 0.08 * Math.sin(nowSec * 2.4);
    coreGroup.scale.setScalar(pulse);
    coreGroup.rotation.y += 0.8 * dt;
    coreGroup.rotation.x -= 0.4 * dt;

    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      r.rotation.x += r.userData.speed.x * dt;
      r.rotation.y += r.userData.speed.y * dt;
      r.rotation.z += r.userData.speed.z * dt;
    }

    runeRing.rotation.y -= 0.45 * dt;
    runeRing.rotation.z = Math.sin(nowSec * 0.6) * 0.35;
    if (camera) {
      for (let i = 0; i < runePlanes.length; i++) {
        runePlanes[i].lookAt(camera.position);
      }
    }

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      n.userData.angle += 1.4 * dt;
      tempPos
        .set(
          Math.cos(n.userData.angle) * n.userData.radius,
          0,
          Math.sin(n.userData.angle) * n.userData.radius
        )
        .applyQuaternion(n.userData.tiltQuat);
      n.position.copy(tempPos);
      n.rotation.y += 3.0 * dt;
    }
  }

  return { group: root, update };
}