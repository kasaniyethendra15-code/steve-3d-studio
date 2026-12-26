import type { ModifierConfig, ModifierType, Vec3 } from '../types/studio';
import { EditableMesh, edgeKey } from './EditableMesh';

function vecAdd(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function vecSub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function vecScale(a: Vec3, s: number): Vec3 {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

function vecDot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function vecCross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function vecNormalize(a: Vec3): Vec3 {
  const len = Math.hypot(a.x, a.y, a.z);
  if (len < 1e-8) return { x: 0, y: 1, z: 0 };
  return { x: a.x / len, y: a.y / len, z: a.z / len };
}

function vecLerp(a: Vec3, b: Vec3, t: number): Vec3 {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
  };
}

export const MODIFIER_CATALOG: Array<{ type: ModifierType; label: string; description: string }> = [
  { type: 'mirror', label: 'Mirror', description: 'Reflect mesh across X, Y, or Z plane' },
  { type: 'subdivision', label: 'Subdivision', description: 'Catmull-Clark smooth surface' },
  { type: 'bevel', label: 'Bevel', description: 'Chamfer all edges and corners' },
  { type: 'solidify', label: 'Solidify', description: 'Give thickness to flat shells' },
  { type: 'array', label: 'Array', description: 'Repeat mesh copies with offset' },
];

export function createDefaultModifier(type: ModifierType, id: string): ModifierConfig {
  switch (type) {
    case 'mirror':
      return { id, type: 'mirror', enabled: true, params: { axis: 'x', offset: 0.9 } };
    case 'subdivision':
      return { id, type: 'subdivision', enabled: true, params: { levels: 1 } };
    case 'bevel':
      return { id, type: 'bevel', enabled: true, params: { width: 0.16 } };
    case 'solidify':
      return { id, type: 'solidify', enabled: true, params: { thickness: 0.2, offset: 1 } };
    case 'array':
      return {
        id,
        type: 'array',
        enabled: true,
        params: { count: 3, offsetX: 1.8, offsetY: 0, offsetZ: 0 },
      };
  }
}

export function applyMirrorModifier(
  source: EditableMesh,
  axis: 'x' | 'y' | 'z',
  offset: number
): EditableMesh {
  const out = source.clone();
  const baseVertCount = source.vertices.length;

  for (const v of source.vertices) {
    out.vertices.push({
      x: axis === 'x' ? 2 * offset - v.x : v.x,
      y: axis === 'y' ? 2 * offset - v.y : v.y,
      z: axis === 'z' ? 2 * offset - v.z : v.z,
    });
  }

  for (const f of source.faces) {
    // Flip winding on mirrored copy so normals stay outward-facing.
    const mirrored = f.map((vi) => vi + baseVertCount).reverse();
    out.faces.push(mirrored);
  }

  return out;
}

/**
 * Genuine Catmull-Clark subdivision surface pass (quad-dominant smooth mesh).
 */
function subdivideOnce(source: EditableMesh): EditableMesh {
  const V = source.vertices;
  const F = source.faces;
  if (V.length === 0 || F.length === 0) return source.clone();

  // Safety guard for mid-range Android phones (~6k faces max per pass).
  if (F.length > 4000) return source.clone();

  const nextVerts: Vec3[] = [];
  const nextFaces: number[][] = [];

  // 1. Face points (centroid of each face)
  const facePointIndices: number[] = [];
  for (let fi = 0; fi < F.length; fi++) {
    const c = source.getFaceCentroid(fi);
    facePointIndices.push(nextVerts.length);
    nextVerts.push(c);
  }

  // 2. Edge adjacency & edge points
  const edges = source.getEdges();
  const edgeMap = new Map<string, { a: number; b: number; faces: number[]; pointIdx: number }>();
  const vertexEdges = new Map<number, Array<{ a: number; b: number; faces: number[] }>>();
  const vertexFaces = new Map<number, number[]>();

  for (let fi = 0; fi < F.length; fi++) {
    for (const vi of F[fi]) {
      const list = vertexFaces.get(vi) ?? [];
      list.push(fi);
      vertexFaces.set(vi, list);
    }
  }

  for (const edge of edges) {
    const va = V[edge.a];
    const vb = V[edge.b];
    let pt: Vec3;
    if (edge.faces.length === 2) {
      const f0 = nextVerts[facePointIndices[edge.faces[0]]];
      const f1 = nextVerts[facePointIndices[edge.faces[1]]];
      pt = vecScale(vecAdd(vecAdd(va, vb), vecAdd(f0, f1)), 0.25);
    } else {
      pt = vecScale(vecAdd(va, vb), 0.5);
    }
    const pointIdx = nextVerts.length;
    nextVerts.push(pt);
    edgeMap.set(edge.key, { a: edge.a, b: edge.b, faces: edge.faces, pointIdx });

    const listA = vertexEdges.get(edge.a) ?? [];
    listA.push(edge);
    vertexEdges.set(edge.a, listA);

    const listB = vertexEdges.get(edge.b) ?? [];
    listB.push(edge);
    vertexEdges.set(edge.b, listB);
  }

  // 3. Smoothed original vertex points
  const origVertexIndices: number[] = [];
  for (let vi = 0; vi < V.length; vi++) {
    const p = V[vi];
    const incEdges = vertexEdges.get(vi) ?? [];
    const incFaces = vertexFaces.get(vi) ?? [];
    const boundaryEdges = incEdges.filter((e) => e.faces.length < 2);

    let newPos: Vec3;
    if (boundaryEdges.length > 0) {
      // Smooth boundary vertices using adjacent boundary midpoints only (preserves open rims).
      let acc = p;
      let w = 1;
      for (const be of boundaryEdges) {
        const other = be.a === vi ? V[be.b] : V[be.a];
        acc = vecAdd(acc, vecScale(vecAdd(p, other), 0.5));
        w += 1;
      }
      newPos = vecScale(acc, 1 / w);
    } else if (incFaces.length >= 3 && incEdges.length === incFaces.length) {
      const n = incFaces.length;
      let avgF: Vec3 = { x: 0, y: 0, z: 0 };
      for (const fi of incFaces) {
        avgF = vecAdd(avgF, nextVerts[facePointIndices[fi]]);
      }
      avgF = vecScale(avgF, 1 / n);

      let avgR: Vec3 = { x: 0, y: 0, z: 0 };
      for (const e of incEdges) {
        avgR = vecAdd(avgR, vecScale(vecAdd(V[e.a], V[e.b]), 0.5));
      }
      avgR = vecScale(avgR, 1 / n);

      newPos = vecScale(
        vecAdd(vecAdd(avgF, vecScale(avgR, 2)), vecScale(p, n - 3)),
        1 / n
      );
    } else {
      newPos = { ...p };
    }

    origVertexIndices.push(nextVerts.length);
    nextVerts.push(newPos);
  }

  // 4. Split each k-gon face into k quad sub-faces preserving winding order.
  for (let fi = 0; fi < F.length; fi++) {
    const face = F[fi];
    const k = face.length;
    const fpIdx = facePointIndices[fi];

    for (let i = 0; i < k; i++) {
      const prev = face[(i - 1 + k) % k];
      const curr = face[i];
      const next = face[(i + 1) % k];
      const epNext = edgeMap.get(edgeKey(curr, next))?.pointIdx;
      const epPrev = edgeMap.get(edgeKey(prev, curr))?.pointIdx;
      if (epNext === undefined || epPrev === undefined) continue;

      nextFaces.push([origVertexIndices[curr], epNext, fpIdx, epPrev]);
    }
  }

  return new EditableMesh(nextVerts, nextFaces);
}

export function applySubdivisionModifier(
  source: EditableMesh,
  levels: 1 | 2
): EditableMesh {
  const clamped = levels >= 2 ? 2 : 1;
  let mesh = source.clone();
  for (let i = 0; i < clamped; i++) {
    mesh = subdivideOnce(mesh);
  }
  return mesh;
}

/**
 * Global closed-manifold chamfer bevel across all faces, edges, and corners.
 * O(V + E + F) fast and mathematically clean for arbitrary quad/triangle/n-gon meshes.
 */
export function applyBevelModifier(source: EditableMesh, width: number): EditableMesh {
  const t = Math.min(Math.max(width, 0.03), 0.42);
  if (source.faces.length === 0 || source.vertices.length === 0) {
    return source.clone();
  }
  // Safety guard for mid-range Android WebGL2 when stacking modifiers.
  if (source.faces.length > 6000) {
    return source.clone();
  }

  const nextVerts: Vec3[] = [];
  const nextFaces: number[][] = [];

  // Map (faceIdx, origVertIdx) -> shrunken corner vertex index
  const cornerVertMap = new Map<string, number>();
  const vertNormals = new Map<number, Vec3>();
  const vertCorners = new Map<number, number[]>();

  // 1. Shrink every face toward its centroid and record new corner vertices
  for (let fi = 0; fi < source.faces.length; fi++) {
    const f = source.faces[fi];
    const c = source.getFaceCentroid(fi);
    const n = source.getFaceNormal(fi);
    const innerFace: number[] = [];

    for (const vi of f) {
      const pos = vecLerp(source.vertices[vi], c, t);
      const newIdx = nextVerts.length;
      nextVerts.push(pos);
      cornerVertMap.set(`${fi}_${vi}`, newIdx);
      innerFace.push(newIdx);

      const corners = vertCorners.get(vi) ?? [];
      corners.push(newIdx);
      vertCorners.set(vi, corners);

      const accN = vertNormals.get(vi) ?? { x: 0, y: 0, z: 0 };
      vertNormals.set(vi, vecAdd(accN, n));
    }

    nextFaces.push(innerFace);
  }

  // 2. Bridge every interior shared edge between two faces with a chamfer quad strip
  const directedFaceMap = new Map<string, number>();
  for (let fi = 0; fi < source.faces.length; fi++) {
    const f = source.faces[fi];
    for (let i = 0; i < f.length; i++) {
      const a = f[i];
      const b = f[(i + 1) % f.length];
      directedFaceMap.set(`${a}>${b}`, fi);
    }
  }

  const emittedEdges = new Set<string>();
  for (let fi = 0; fi < source.faces.length; fi++) {
    const f = source.faces[fi];
    for (let i = 0; i < f.length; i++) {
      const a = f[i];
      const b = f[(i + 1) % f.length];
      const ek = edgeKey(a, b);
      if (emittedEdges.has(ek)) continue;

      const oppFi = directedFaceMap.get(`${b}>${a}`);
      if (oppFi === undefined) continue;
      emittedEdges.add(ek);

      const a1 = cornerVertMap.get(`${fi}_${a}`);
      const b1 = cornerVertMap.get(`${fi}_${b}`);
      const a2 = cornerVertMap.get(`${oppFi}_${a}`);
      const b2 = cornerVertMap.get(`${oppFi}_${b}`);
      if (a1 === undefined || b1 === undefined || a2 === undefined || b2 === undefined) {
        continue;
      }

      // Check outward winding: along edge a->b, inner face fi is on the left, oppFi is on the right.
      nextFaces.push([a1, a2, b2, b1]);
    }
  }

  // 3. Bridge every interior vertex corner (3+ faces meeting) with a radially sorted polygon
  for (const [origVi, corners] of vertCorners.entries()) {
    if (corners.length < 3) continue;
    const avgN = vecNormalize(vertNormals.get(origVi) ?? { x: 0, y: 1, z: 0 });
    const refUp = Math.abs(avgN.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
    const tangent = vecNormalize(vecCross(refUp, avgN));
    const bitangent = vecCross(avgN, tangent);

    let center: Vec3 = { x: 0, y: 0, z: 0 };
    for (const ci of corners) center = vecAdd(center, nextVerts[ci]);
    center = vecScale(center, 1 / corners.length);

    const sorted = corners.slice().sort((ia, ib) => {
      const da = vecSub(nextVerts[ia], center);
      const db = vecSub(nextVerts[ib], center);
      return (
        Math.atan2(vecDot(da, bitangent), vecDot(da, tangent)) -
        Math.atan2(vecDot(db, bitangent), vecDot(db, tangent))
      );
    });

    nextFaces.push(sorted);
  }

  return new EditableMesh(nextVerts, nextFaces);
}

/**
 * Gives real solid thickness to shells/planes/open meshes,
 * stitching clean outward-facing rim quads around all boundary loops.
 */
export function applySolidifyModifier(
  source: EditableMesh,
  thickness: number,
  offset = 1
): EditableMesh {
  const V = source.vertices;
  const F = source.faces;
  if (V.length === 0 || F.length === 0) return source.clone();

  // Compute per-vertex averaged outward normal
  const vNormals: Vec3[] = V.map(() => ({ x: 0, y: 0, z: 0 }));
  for (let fi = 0; fi < F.length; fi++) {
    const n = source.getFaceNormal(fi);
    for (const vi of F[fi]) {
      vNormals[vi] = vecAdd(vNormals[vi], n);
    }
  }
  const unitNormals = vNormals.map((n) => vecNormalize(n));

  // offset = 1 grows outward, -1 grows inward, 0 splits evenly
  const shiftA = thickness * (0.5 + 0.5 * offset);
  const shiftB = thickness * (-0.5 + 0.5 * offset);

  const nextVerts: Vec3[] = [];
  const nextFaces: number[][] = [];
  const baseCount = V.length;

  for (let i = 0; i < V.length; i++) {
    nextVerts.push(vecAdd(V[i], vecScale(unitNormals[i], shiftA)));
  }
  for (let i = 0; i < V.length; i++) {
    nextVerts.push(vecAdd(V[i], vecScale(unitNormals[i], shiftB)));
  }

  // Front shell & flipped back shell
  for (const f of F) {
    nextFaces.push(f.slice());
    nextFaces.push(f.map((vi) => vi + baseCount).reverse());
  }

  // Find boundary half-edges and stitch solid rim walls
  const directed = new Set<string>();
  for (const f of F) {
    for (let i = 0; i < f.length; i++) {
      directed.add(`${f[i]}>${f[(i + 1) % f.length]}`);
    }
  }

  for (const f of F) {
    for (let i = 0; i < f.length; i++) {
      const a = f[i];
      const b = f[(i + 1) % f.length];
      if (!directed.has(`${b}>${a}`)) {
        // Connect outer boundary edge (a->b) down to inner boundary edge (b'->a')
        nextFaces.push([a, a + baseCount, b + baseCount, b]);
      }
    }
  }

  return new EditableMesh(nextVerts, nextFaces);
}

/**
 * Repeats mesh geometry `count` times with cumulative offset (X, Y, Z).
 */
export function applyArrayModifier(
  source: EditableMesh,
  count: number,
  offsetX: number,
  offsetY: number,
  offsetZ: number
): EditableMesh {
  const safeCount = Math.max(1, Math.min(8, Math.round(count)));
  if (safeCount === 1) return source.clone();

  const nextVerts: Vec3[] = [];
  const nextFaces: number[][] = [];
  const baseVertCount = source.vertices.length;

  for (let i = 0; i < safeCount; i++) {
    const vertOffset = i * baseVertCount;
    const dx = offsetX * i;
    const dy = offsetY * i;
    const dz = offsetZ * i;

    for (const v of source.vertices) {
      nextVerts.push({ x: v.x + dx, y: v.y + dy, z: v.z + dz });
    }
    for (const f of source.faces) {
      nextFaces.push(f.map((vi) => vi + vertOffset));
    }
  }

  return new EditableMesh(nextVerts, nextFaces);
}

export function evaluateSingleModifier(
  mesh: EditableMesh,
  mod: ModifierConfig
): EditableMesh {
  if (!mod.enabled) return mesh;
  switch (mod.type) {
    case 'mirror':
      return applyMirrorModifier(mesh, mod.params.axis, mod.params.offset);
    case 'subdivision':
      return applySubdivisionModifier(mesh, mod.params.levels);
    case 'bevel':
      return applyBevelModifier(mesh, mod.params.width);
    case 'solidify':
      return applySolidifyModifier(mesh, mod.params.thickness, mod.params.offset);
    case 'array':
      return applyArrayModifier(
        mesh,
        mod.params.count,
        mod.params.offsetX,
        mod.params.offsetY,
        mod.params.offsetZ
      );
  }
}

export function evaluateModifierStack(
  baseMesh: EditableMesh,
  modifiers: ModifierConfig[]
): EditableMesh {
  let result = baseMesh.clone();
  for (const mod of modifiers) {
    if (!mod.enabled) continue;
    result = evaluateSingleModifier(result, mod);
  }
  return result;
}
