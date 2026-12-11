"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/index.ts
var src_exports = {};
__export(src_exports, {
  Collider: () => Collider,
  Engine: () => Engine,
  RigidBody: () => RigidBody,
  sweep: () => sweep
});
module.exports = __toCommonJS(src_exports);
var import_aabb = require("@voxelize/aabb");
var import_raycast = __toESM(require("@voxelize/raycast"), 1);

// src/collider.ts
var Collider = class {
  constructor() {
    this.aabbs = [];
    this.cells = [];
  }
};

// src/rigid-body.ts
var RigidBody = class {
  constructor(aabb, mass, friction, restitution, gravityMultiplier, stepHeight, onStep, onCollide) {
    this.aabb = aabb;
    this.mass = mass;
    this.friction = friction;
    this.restitution = restitution;
    this.gravityMultiplier = gravityMultiplier;
    this.stepHeight = stepHeight;
    this.onStep = onStep;
    this.onCollide = onCollide;
    this.resting = [0, 0, 0];
    this.velocity = [0, 0, 0];
    this.inFluid = false;
    this.ratioInFluid = 0;
    this.onClimbable = false;
    this.climbableAbove = false;
    this.forces = [0, 0, 0];
    this.impulses = [0, 0, 0];
    this.sleepFrameCount = 10 | 0;
    this.isCliffHanging = false;
    this.isSwimming = false;
    this.fluidDragMultiplier = 1;
    this.fluidBuoyancyMultiplier = 1;
    this.stepGrazeRatio = 0;
    this.setPosition = (p) => {
      this.aabb.setPosition([
        p[0] - this.aabb.width / 2,
        p[1] - this.aabb.height / 2,
        p[2] - this.aabb.depth / 2
      ]);
      this.markActive();
    };
    this.getPosition = () => {
      return [
        this.aabb.minX + this.aabb.width / 2,
        this.aabb.minY + this.aabb.height / 2,
        this.aabb.minZ + this.aabb.depth / 2
      ];
    };
    this.applyForce = (f) => {
      this.forces[0] += f[0];
      this.forces[1] += f[1];
      this.forces[2] += f[2];
      this.markActive();
    };
    this.applyImpulse = (i) => {
      this.impulses[0] += i[0];
      this.impulses[1] += i[1];
      this.impulses[2] += i[2];
      this.markActive();
    };
    this.markActive = () => {
      this.sleepFrameCount = 10 | 0;
    };
    this.airDrag = -1;
    this.fluidDrag = -1;
  }
  get atRestX() {
    return this.resting[0];
  }
  get atRestY() {
    return this.resting[1];
  }
  get atRestZ() {
    return this.resting[2];
  }
};

// src/sweep.ts
function lineToPlane(ux, uy, uz, vx, vy, vz, nx, ny, nz) {
  const NdotU = nx * ux + ny * uy + nz * uz;
  if (NdotU === 0)
    return Infinity;
  return (nx * vx + ny * vy + nz * vz) / NdotU;
}
function between(x, a, b) {
  return x >= a && x <= b;
}
var hit = { h: 1, nx: 0, ny: 0, nz: 0 };
function sweepAABB(self, other, vector) {
  const mx = other.minX - self.maxX;
  const my = other.minY - self.maxY;
  const mz = other.minZ - self.maxZ;
  const mhx = self.width + other.width;
  const mhy = self.height + other.height;
  const mhz = self.depth + other.depth;
  const dx = vector[0];
  const dy = vector[1];
  const dz = vector[2];
  let h = 1, s = 0, nx = 0, ny = 0, nz = 0;
  s = lineToPlane(dx, dy, dz, mx, my, mz, -1, 0, 0);
  if (s >= 0 && dx > 0 && s < h && between(s * dy, my, my + mhy) && between(s * dz, mz, mz + mhz)) {
    h = s;
    nx = -1;
    ny = 0;
    nz = 0;
  }
  s = lineToPlane(dx, dy, dz, mx + mhx, my, mz, 1, 0, 0);
  if (s >= 0 && dx < 0 && s < h && between(s * dy, my, my + mhy) && between(s * dz, mz, mz + mhz)) {
    h = s;
    nx = 1;
    ny = 0;
    nz = 0;
  }
  s = lineToPlane(dx, dy, dz, mx, my, mz, 0, -1, 0);
  if (s >= 0 && dy > 0 && s < h && between(s * dx, mx, mx + mhx) && between(s * dz, mz, mz + mhz)) {
    h = s;
    nx = 0;
    ny = -1;
    nz = 0;
  }
  s = lineToPlane(dx, dy, dz, mx, my + mhy, mz, 0, 1, 0);
  if (s >= 0 && dy < 0 && s < h && between(s * dx, mx, mx + mhx) && between(s * dz, mz, mz + mhz)) {
    h = s;
    nx = 0;
    ny = 1;
    nz = 0;
  }
  s = lineToPlane(dx, dy, dz, mx, my, mz, 0, 0, -1);
  if (s >= 0 && dz > 0 && s < h && between(s * dx, mx, mx + mhx) && between(s * dy, my, my + mhy)) {
    h = s;
    nx = 0;
    ny = 0;
    nz = -1;
  }
  s = lineToPlane(dx, dy, dz, mx, my, mz + mhz, 0, 0, 1);
  if (s >= 0 && dz < 0 && s < h && between(s * dx, mx, mx + mhx) && between(s * dy, my, my + mhy)) {
    h = s;
    nx = 0;
    ny = 0;
    nz = 1;
  }
  hit.h = h;
  hit.nx = nx;
  hit.ny = ny;
  hit.nz = nz;
  return hit;
}
function sweep(getVoxels, box, velocity, callback, translate = true, maxIterations = 100, extras = []) {
  if (maxIterations <= 0)
    return;
  const [vx, vy, vz] = velocity;
  const mag = Math.sqrt(vx * vx + vy * vy + vz * vz);
  const minX = Math.floor(vx > 0 ? box.minX : box.minX + vx) - 1;
  const minY = Math.floor(vy > 0 ? box.minY : box.minY + vy) - 1;
  const minZ = Math.floor(vz > 0 ? box.minZ : box.minZ + vz) - 1;
  const maxX = Math.floor(vx > 0 ? box.maxX + vx : box.maxX) + 1;
  const maxY = Math.floor(vy > 0 ? box.maxY + vy : box.maxY) + 1;
  const maxZ = Math.floor(vz > 0 ? box.maxZ + vz : box.maxZ) + 1;
  let voxel = [];
  const closest = { h: 1, nx: 0, ny: 0, nz: 0 };
  let hitBox = null;
  const take = (collision, against) => {
    closest.h = collision.h;
    closest.nx = collision.nx;
    closest.ny = collision.ny;
    closest.nz = collision.nz;
    if (!hitBox) {
      hitBox = against.clone();
      return;
    }
    hitBox.minX = against.minX;
    hitBox.minY = against.minY;
    hitBox.minZ = against.minZ;
    hitBox.maxX = against.maxX;
    hitBox.maxY = against.maxY;
    hitBox.maxZ = against.maxZ;
  };
  for (const e of extras) {
    const collision = sweepAABB(box, e, velocity);
    if (collision.h < closest.h) {
      take(collision, e);
      voxel = [vx, vy, vz];
    }
  }
  for (let vx2 = minX; vx2 <= maxX; vx2++) {
    for (let vz2 = minZ; vz2 <= maxZ; vz2++) {
      for (let vy2 = minY; vy2 <= maxY; vy2++) {
        const AABBs = getVoxels(vx2, vy2, vz2);
        for (const aabb of AABBs) {
          const collision = sweepAABB(box, aabb, velocity);
          if (collision.h < closest.h) {
            take(collision, aabb);
            voxel = [vx2, vy2, vz2];
          }
        }
      }
    }
  }
  const dx = closest.h * vx + Engine.EPSILON * closest.nx;
  const dy = closest.h * vy + Engine.EPSILON * closest.ny;
  const dz = closest.h * vz + Engine.EPSILON * closest.nz;
  if (translate) {
    box.translate([dx, dy, dz]);
  }
  if (closest.h === 1)
    return;
  const axis = closest.nx !== 0 ? 0 : closest.ny !== 0 ? 1 : 2;
  const dir = -(closest.nx + closest.ny + closest.nz);
  const leftover = [
    (1 - closest.h) * vx,
    (1 - closest.h) * vy,
    (1 - closest.h) * vz
  ];
  if (dir !== 0 && callback(mag * closest.h, axis, dir, leftover, voxel, hitBox != null ? hitBox : void 0)) {
    return;
  }
  if (leftover[0] ** 2 + leftover[1] ** 2 + leftover[2] ** 2 != 0) {
    sweep(
      getVoxels,
      box,
      leftover,
      callback,
      translate,
      maxIterations - 1,
      extras
    );
  }
}

// src/index.ts
function approxEquals(a, b) {
  return Math.abs(a - b) < 1e-5;
}
var STEP_HEIGHT_SLOP = 1e-3;
var LEDGE_NUDGE = 1e-3;
var COLLIDER_CELL_SIZE = 8;
function colliderCell(v) {
  return Math.floor(v / COLLIDER_CELL_SIZE);
}
function assertColliderBox(aabb) {
  const { minX, minY, minZ, maxX, maxY, maxZ } = aabb;
  const bounds = [minX, minY, minZ, maxX, maxY, maxZ];
  if (bounds.every(Number.isFinite) && minX < maxX && minY < maxY && minZ < maxZ) {
    return;
  }
  throw new Error(
    `A collider box needs finite bounds and min < max on every axis, got [minX, minY, minZ, maxX, maxY, maxZ] = [${bounds.join(", ")}].`
  );
}
var _Engine = class {
  constructor(getVoxelAABBs, testFluid, getClimbableAABBs, getVoxelStage, getFluidFlowForce, options, getBarrierTop = () => -Infinity) {
    this.getVoxelAABBs = getVoxelAABBs;
    this.testFluid = testFluid;
    this.getClimbableAABBs = getClimbableAABBs;
    this.getVoxelStage = getVoxelStage;
    this.getFluidFlowForce = getFluidFlowForce;
    this.options = options;
    this.getBarrierTop = getBarrierTop;
    this.bodies = [];
    this.colliderCells = /* @__PURE__ */ new Map();
    this.addBody = (options) => {
      const defaultOptions = {
        aabb: new import_aabb.AABB(0, 0, 0, 1, 1, 1),
        mass: 1,
        friction: 1,
        restitution: 0,
        gravityMultiplier: 1,
        stepHeight: 0,
        stepGrazeRatio: 4
      };
      const {
        aabb,
        mass,
        friction,
        restitution,
        gravityMultiplier,
        stepHeight,
        stepGrazeRatio,
        onStep,
        onCollide
      } = {
        ...defaultOptions,
        ...options
      };
      const b = new RigidBody(
        aabb,
        mass,
        friction,
        restitution,
        gravityMultiplier,
        stepHeight,
        onStep,
        onCollide
      );
      b.stepGrazeRatio = stepGrazeRatio;
      this.bodies.push(b);
      return b;
    };
    this.removeBody = (body) => {
      const i = this.bodies.indexOf(body);
      if (i < 0)
        return void 0;
      this.bodies.splice(i, 1);
    };
    this.addCollider = (aabbs) => {
      const collider = new Collider();
      this.updateCollider(collider, aabbs);
      return collider;
    };
    this.updateCollider = (collider, aabbs) => {
      for (const aabb of aabbs)
        assertColliderBox(aabb);
      this.unindexCollider(collider);
      collider.aabbs = aabbs.map((aabb) => aabb.clone());
      this.indexCollider(collider);
    };
    this.removeCollider = (collider) => {
      this.unindexCollider(collider);
      collider.aabbs = [];
    };
    this.indexCollider = (collider) => {
      const cells = [];
      for (const aabb of collider.aabbs) {
        const maxCx = colliderCell(aabb.maxX);
        const maxCz = colliderCell(aabb.maxZ);
        for (let cx = colliderCell(aabb.minX); cx <= maxCx; cx++) {
          let column = this.colliderCells.get(cx);
          if (!column) {
            column = /* @__PURE__ */ new Map();
            this.colliderCells.set(cx, column);
          }
          for (let cz = colliderCell(aabb.minZ); cz <= maxCz; cz++) {
            let colliders = column.get(cz);
            if (!colliders) {
              colliders = /* @__PURE__ */ new Set();
              column.set(cz, colliders);
            }
            if (colliders.has(collider))
              continue;
            colliders.add(collider);
            cells.push(cx, cz);
          }
        }
      }
      collider.cells = cells;
    };
    this.unindexCollider = (collider) => {
      const { cells } = collider;
      for (let i = 0; i < cells.length; i += 2) {
        const column = this.colliderCells.get(cells[i]);
        const colliders = column == null ? void 0 : column.get(cells[i + 1]);
        if (!column || !colliders)
          continue;
        colliders.delete(collider);
        if (colliders.size > 0)
          continue;
        column.delete(cells[i + 1]);
        if (column.size === 0)
          this.colliderCells.delete(cells[i]);
      }
      collider.cells = [];
    };
    this.getVoxel = (vx, vy, vz) => {
      var _a;
      const voxels = this.getVoxelAABBs(vx, vy, vz);
      if (this.colliderCells.size === 0)
        return voxels;
      const colliders = (_a = this.colliderCells.get(colliderCell(vx))) == null ? void 0 : _a.get(colliderCell(vz));
      if (!colliders)
        return voxels;
      const x = Math.floor(vx);
      const y = Math.floor(vy);
      const z = Math.floor(vz);
      let boxes = null;
      for (const collider of colliders) {
        for (const aabb of collider.aabbs) {
          if (aabb.maxX <= x || aabb.minX >= x + 1 || aabb.maxY <= y || aabb.minY >= y + 1 || aabb.maxZ <= z || aabb.minZ >= z + 1) {
            continue;
          }
          if (!boxes)
            boxes = voxels.slice();
          boxes.push(aabb);
        }
      }
      return boxes != null ? boxes : voxels;
    };
    this.update = (dt) => {
      const noGravity = approxEquals(
        0,
        this.options.gravity[0] ** 2 + this.options.gravity[1] ** 2 + this.options.gravity[2] ** 2
      );
      this.bodies.forEach((b) => this.iterateBody(b, dt, noGravity));
    };
    this.iterateBody = (body, dt, noGravity) => {
      const oldResting = [...body.resting];
      if (body.mass <= 0) {
        body.velocity = [0, 0, 0];
        body.forces = [0, 0, 0];
        body.impulses = [0, 0, 0];
        return;
      }
      const localNoGrav = noGravity || body.gravityMultiplier === 0;
      if (this.isBodyAsleep(body, dt, localNoGrav))
        return;
      body.sleepFrameCount--;
      this.applyFluidForces(body);
      this.applyClimbableForces(body);
      const effectiveGravityMult = body.onClimbable ? 0 : body.gravityMultiplier;
      const a = [
        body.forces[0] / body.mass + this.options.gravity[0] * effectiveGravityMult,
        body.forces[1] / body.mass + this.options.gravity[1] * effectiveGravityMult,
        body.forces[2] / body.mass + this.options.gravity[2] * effectiveGravityMult
      ];
      const dv = [
        body.impulses[0] / body.mass + a[0] * dt,
        body.impulses[1] / body.mass + a[1] * dt,
        body.impulses[2] / body.mass + a[2] * dt
      ];
      body.velocity = [
        body.velocity[0] + dv[0],
        body.velocity[1] + dv[1],
        body.velocity[2] + dv[2]
      ];
      if (body.friction) {
        this.applyFrictionByAxis(0, body, dv);
        this.applyFrictionByAxis(1, body, dv);
        this.applyFrictionByAxis(2, body, dv);
      }
      let drag = body.airDrag >= 0 ? body.airDrag : this.options.airDrag;
      if (body.inFluid) {
        drag = body.fluidDrag >= 0 ? body.fluidDrag : this.options.fluidDrag;
        drag *= body.fluidDragMultiplier;
        drag *= 1 - (1 - body.ratioInFluid) ** 2;
      }
      const mult = Math.max(1 - drag * dt / body.mass, 0);
      body.velocity = [
        body.velocity[0] * mult,
        body.velocity[1] * mult,
        body.velocity[2] * mult
      ];
      const dx = [
        body.velocity[0] * dt,
        body.velocity[1] * dt,
        body.velocity[2] * dt
      ];
      body.forces = [0, 0, 0];
      body.impulses = [0, 0, 0];
      const tmpBox = body.aabb.clone();
      this.processCollisions(body.aabb, dx, body.resting);
      this.tryCliffHanging(body, tmpBox, dx);
      if (body.stepHeight > 0) {
        this.tryAutoStepping(body, tmpBox.clone(), dx);
      }
      const impacts = [0, 0, 0];
      for (let i = 0; i < 3; ++i) {
        if (body.resting[i]) {
          if (!oldResting[i])
            impacts[i] = -body.velocity[i];
          body.velocity[i] = 0;
        }
      }
      const mag = Math.sqrt(impacts[0] ** 2 + impacts[1] ** 2 + impacts[2] ** 2);
      if (mag > 1e-3) {
        impacts[0] = impacts[0] * body.mass;
        impacts[1] = impacts[1] * body.mass;
        impacts[2] = impacts[2] * body.mass;
        if (body.onCollide)
          body.onCollide(impacts);
        if (body.restitution > 0 && mag > this.options.minBounceImpulse) {
          impacts[0] = impacts[0] * body.restitution;
          impacts[1] = impacts[1] * body.restitution;
          impacts[2] = impacts[2] * body.restitution;
          body.applyImpulse(impacts);
        }
      }
      const vsq = body.velocity[0] ** 2 + body.velocity[1] ** 2 + body.velocity[2] ** 2;
      if (vsq > 1e-5)
        body.markActive();
    };
    this.tryCliffHanging = (body, oldBox, dx) => {
      if (!body.isCliffHanging || !body.resting[1])
        return false;
      const walls = [];
      const footY = Math.abs(oldBox.minY - Math.floor(oldBox.minY)) <= _Engine.EPSILON ? Math.floor(oldBox.minY) : oldBox.minY;
      const pxpz = [oldBox.maxX, footY, oldBox.maxZ];
      const pxnz = [oldBox.maxX, footY, oldBox.minZ];
      const nxpz = [oldBox.minX, footY, oldBox.maxZ];
      const nxnz = [oldBox.minX, footY, oldBox.minZ];
      const stepHeight = body.stepHeight > 0 ? body.stepHeight : 0.5;
      const isDangerousDropNxPz = this.isDangerousDrop(nxpz, stepHeight);
      const isDangerousDropNxNz = this.isDangerousDrop(nxnz, stepHeight);
      const isDangerousDropPxPz = this.isDangerousDrop(pxpz, stepHeight);
      const isDangerousDropPxNz = this.isDangerousDrop(pxnz, stepHeight);
      const bodyXWidth = oldBox.maxX - oldBox.minX;
      const bodyZWidth = oldBox.maxZ - oldBox.minZ;
      const clingingFactorInVoxel = 0.2;
      if (dx[0] > 0 && (isDangerousDropPxPz || isDangerousDropPxNz)) {
        const foundX = this.findCliffX(oldBox, footY, true);
        if (foundX !== null) {
          const minClingFactor = Math.min(
            clingingFactorInVoxel,
            foundX - oldBox.minX
          );
          walls.push(
            new import_aabb.AABB(
              foundX - minClingFactor + bodyXWidth,
              footY,
              oldBox.minZ,
              foundX - minClingFactor + bodyXWidth + 0.1,
              footY + 1,
              oldBox.maxZ
            )
          );
        }
      } else if (dx[0] < 0 && (isDangerousDropNxPz || isDangerousDropNxNz)) {
        const foundX = this.findCliffX(oldBox, footY, false);
        if (foundX !== null) {
          const minClingFactor = Math.min(
            clingingFactorInVoxel,
            oldBox.maxX - foundX
          );
          walls.push(
            new import_aabb.AABB(
              foundX + minClingFactor - bodyXWidth - 0.1,
              footY,
              oldBox.minZ,
              foundX + minClingFactor - bodyXWidth,
              footY + 1,
              oldBox.maxZ
            )
          );
        }
      }
      if (dx[2] > 0 && (isDangerousDropPxPz || isDangerousDropNxPz)) {
        const foundZ = this.findCliffVz(oldBox, footY, true);
        if (foundZ !== null) {
          const minClingFactor = Math.min(
            clingingFactorInVoxel,
            foundZ - oldBox.minZ
          );
          walls.push(
            new import_aabb.AABB(
              oldBox.minX,
              footY,
              foundZ - minClingFactor + bodyZWidth,
              oldBox.maxX,
              footY + 1,
              foundZ - minClingFactor + bodyZWidth + 0.1
            )
          );
        }
      } else if (dx[2] < 0 && (isDangerousDropPxNz || isDangerousDropNxNz)) {
        const foundZ = this.findCliffVz(oldBox, footY, false);
        if (foundZ !== null) {
          const minClingFactor = Math.min(
            clingingFactorInVoxel,
            oldBox.maxZ - foundZ
          );
          walls.push(
            new import_aabb.AABB(
              oldBox.minX,
              footY,
              foundZ + minClingFactor - bodyZWidth - 0.1,
              oldBox.maxX,
              footY + 1,
              foundZ + minClingFactor - bodyZWidth
            )
          );
        }
      }
      if (walls.length > 0) {
        const tmpResting = [0, 0, 0];
        this.processCollisions(oldBox, [dx[0], 0, dx[2]], tmpResting, walls);
        body.aabb = oldBox;
        return true;
      }
      return false;
    };
    this.findCliffX = (box, footY, isPx) => {
      const startX = Math.floor(isPx ? box.minX : box.maxX);
      const endX = Math.floor(isPx ? box.maxX : box.minX);
      const startZ = Math.floor(box.maxZ);
      const endZ = Math.floor(box.minZ);
      const step = isPx ? 1 : -1;
      let cliffX = null;
      for (let x = startX; isPx ? x <= endX : x >= endX; x += step) {
        for (let z = startZ; z >= endZ; z--) {
          const voxel = [x, footY - _Engine.EPSILON * 3, z];
          if (this.isEmpty(voxel)) {
            continue;
          }
          const aabbs = this.getVoxel(voxel[0], voxel[1], voxel[2]);
          if (aabbs.length === 0) {
            continue;
          }
          const union = aabbs.reduce((acc, aabb) => acc.union(aabb), aabbs[0]);
          if (union.maxY + _Engine.EPSILON < footY)
            continue;
          cliffX = isPx ? union.maxX : union.minX;
        }
      }
      return cliffX;
    };
    this.findCliffVz = (box, footY, isPz) => {
      const startX = Math.floor(box.maxX);
      const endX = Math.floor(box.minX);
      const startZ = Math.floor(isPz ? box.minZ : box.maxZ);
      const endZ = Math.floor(isPz ? box.maxZ : box.minZ);
      const step = isPz ? 1 : -1;
      let cliffZ = null;
      for (let z = startZ; isPz ? z <= endZ : z >= endZ; z += step) {
        for (let x = startX; x >= endX; x--) {
          const voxel = [x, footY - _Engine.EPSILON * 3, z];
          if (this.isEmpty(voxel)) {
            continue;
          }
          const aabbs = this.getVoxel(voxel[0], voxel[1], voxel[2]);
          if (aabbs.length === 0) {
            continue;
          }
          const union = aabbs.reduce((acc, aabb) => acc.union(aabb), aabbs[0]);
          if (union.maxY + _Engine.EPSILON < footY)
            continue;
          cliffZ = isPz ? union.maxZ : union.minZ;
        }
      }
      return cliffZ;
    };
    this.isRaycastEmpty = (voxel, direction) => {
      const result = (0, import_raycast.default)(this.getVoxel, voxel, direction, _Engine.EPSILON * 3);
      return !result;
    };
    this.isDangerousDrop = (position, stepHeight) => {
      const checkDistance = stepHeight + 0.1;
      const result = (0, import_raycast.default)(this.getVoxel, position, [0, -1, 0], checkDistance);
      return !result;
    };
    this.isEmpty = (voxel) => {
      const result = this.getVoxel(voxel[0], voxel[1], voxel[2]);
      return result.length === 0;
    };
    this.fluidSurfaceOver = (box, reach) => {
      const cx = Math.floor(box.minX);
      const cz = Math.floor(box.minZ);
      let cy = Math.floor(box.minY);
      if (!this.testFluid(cx, cy, cz))
        return null;
      const limit = box.maxY + reach;
      while (this.testFluid(cx, cy + 1, cz)) {
        cy++;
        if (cy >= limit)
          return Infinity;
      }
      return cy + 1;
    };
    this.applyFluidForces = (body) => {
      const box = body.aabb;
      const cx = Math.floor(box.minX);
      const cz = Math.floor(box.minZ);
      const y0 = Math.floor(box.minY);
      const y1 = Math.floor(box.maxY);
      const feetInFluid = this.testFluid(cx, y0, cz);
      const headInFluid = this.testFluid(cx, y1, cz);
      if (!feetInFluid && !headInFluid) {
        body.inFluid = false;
        body.ratioInFluid = 0;
        return;
      }
      let ratioInFluid;
      if (feetInFluid) {
        let submerged = 1;
        let cy = y0 + 1;
        while (cy <= y1 && this.testFluid(cx, cy, cz)) {
          submerged++;
          cy++;
        }
        const fluidLevel = y0 + submerged;
        const heightInFluid = fluidLevel - box.minY;
        ratioInFluid = heightInFluid / (box.maxY - box.minY);
        if (ratioInFluid > 1)
          ratioInFluid = 1;
      } else {
        let submergedFromTop = 1;
        let cy = y1 - 1;
        while (cy >= y0 && this.testFluid(cx, cy, cz)) {
          submergedFromTop++;
          cy--;
        }
        const fluidBottom = y1 - submergedFromTop + 1;
        const heightInFluid = box.maxY - fluidBottom;
        ratioInFluid = heightInFluid / (box.maxY - box.minY);
        if (ratioInFluid > 1)
          ratioInFluid = 1;
        if (ratioInFluid < 0)
          ratioInFluid = 0;
      }
      body.inFluid = true;
      body.ratioInFluid = ratioInFluid;
      const effectiveGravityMult = body.onClimbable ? 0 : body.gravityMultiplier;
      if (body.isSwimming) {
        const neutralBuoyancyY = -body.mass * this.options.gravity[1] * effectiveGravityMult * ratioInFluid * body.fluidBuoyancyMultiplier;
        body.applyForce([0, neutralBuoyancyY, 0]);
      } else {
        const vol = (box.maxX - box.minX) * (box.maxY - box.minY) * (box.maxZ - box.minZ);
        const displaced = vol * ratioInFluid;
        const scale = -this.options.fluidDensity * displaced * effectiveGravityMult * body.fluidBuoyancyMultiplier;
        const f = [
          this.options.gravity[0] * scale,
          this.options.gravity[1] * scale,
          this.options.gravity[2] * scale
        ];
        body.applyForce(f);
      }
      const fluidFlowForce = this.getFluidFlowForce(cx, y0, cz);
      if (fluidFlowForce > 0) {
        const currentStage = this.getVoxelStage(cx, y0, cz);
        let flowDirX = 0;
        let flowDirZ = 0;
        const neighbors = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1]
        ];
        for (const [dx, dz] of neighbors) {
          const nx = cx + dx;
          const nz = cz + dz;
          if (this.testFluid(nx, y0, nz)) {
            const neighborStage = this.getVoxelStage(nx, y0, nz);
            if (neighborStage > currentStage) {
              flowDirX += dx;
              flowDirZ += dz;
            }
          }
        }
        const flowLen = Math.sqrt(flowDirX * flowDirX + flowDirZ * flowDirZ);
        if (flowLen > 0) {
          flowDirX /= flowLen;
          flowDirZ /= flowLen;
          const effectiveRatio = Math.max(ratioInFluid, 0.3);
          const forceMag = fluidFlowForce * effectiveRatio;
          body.applyForce([flowDirX * forceMag, 0, flowDirZ * forceMag]);
        }
      }
    };
    this.applyClimbableForces = (body) => {
      const box = body.aabb;
      const minVx = Math.floor(box.minX);
      const maxVx = Math.floor(box.maxX);
      const minVy = Math.floor(box.minY);
      const maxVy = Math.floor(box.maxY);
      const minVz = Math.floor(box.minZ);
      const maxVz = Math.floor(box.maxZ);
      let intersectsClimbable = false;
      for (let vx = minVx; vx <= maxVx && !intersectsClimbable; vx++) {
        for (let vy = minVy; vy <= maxVy && !intersectsClimbable; vy++) {
          for (let vz = minVz; vz <= maxVz && !intersectsClimbable; vz++) {
            const climbableAABBs = this.getClimbableAABBs(vx, vy, vz);
            for (const climbableAABB of climbableAABBs) {
              if (box.intersects(climbableAABB)) {
                intersectsClimbable = true;
                break;
              }
            }
          }
        }
      }
      body.onClimbable = intersectsClimbable;
      let hasClimbableAtFeet = false;
      if (intersectsClimbable) {
        const feetY = Math.floor(box.minY + 0.1);
        for (let vx = minVx; vx <= maxVx && !hasClimbableAtFeet; vx++) {
          for (let vz = minVz; vz <= maxVz && !hasClimbableAtFeet; vz++) {
            const climbableAABBs = this.getClimbableAABBs(vx, feetY, vz);
            if (climbableAABBs.length > 0) {
              hasClimbableAtFeet = true;
            }
          }
        }
      }
      body.climbableAbove = hasClimbableAtFeet;
    };
    this.applyFrictionByAxis = (axis, body, dvel) => {
      const restDir = body.resting[axis];
      const vNormal = dvel[axis];
      if (restDir === 0)
        return;
      if (restDir * vNormal <= 0)
        return;
      const lateralVel = [...body.velocity];
      lateralVel[axis] = 0;
      const vCurr = Math.sqrt(
        lateralVel[0] ** 2 + lateralVel[1] ** 2 + lateralVel[2] ** 2
      );
      if (approxEquals(vCurr, 0))
        return;
      const dvMax = Math.abs(body.friction * vNormal);
      const scalar = vCurr > dvMax ? (vCurr - dvMax) / vCurr : 0;
      if (axis === 0) {
        body.velocity[2] *= scalar;
      } else if (axis === 2) {
        body.velocity[0] *= scalar;
      } else {
        body.velocity[0] *= scalar;
        body.velocity[2] *= scalar;
      }
    };
    this.voxelTop = (voxel) => {
      let top = -Infinity;
      for (const a of this.getVoxel(voxel[0], voxel[1], voxel[2])) {
        if (a.maxY > top)
          top = a.maxY;
      }
      if (top === -Infinity)
        return top;
      return Math.max(top, this.getBarrierTop(voxel[0], voxel[1], voxel[2]));
    };
    this.ledgeTop = (box, voxel, axis, dir) => {
      const boxes = this.getVoxel(voxel[0], voxel[1], voxel[2]);
      let tallest = -Infinity;
      for (const a of boxes) {
        if (a.maxY > tallest)
          tallest = a.maxY;
      }
      if (tallest === -Infinity)
        return tallest;
      const barrier = this.getBarrierTop(voxel[0], voxel[1], voxel[2]);
      if (barrier > tallest)
        return barrier;
      if (boxes.length < 2)
        return tallest;
      const nudge = [0, 0, 0];
      nudge[axis] = dir * LEDGE_NUDGE;
      let tried = box.minY;
      for (; ; ) {
        let next = tallest;
        for (const a of boxes) {
          if (a.maxY > tried && a.maxY < next)
            next = a.maxY;
        }
        if (next >= tallest)
          return tallest;
        const lifted = box.clone().translate([0, next - box.minY + _Engine.EPSILON, 0]);
        if (this.isSweepClear(lifted, nudge))
          return next;
        tried = next;
      }
    };
    this.sweepObstruction = (box, vector) => {
      let hit2 = null;
      const swept = box.clone();
      sweep(this.getVoxel, swept, vector, (dist, axis, dir, _leftover, voxel) => {
        if (voxel && voxel.length === 3) {
          const top = this.voxelTop(voxel);
          hit2 = {
            distance: dist,
            axis,
            dir,
            voxel,
            top,
            ledge: axis === 1 ? top : this.ledgeTop(swept, voxel, axis, dir)
          };
        }
        return true;
      });
      return hit2;
    };
    this.isSweepClear = (box, vector) => {
      let clear = true;
      sweep(
        this.getVoxel,
        box.clone(),
        vector,
        () => {
          clear = false;
          return true;
        },
        false
      );
      return clear;
    };
    this.processCollisions = (box, velocity, resting, extras = []) => {
      resting[0] = 0;
      resting[1] = 0;
      resting[2] = 0;
      sweep(
        this.getVoxel,
        box,
        velocity,
        function(_, axis, dir, vec) {
          resting[axis] = dir;
          vec[axis] = 0;
          return false;
        },
        true,
        100,
        extras
      );
    };
    this.tryAutoStepping = (body, oldBox, dx) => {
      if (body.resting[1] >= 0)
        return;
      const xBlocked = body.resting[0] !== 0;
      const zBlocked = body.resting[2] !== 0;
      if (!(xBlocked || zBlocked))
        return;
      if (body.stepGrazeRatio > 0) {
        const ratio = Math.abs(dx[0] / dx[2]);
        if (!xBlocked && ratio > body.stepGrazeRatio || !zBlocked && ratio < 1 / body.stepGrazeRatio) {
          return;
        }
      }
      const targetPos = [
        oldBox.minX + dx[0],
        oldBox.minY + dx[1],
        oldBox.minZ + dx[2]
      ];
      let voxel = [];
      let hitAxis = 0;
      let hitDir = 0;
      sweep(
        this.getVoxel,
        oldBox,
        dx,
        function(_, axis, dir, vec, vox) {
          if (axis === 1) {
            vec[axis] = 0;
            return false;
          } else {
            voxel = vox || [];
            hitAxis = axis;
            hitDir = dir;
            return true;
          }
        }
      );
      if (voxel.length !== 3)
        return;
      const y = body.aabb.minY;
      const obstructionTop = Math.max(
        this.ledgeTop(oldBox, voxel, hitAxis, hitDir),
        this.getBarrierTop(voxel[0], voxel[1], voxel[2])
      );
      if (obstructionTop === -Infinity)
        return;
      const yDist = obstructionTop - y + _Engine.EPSILON;
      if (yDist <= _Engine.EPSILON)
        return;
      if (yDist > body.stepHeight + STEP_HEIGHT_SLOP)
        return;
      const upVec = [0, yDist, 0];
      let collided = false;
      sweep(this.getVoxel, oldBox, upVec, function() {
        collided = true;
        return true;
      });
      if (collided) {
        return;
      }
      const leftover = [
        targetPos[0] - oldBox.minX,
        targetPos[1] - oldBox.minY,
        targetPos[2] - oldBox.minZ
      ];
      leftover[1] = 0;
      const tmpResting = [0, 0, 0];
      this.processCollisions(oldBox, leftover, tmpResting);
      const xMoved = xBlocked && !approxEquals(oldBox.minX, body.aabb.minX);
      const zMoved = zBlocked && !approxEquals(oldBox.minZ, body.aabb.minZ);
      if (!xMoved && !zMoved)
        return;
      const temp = oldBox.clone();
      sweep(this.getVoxel, temp, [0, -yDist, 0], (dist) => {
        if (dist > _Engine.EPSILON)
          oldBox.translate([0, -dist + _Engine.EPSILON, 0]);
        return true;
      });
      if (oldBox.minY < y) {
        return;
      }
      body.resting[0] = tmpResting[0];
      body.resting[2] = tmpResting[2];
      if (body.onStep)
        body.onStep(oldBox, tmpResting);
      else
        body.aabb = oldBox.clone();
    };
    this.isBodyAsleep = (body, dt, noGravity) => {
      if (body.sleepFrameCount > 0)
        return false;
      if (noGravity)
        return true;
      let isResting = false;
      const gMult = 0.5 * dt * dt * body.gravityMultiplier;
      const sleepVec = [
        this.options.gravity[0] * gMult,
        this.options.gravity[1] * gMult,
        this.options.gravity[2] * gMult
      ];
      sweep(
        this.getVoxel,
        body.aabb,
        sleepVec,
        function() {
          isResting = true;
          return true;
        },
        false
      );
      return isResting;
    };
    this.teleport = (body, position, duration) => {
      const frames = 1e3;
      const old = body.getPosition();
      const dx = (position[0] - old[0]) / frames;
      const dy = (position[1] - old[1]) / frames;
      const dz = (position[2] - old[2]) / frames;
      setInterval(() => {
        body.aabb.translate([dx, dy, dz]);
      }, duration / frames);
    };
  }
};
var Engine = _Engine;
Engine.EPSILON = 1e-10;
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  Collider,
  Engine,
  RigidBody,
  sweep
});
