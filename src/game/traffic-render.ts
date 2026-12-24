import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BiomeId } from '../core/types';
import { sampleRelativeRoadOffset, type RoadSample } from './road-math';
import type { TrafficSimCar } from './physics';

function coloredGeo(geo: THREE.BufferGeometry, colorHex: string, matrix: THREE.Matrix4): THREE.BufferGeometry {
  let g = geo.clone();
  if (g.index) g = g.toNonIndexed();
  g.applyMatrix4(matrix);
  const count = g.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color(colorHex);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

function mergeColored(parts: Array<{ geo: THREE.BufferGeometry; color: string; matrix: THREE.Matrix4 }>): THREE.BufferGeometry {
  const geos = parts.map(p => coloredGeo(p.geo, p.color, p.matrix));
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return merged ?? new THREE.BufferGeometry();
}

function trs(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1)
  );
}

/** Low-poly multi-spoke alloy rim + brake disc (vertex-coloured single geometry). */
function buildRimGeometry(): THREE.BufferGeometry {
  const parts: Array<{ geo: THREE.BufferGeometry; color: string; matrix: THREE.Matrix4 }> = [
    // Outer rim lip (torus axis rotated onto X)
    { geo: new THREE.TorusGeometry(0.185, 0.022, 4, 12), color: '#cbd5e1', matrix: trs(0, 0, 0, 0, Math.PI / 2, 0) },
    // Hub
    { geo: new THREE.CylinderGeometry(0.062, 0.062, 0.28, 8), color: '#e2e8f0', matrix: trs(0, 0, 0, 0, 0, Math.PI / 2) },
    // Brake disc
    { geo: new THREE.CylinderGeometry(0.132, 0.132, 0.024, 10), color: '#7c8a9b', matrix: trs(0.085, 0, 0, 0, 0, Math.PI / 2) }
  ];
  // 5 full-diameter bars -> 10 radial spokes (12 tris each)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI;
    parts.push({
      geo: new THREE.BoxGeometry(0.13, 0.05, 0.345),
      color: i % 2 === 0 ? '#b8c3d1' : '#9aa7b8',
      matrix: trs(0, 0, 0, a, 0, 0)
    });
  }
  return mergeColored(parts);
}

/**
 * Low-draw-call InstancedMesh renderer for all 40+ active highway vehicles.
 * Multi-part silhouettes (hull, greenhouse, roof, bumper trim, alloy wheels,
 * paired head/tail lamps) at ~11 draw calls regardless of traffic density.
 */
export class TrafficRenderer {
  public readonly group = new THREE.Group();
  private bodyMesh: THREE.InstancedMesh;
  private trimMesh: THREE.InstancedMesh;
  private roofMesh: THREE.InstancedMesh;
  private cabinMesh: THREE.InstancedMesh;
  private shadowMesh: THREE.InstancedMesh;
  private tailMesh: THREE.InstancedMesh;
  private headMesh: THREE.InstancedMesh;
  private blinkLeftMesh: THREE.InstancedMesh;
  private blinkRightMesh: THREE.InstancedMesh;
  private wheelMesh: THREE.InstancedMesh;
  private hubMesh: THREE.InstancedMesh;

  private readonly dummy = new THREE.Object3D();
  private readonly colorTmp = new THREE.Color();
  private readonly tmpRoad: RoadSample = { x: 0, y: 0, dx: 0, dy: 0 };
  private readonly capacity: number;

  constructor(capacity = 48) {
    this.capacity = capacity;

    const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.42, envMapIntensity: 1.1 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#1a212b', roughness: 0.62, metalness: 0.25 });
    const cabinMat = new THREE.MeshStandardMaterial({
      color: '#122338', roughness: 0.1, metalness: 0.72, envMapIntensity: 1.5
    });
    const shadowMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.42, depthWrite: false });
    const tailMat = new THREE.MeshBasicMaterial({ color: '#ff2e43', toneMapped: false });
    const headMat = new THREE.MeshBasicMaterial({ color: '#fff7d6', toneMapped: false });
    const blinkMat = new THREE.MeshBasicMaterial({ color: '#ffb703', toneMapped: false });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#11151b', roughness: 0.92, metalness: 0.02 });
    const hubMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.85, envMapIntensity: 1.3 });

    // Beveled 1-segment rounded cubes keep the vehicle silhouettes soft at a
    // fraction of the triangle cost of high-segment rounded boxes (108 vs 588 tris).
    const unitRounded = new RoundedBoxGeometry(1, 1, 1, 1, 0.16);
    const unitSoft = new THREE.BoxGeometry(1, 1, 1);
    const unitLight = new THREE.BoxGeometry(1, 1, 1);

    this.bodyMesh = new THREE.InstancedMesh(unitRounded, bodyMat, capacity * 2);
    this.trimMesh = new THREE.InstancedMesh(unitSoft, trimMat, capacity * 2);
    this.roofMesh = new THREE.InstancedMesh(unitRounded, bodyMat, capacity);
    this.cabinMesh = new THREE.InstancedMesh(unitRounded, cabinMat, capacity * 2);
    this.shadowMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), shadowMat, capacity);
    this.tailMesh = new THREE.InstancedMesh(unitLight, tailMat, capacity * 2);
    this.headMesh = new THREE.InstancedMesh(unitLight, headMat, capacity * 2);
    this.blinkLeftMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.24, 0.16, 0.1), blinkMat, capacity);
    this.blinkRightMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.24, 0.16, 0.1), blinkMat, capacity);
    this.wheelMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.24, 10).rotateZ(Math.PI / 2),
      tireMat,
      capacity * 4
    );
    this.hubMesh = new THREE.InstancedMesh(buildRimGeometry(), hubMat, capacity * 4);

    for (const m of [
      this.bodyMesh, this.trimMesh, this.roofMesh, this.cabinMesh, this.shadowMesh,
      this.tailMesh, this.headMesh, this.blinkLeftMesh, this.blinkRightMesh, this.wheelMesh, this.hubMesh
    ]) {
      m.frustumCulled = false;
      m.count = 0;
      this.group.add(m);
    }
  }

  public update(cars: readonly TrafficSimCar[], playerS: number, playerX: number, biome: BiomeId, timeSec: number): void {
    const d = this.dummy;
    const blinkOn = Math.floor(timeSec * 4.4) % 2 === 0;
    let idx = 0;
    let bodyCount = 0;
    let trimCount = 0;
    let roofCount = 0;
    let cabinCount = 0;
    let tailCount = 0;
    let headCount = 0;
    let blinkLCount = 0;
    let blinkRCount = 0;

    for (let i = 0; i < cars.length && idx < this.capacity; i++) {
      const c = cars[i];
      if (!c.active) continue;

      const id = c.archetype.id;
      const isOncoming = c.direction === -1;
      const isBus = id === 'bus';
      const isTruck = id === 'truck';
      const isTall = isBus || isTruck;
      const isPickup = id === 'pickup';
      const isCoupe = id === 'coupe';
      const isSuv = id === 'suv';

      const ds = c.s - playerS;
      sampleRelativeRoadOffset(c.s, playerS, biome, this.tmpRoad);

      const cx = this.tmpRoad.x - playerX + c.x;
      const cy = this.tmpRoad.y;
      const cz = -ds;
      const yaw = Math.atan2(this.tmpRoad.dx, 1) + (isOncoming ? Math.PI : 0);
      const sinY = Math.sin(yaw);
      const cosY = Math.cos(yaw);
      // Local vehicle offsets are rotated by yaw; vehicle forward is local -Z.

      const w = c.archetype.width;
      const l = c.archetype.length;
      const h = c.archetype.height;
      const color = c.color;
      this.colorTmp.set(color);

      let wheelR = 0.32;
      let wheelScale = 1;
      let axleZ = l * 0.3;
      let lightY = cy + 0.86;
      let tailY = cy + 0.86;
      let blinkLx = w * 0.42;
      let tailZ = l * 0.5 + 0.06;
      let blinkY = tailY;

      if (isTall) {
        wheelR = isBus ? 0.48 : 0.46;
        wheelScale = wheelR / 0.32;
        axleZ = l * 0.3;

        if (isTruck) {
          const cabL = l * 0.24;
          const cabH = h * 0.6;
          const cabZ = -l * 0.5 + cabL * 0.5 + 0.1;
          const cargoL = l * 0.68;
          const cargoH = h * 0.72;
          const cargoZ = l * 0.5 - cargoL * 0.5 - 0.06;
          const cabBottom = 0.72;
          const cargoBottom = 0.86;

          // Cab
          d.position.set(cx + cabZ * sinY, cy + cabBottom + cabH * 0.5, cz + cabZ * cosY);
          d.rotation.set(0, yaw, 0);
          d.scale.set(w, cabH, cabL);
          d.updateMatrix();
          this.bodyMesh.setMatrixAt(bodyCount, d.matrix);
          this.bodyMesh.setColorAt(bodyCount, this.colorTmp);
          bodyCount++;

          // Cargo box
          d.position.set(cx + cargoZ * sinY, cy + cargoBottom + cargoH * 0.5, cz + cargoZ * cosY);
          d.scale.set(w, cargoH, cargoL);
          d.updateMatrix();
          this.bodyMesh.setMatrixAt(bodyCount, d.matrix);
          this.bodyMesh.setColorAt(bodyCount, this.colorTmp);
          bodyCount++;

          // Cab glass band (slightly wider so it reads on sides + windscreen)
          d.position.set(cx + (cabZ - 0.06) * sinY, cy + cabBottom + cabH * 0.69, cz + (cabZ - 0.06) * cosY);
          d.scale.set(w * 1.025, cabH * 0.3, cabL * 0.86);
          d.updateMatrix();
          this.cabinMesh.setMatrixAt(cabinCount++, d.matrix);

          // Roof deflector
          d.position.set(cx + cabZ * sinY, cy + cabBottom + cabH + 0.06, cz + cabZ * cosY);
          d.scale.set(w * 0.86, 0.16, cabL * 0.7);
          d.updateMatrix();
          this.roofMesh.setMatrixAt(roofCount, d.matrix);
          this.roofMesh.setColorAt(roofCount, this.colorTmp);
          roofCount++;

          // Front bumper + rear underride guard
          d.position.set(cx + (-l * 0.5 - 0.04) * sinY, cy + 0.52, cz + (-l * 0.5 - 0.04) * cosY);
          d.scale.set(w * 0.99, 0.34, 0.22);
          d.updateMatrix();
          this.trimMesh.setMatrixAt(trimCount++, d.matrix);
          d.position.set(cx + (l * 0.5 + 0.04) * sinY, cy + 0.56, cz + (l * 0.5 + 0.04) * cosY);
          d.scale.set(w * 0.94, 0.22, 0.18);
          d.updateMatrix();
          this.trimMesh.setMatrixAt(trimCount++, d.matrix);

          lightY = cy + 0.9;
          tailY = cy + 1.0;
          tailZ = l * 0.5 + 0.08;
          blinkLx = w * 0.43;
          blinkY = tailY;
        } else {
          // Bus: one long body shell with wraparound window band + roof AC pod
          const bodyH = h * 0.86;
          const bodyBottom = 0.42;
          d.position.set(cx, cy + bodyBottom + bodyH * 0.5, cz);
          d.rotation.set(0, yaw, 0);
          d.scale.set(w, bodyH, l);
          d.updateMatrix();
          this.bodyMesh.setMatrixAt(bodyCount, d.matrix);
          this.bodyMesh.setColorAt(bodyCount, this.colorTmp);
          bodyCount++;

          d.position.set(cx, cy + bodyBottom + bodyH * 0.68, cz);
          d.scale.set(w * 1.018, h * 0.25, l * 0.9);
          d.updateMatrix();
          this.cabinMesh.setMatrixAt(cabinCount++, d.matrix);

          d.position.set(cx + l * 0.14 * sinY, cy + bodyBottom + bodyH + 0.08, cz + l * 0.14 * cosY);
          d.scale.set(w * 0.5, 0.18, l * 0.22);
          d.updateMatrix();
          this.roofMesh.setMatrixAt(roofCount, d.matrix);
          this.roofMesh.setColorAt(roofCount, this.colorTmp);
          roofCount++;

          d.position.set(cx + (-l * 0.5 - 0.05) * sinY, cy + 0.54, cz + (-l * 0.5 - 0.05) * cosY);
          d.scale.set(w * 0.98, 0.32, 0.22);
          d.updateMatrix();
          this.trimMesh.setMatrixAt(trimCount++, d.matrix);
          d.position.set(cx + (l * 0.5 + 0.05) * sinY, cy + 0.58, cz + (l * 0.5 + 0.05) * cosY);
          d.scale.set(w * 0.96, 0.26, 0.2);
          d.updateMatrix();
          this.trimMesh.setMatrixAt(trimCount++, d.matrix);

          lightY = cy + 0.98;
          tailY = cy + 1.0;
          tailZ = l * 0.5 + 0.09;
          blinkLx = w * 0.4;
          blinkY = cy + 0.86;
        }
      } else {
        // Passenger cars: compact / sedan / coupe / SUV / pickup
        wheelR = isCoupe ? 0.33 : isSuv || isPickup ? 0.37 : 0.32;
        wheelScale = wheelR / 0.32;
        axleZ = l * (isPickup ? 0.33 : 0.3);

        const bodyBottom = isCoupe ? 0.22 : isSuv || isPickup ? 0.3 : 0.26;
        const hullH = h * (isPickup ? 0.48 : isCoupe ? 0.5 : 0.52);
        const hullTop = bodyBottom + hullH;
        const cabH = h * (isPickup ? 0.34 : isSuv ? 0.36 : 0.34);
        const cabL = l * (id === 'compact' ? 0.58 : isCoupe ? 0.44 : isSuv ? 0.66 : isPickup ? 0.36 : 0.5);
        const cabZ = l * (isPickup ? -0.16 : isCoupe ? 0.02 : isSuv ? 0.03 : id === 'compact' ? 0.06 : 0.04);

        // Lower hull
        d.position.set(cx, cy + bodyBottom + hullH * 0.5, cz);
        d.rotation.set(0, yaw, 0);
        d.scale.set(w, hullH, l);
        d.updateMatrix();
        this.bodyMesh.setMatrixAt(bodyCount, d.matrix);
        this.bodyMesh.setColorAt(bodyCount, this.colorTmp);
        bodyCount++;

        // Greenhouse
        d.position.set(cx + cabZ * sinY, cy + hullTop - 0.05 + cabH * 0.5, cz + cabZ * cosY);
        d.scale.set(w * 0.86, cabH, cabL);
        d.updateMatrix();
        this.cabinMesh.setMatrixAt(cabinCount++, d.matrix);

        // Body-colored roof cap
        d.position.set(cx + cabZ * sinY, cy + hullTop - 0.05 + cabH - 0.01, cz + cabZ * cosY);
        d.scale.set(w * 0.8, h * 0.07, cabL * 0.88);
        d.updateMatrix();
        this.roofMesh.setMatrixAt(roofCount, d.matrix);
        this.roofMesh.setColorAt(roofCount, this.colorTmp);
        roofCount++;

        // Bumpers
        const bumperY = cy + bodyBottom + hullH * 0.22;
        d.position.set(cx + (-l * 0.5 - 0.035) * sinY, bumperY, cz + (-l * 0.5 - 0.035) * cosY);
        d.scale.set(w * 0.95, 0.17, 0.18);
        d.updateMatrix();
        this.trimMesh.setMatrixAt(trimCount++, d.matrix);
        d.position.set(cx + (l * 0.5 + 0.035) * sinY, bumperY, cz + (l * 0.5 + 0.035) * cosY);
        d.scale.set(w * 0.95, 0.17, 0.18);
        d.updateMatrix();
        this.trimMesh.setMatrixAt(trimCount++, d.matrix);

        // Pickup bed rail (dark tonneau strip)
        if (isPickup) {
          d.position.set(cx + (l * 0.24) * sinY, cy + hullTop + 0.015, cz + (l * 0.24) * cosY);
          d.scale.set(w * 0.84, 0.05, l * 0.4);
          d.updateMatrix();
          this.trimMesh.setMatrixAt(trimCount++, d.matrix);
        }

        lightY = cy + 0.3 + hullH * 0.68;
        tailY = cy + 0.3 + hullH * 0.68;
        tailZ = l * 0.5 + 0.06;
        blinkLx = w * 0.43;
        blinkY = tailY;
      }

      // Wheels (4 per vehicle)
      const wheelX = w * 0.5 - (isTall ? 0.1 : 0.075);
      for (let axle = 0; axle < 2; axle++) {
        for (let side = 0; side < 2; side++) {
          const wi = idx * 4 + axle * 2 + side;
          const sign = side ? 1 : -1;
          const lx = sign * wheelX;
          const lzz = (axle ? 1 : -1) * axleZ;
          const worldX = cx + lx * cosY + lzz * sinY;
          const worldZ = cz - lx * sinY + lzz * cosY;
          d.position.set(worldX, cy + wheelR + 0.005, worldZ);
          d.rotation.set(0, yaw, 0);
          d.scale.set(wheelScale, wheelScale, wheelScale);
          d.updateMatrix();
          this.wheelMesh.setMatrixAt(wi, d.matrix);
          this.hubMesh.setMatrixAt(wi, d.matrix);
        }
      }

      // Ground contact blob shadow
      d.position.set(cx, cy + 0.035, cz);
      d.rotation.set(-Math.PI / 2, 0, yaw);
      d.scale.set(w * 1.26, l * 1.07, 1);
      d.updateMatrix();
      this.shadowMesh.setMatrixAt(idx, d.matrix);

      // Paired tail lamps (rear local +Z)
      const tailLx = w * 0.31;
      const tailW = w * 0.2;
      for (let side = 0; side < 2; side++) {
        const sign = side ? 1 : -1;
        const lx = sign * tailLx;
        const worldX = cx + lx * cosY + tailZ * sinY;
        const worldZ = cz - lx * sinY + tailZ * cosY;
        d.position.set(worldX, tailY, worldZ);
        d.rotation.set(0, yaw, 0);
        d.scale.set(tailW, c.braking ? 0.19 : 0.11, 0.08);
        d.updateMatrix();
        this.tailMesh.setMatrixAt(tailCount++, d.matrix);
      }

      // Paired headlamps (front local -Z)
      const headZ = -l * 0.5 - 0.06;
      const headW = w * 0.23;
      const headH = isTall ? 0.13 : 0.1;
      for (let side = 0; side < 2; side++) {
        const sign = side ? 1 : -1;
        const lx = sign * w * 0.32;
        const worldX = cx + lx * cosY + headZ * sinY;
        const worldZ = cz - lx * sinY + headZ * cosY;
        d.position.set(worldX, lightY, worldZ);
        d.rotation.set(0, yaw, 0);
        d.scale.set(headW, headH, 0.07);
        d.updateMatrix();
        this.headMesh.setMatrixAt(headCount++, d.matrix);
      }

      // Blinkers while changing lane / yielding
      if (blinkOn && (c.blinkTimer > 0 || c.laneShiftProgress < 1)) {
        const shiftDir = c.targetLane - c.lane;
        const lx = shiftDir < 0 ? -blinkLx : blinkLx;
        const worldX = cx + lx * cosY + (tailZ + 0.03) * sinY;
        const worldZ = cz - lx * sinY + (tailZ + 0.03) * cosY;
        d.position.set(worldX, blinkY, worldZ);
        d.rotation.set(0, yaw, 0);
        d.scale.set(1, 1, 1);
        d.updateMatrix();
        if (shiftDir < 0) this.blinkLeftMesh.setMatrixAt(blinkLCount++, d.matrix);
        else this.blinkRightMesh.setMatrixAt(blinkRCount++, d.matrix);
      }

      idx++;
    }

    this.bodyMesh.count = bodyCount;
    this.trimMesh.count = trimCount;
    this.roofMesh.count = roofCount;
    this.cabinMesh.count = cabinCount;
    this.shadowMesh.count = idx;
    this.tailMesh.count = tailCount;
    this.headMesh.count = headCount;
    this.blinkLeftMesh.count = blinkLCount;
    this.blinkRightMesh.count = blinkRCount;
    this.wheelMesh.count = idx * 4;
    this.hubMesh.count = idx * 4;

    for (const m of [
      this.bodyMesh, this.trimMesh, this.roofMesh, this.cabinMesh, this.shadowMesh,
      this.tailMesh, this.headMesh, this.blinkLeftMesh, this.blinkRightMesh, this.wheelMesh, this.hubMesh
    ]) {
      m.instanceMatrix.needsUpdate = true;
    }
    if (this.bodyMesh.instanceColor) this.bodyMesh.instanceColor.needsUpdate = true;
    if (this.roofMesh.instanceColor) this.roofMesh.instanceColor.needsUpdate = true;
  }
}
