import * as THREE from 'three';
import { BALLOONS, CROSS_TREES, FIELD_HALF, FIELD_TREES, GRASS_START, randomGreen, seeded, TREE_HEIGHT_RANGE } from '../physics/obstacles';
import { buildFigure8 } from './figure8-mesh';
import { buildBalloon, buildTree } from './obstacle-meshes';
import { grassTexture, padTexture } from './textures';

export const GRASS = { flyable: 2 * FIELD_HALF, ground: 1600, pad: 2 } as const;

function trees(): THREE.InstancedMesh {
  // Far ring of simple trees outside the flyable area (scenery only, no collision), for depth cues.
  const count = 180;
  const mesh = new THREE.InstancedMesh(
    new THREE.ConeGeometry(2.5, 9, 7),
    new THREE.MeshLambertMaterial(),
    count,
  );
  const m = new THREE.Matrix4();
  const rand = seeded(11);
  const look = seeded(12); // height and colour, apart from the layout
  const [lo, hi] = TREE_HEIGHT_RANGE;
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + rand() * 0.05;
    const r = 2 * (140 + rand() * 120); // 280–520 m, outside the 400 m field
    const s = 0.7 + rand() * 0.8;
    const tall = s * (lo + look() * (hi - lo));
    m.makeScale(s, tall, s).setPosition(Math.cos(angle) * r, 4.5 * tall, Math.sin(angle) * r);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, color.set(randomGreen(look)));
  }
  mesh.userData.shadow = 'receive'; // far outside the sun's shadow area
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

/** Open grass field: 200 × 200 m flyable; a cross of coloured trees in the middle, scattered trees of random height and green, balloons (weeds: `WeedField`, they follow the craft). */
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
  pad.position.set(GRASS_START.x, 0.01, GRASS_START.z);
  group.add(ground, pad, boundary(), trees(), buildFigure8(), ...[...CROSS_TREES, ...FIELD_TREES].map(buildTree), ...BALLOONS.map(buildBalloon));
  return group;
}
