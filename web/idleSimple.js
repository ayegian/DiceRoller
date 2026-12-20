import * as THREE from 'three';

export function createManaCrystal(accentColor = 0x00ffff) {
  const root = new THREE.Group();

  // 1. Stretched central crystal
  const crystalGeo = new THREE.OctahedronGeometry(0.85, 0);
  crystalGeo.scale(0.65, 1.45, 0.65);

  const crystalCore = new THREE.Mesh(
    crystalGeo,
    new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
    })
  );
  const crystalWire = new THREE.LineSegments(
    new THREE.EdgesGeometry(crystalGeo),
    new THREE.LineBasicMaterial({ color: accentColor })
  );

  const crystal = new THREE.Group();
  crystal.add(crystalCore, crystalWire);
  root.add(crystal);

  // 2. Single tilted halo ring
  const haloMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(1.25, 0.015, 12, 64),
    haloMat
  );
  halo.rotation.x = THREE.MathUtils.degToRad(70);
  root.add(halo);

  // 3. Four staggered floating shards
  const shardGeo = new THREE.OctahedronGeometry(0.11, 0);
  shardGeo.scale(0.6, 1.6, 0.6);
  const shardMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const shards = [];

  for (let i = 0; i < 4; i++) {
    const shard = new THREE.Mesh(shardGeo, shardMat);
    shard.userData = {
      angle: i * (Math.PI / 2),
      baseY: i % 2 === 0 ? 0.35 : -0.35,
      phase: i * 1.5,
    };
    root.add(shard);
    shards.push(shard);
  }

  function update(dt, nowSec) {
    root.position.y = Math.sin(nowSec * 1.5) * 0.14;
    crystal.rotation.y += 0.65 * dt;

    halo.rotation.z -= 0.4 * dt;
    halo.rotation.y = Math.sin(nowSec * 0.9) * 0.25;
    haloMat.opacity = 0.55 + 0.25 * Math.sin(nowSec * 2.2);

    for (let i = 0; i < shards.length; i++) {
      const s = shards[i];
      s.userData.angle += 0.55 * dt;
      const a = s.userData.angle;
      s.position.set(
        Math.cos(a) * 1.05,
        s.userData.baseY + Math.sin(nowSec * 2.5 + s.userData.phase) * 0.18,
        Math.sin(a) * 1.05
      );
      s.rotation.y -= 1.8 * dt;
    }
  }

  return { group: root, update };
}