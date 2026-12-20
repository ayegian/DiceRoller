import * as THREE from 'three';

export function createFluxCore(accentColor = 0x00ffff) {
  const root = new THREE.Group();

  // 1. Dormant d20 wireframe + pulsing nucleus
  const ghostD20 = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.45, 0)),
    new THREE.LineBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.6,
    })
  );
  const nucleus = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.14, 0),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  root.add(ghostD20, nucleus);

  // 2. Six dipole magnetic field planes (12 lobes)
  const loopCount = 6;
  const loopRadius = 0.85;
  const cage = new THREE.Group();
  const ringGeo = new THREE.TorusGeometry(loopRadius, 0.008, 8, 48);
  const ringMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    transparent: true,
    opacity: 0.35,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  for (let i = 0; i < loopCount; i++) {
    const yaw = (i / loopCount) * Math.PI;
    const loopHolder = new THREE.Group();
    loopHolder.rotation.y = yaw;

    for (const side of [-1, 1]) {
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.x = side * loopRadius;
      loopHolder.add(ring);
    }
    cage.add(loopHolder);
  }
  root.add(cage);

  // 3. Charge pulses streaming up through the center and looping down the outside
  const pulseCount = 36;
  const pulses = [];
  for (let i = 0; i < pulseCount; i++) {
    pulses.push({
      yaw: (Math.floor(i / 6) / loopCount) * Math.PI,
      side: i % 2 === 0 ? 1 : -1,
      t: Math.random() * Math.PI * 2,
      speed: 1.6 + Math.random() * 1.0,
    });
  }

  const pulsePositions = new Float32Array(pulseCount * 3);
  const pulseGeo = new THREE.BufferGeometry();
  pulseGeo.setAttribute('position', new THREE.BufferAttribute(pulsePositions, 3));

  const pulsePoints = new THREE.Points(
    pulseGeo,
    new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.09,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  cage.add(pulsePoints);

  const posAttr = pulseGeo.attributes.position;

  function update(dt, nowSec) {
    cage.rotation.y += 0.35 * dt;
    cage.rotation.z = Math.sin(nowSec * 0.7) * 0.22;

    ghostD20.rotation.x += 0.3 * dt;
    ghostD20.rotation.y -= 0.5 * dt;
    nucleus.scale.setScalar(1.0 + 0.15 * Math.sin(nowSec * 4.0));

    for (let i = 0; i < pulses.length; i++) {
      const p = pulses[i];
      p.t += p.speed * dt;

      const localX = p.side * (loopRadius + Math.cos(p.t) * loopRadius);
      const localY = -Math.sin(p.t) * loopRadius;

      const x = localX * Math.cos(p.yaw);
      const z = -localX * Math.sin(p.yaw);
      posAttr.setXYZ(i, x, localY, z);
    }

    posAttr.needsUpdate = true;
  }

  return { group: root, update };
}