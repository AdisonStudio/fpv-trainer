import * as THREE from 'three';
import { grassTexture, padTexture } from './textures';

export const GRASS = { flyable: 200, ground: 800, pad: 2 } as const;

function trees(): THREE.InstancedMesh {
  // Ring of simple trees outside the flyable area, for depth cues in the goggle view.
  const count = 90;
  const mesh = new THREE.InstancedMesh(
    new THREE.ConeGeometry(2.5, 9, 7),
    new THREE.MeshLambertMaterial({ color: '#2f5a2a' }),
    count,
  );
  const m = new THREE.Matrix4();
  let seed = 11;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + rand() * 0.05;
    const r = 140 + rand() * 120;
    const s = 0.7 + rand() * 0.8;
    m.makeScale(s, s, s).setPosition(Math.cos(angle) * r, 4.5 * s, Math.sin(angle) * r);
    mesh.setMatrixAt(i, m);
  }
  return mesh;
}

function boundary(): THREE.Group {
  const group = new THREE.Group();
  const h = GRASS.flyable / 2;
  const pts = [[-h, -h], [h, -h], [h, h], [-h, h]].map(([x, z]) => new THREE.Vector3(x, 0.03, z));
  group.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#ffffff' })));
  const poleMat = new THREE.MeshLambertMaterial({ color: '#ff7a1a' });
  for (const p of pts) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 4), poleMat);
    pole.position.set(p.x, 2, p.z);
    group.add(pole);
  }
  return group;
}

/** Open grass field: 200 × 200 m flyable, takeoff pad at the origin with a forward arrow. */
export function buildGrass(): THREE.Group {
  const group = new THREE.Group();
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(GRASS.ground, GRASS.ground),
    new THREE.MeshLambertMaterial({ map: grassTexture(GRASS.ground / 4) }),
  );
  ground.rotation.x = -Math.PI / 2;
  const pad = new THREE.Mesh(
    new THREE.PlaneGeometry(GRASS.pad, GRASS.pad),
    new THREE.MeshLambertMaterial({ map: padTexture() }),
  );
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.01;
  group.add(ground, pad, boundary(), trees());
  return group;
}
