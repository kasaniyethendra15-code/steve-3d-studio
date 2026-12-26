import * as THREE from 'three';
import type { EditableMeshData, EditSelectionMode, Vec3 } from '../types/studio';

export interface MeshEdge {
  key: string;
  a: number;
  b: number;
  faces: number[];
}

export function edgeKey(a: number, b: number): string {
  return a < b ? `${a}_${b}` : `${b}_${a}`;
}

export function parseEdgeKey(key: string): [number, number] {
  const parts = key.split('_');
  return [Number.parseInt(parts[0], 10), Number.parseInt(parts[1], 10)];
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function vecSub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function vecAdd(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function vecScale(a: Vec3, s: number): Vec3 {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

function vecCross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function vecDot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function vecLen(a: Vec3): number {
  return Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
}

function vecNormalize(a: Vec3): Vec3 {
  const l = vecLen(a);
  if (l < 1e-8) return { x: 0, y: 1, z: 0 };
  return { x: a.x / l, y: a.y / l, z: a.z / l };
}

function vecLerp(a: Vec3, b: Vec3, t: number): Vec3 {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
  };
}

function isConvexQuad(v0: Vec3, v1: Vec3, v2: Vec3, v3: Vec3, refNormal: Vec3): boolean {
  const pts = [v0, v1, v2, v3];
  for (let i = 0; i < 4; i++) {
    const prev = pts[(i + 3) % 4];
    const curr = pts[i];
    const next = pts[(i + 1) % 4];
    const c = vecCross(vecSub(curr, prev), vecSub(next, curr));
    if (vecDot(c, refNormal) <= 1e-6) return false;
  }
  return true;
}

/**
 * Indexed polygon mesh supporting welded vertices, quads/n-gons,
 * genuine topological extrude, inset, bevel, merge, and element deletion.
 */
export class EditableMesh {
  public vertices: Vec3[];
  public faces: number[][];
  /** Maps each emitted triangle index in toBufferGeometry() back to its logical face index. */
  public triToFace: number[] = [];

  constructor(vertices: Vec3[] = [], faces: number[][] = []) {
    this.vertices = vertices.map((v) => ({ x: v.x, y: v.y, z: v.z }));
    this.faces = faces.map((f) => f.slice());
  }

  public clone(): EditableMesh {
    const copy = new EditableMesh(this.vertices, this.faces);
    copy.triToFace = this.triToFace.slice();
    return copy;
  }

  public toData(): EditableMeshData {
    return {
      vertices: this.vertices.map((v) => ({ x: round4(v.x), y: round4(v.y), z: round4(v.z) })),
      faces: this.faces.map((f) => f.slice()),
    };
  }

  public static fromData(data: EditableMeshData): EditableMesh {
    return new EditableMesh(data.vertices, data.faces);
  }

  /**
   * Converts any Three.js BufferGeometry into a welded indexed polygon mesh,
   * automatically reconstructing coplanar quad faces (e.g., BoxGeometry -> 8v, 12e, 6f).
   */
  public static fromBufferGeometry(geometry: THREE.BufferGeometry): EditableMesh {
    const pos = geometry.getAttribute('position');
    if (!pos) return new EditableMesh();

    const weldMap = new Map<string, number>();
    const vertices: Vec3[] = [];
    const quantize = (n: number) => Math.round(n * 10000);

    const getWeldedIndex = (vertexIdx: number): number => {
      const x = pos.getX(vertexIdx);
      const y = pos.getY(vertexIdx);
      const z = pos.getZ(vertexIdx);
      const key = `${quantize(x)},${quantize(y)},${quantize(z)}`;
      const existing = weldMap.get(key);
      if (existing !== undefined) return existing;
      const newIdx = vertices.length;
      vertices.push({ x, y, z });
      weldMap.set(key, newIdx);
      return newIdx;
    };

    const rawTris: number[][] = [];
    const index = geometry.index;
    if (index) {
      for (let i = 0; i + 2 < index.count; i += 3) {
        const a = getWeldedIndex(index.getX(i));
        const b = getWeldedIndex(index.getX(i + 1));
        const c = getWeldedIndex(index.getX(i + 2));
        if (a !== b && b !== c && a !== c) {
          rawTris.push([a, b, c]);
        }
      }
    } else {
      for (let i = 0; i + 2 < pos.count; i += 3) {
        const a = getWeldedIndex(i);
        const b = getWeldedIndex(i + 1);
        const c = getWeldedIndex(i + 2);
        if (a !== b && b !== c && a !== c) {
          rawTris.push([a, b, c]);
        }
      }
    }

    const mesh = new EditableMesh(vertices, rawTris);
    mesh.mergeCoplanarQuads();
    mesh.compact();
    return mesh;
  }

  private mergeCoplanarQuads(): void {
    const triNormals = this.faces.map((_, idx) => this.getFaceNormal(idx));
    const edgeToTris = new Map<string, Array<{ faceIdx: number; pos: number; u: number; v: number }>>();

    for (let fi = 0; fi < this.faces.length; fi++) {
      const f = this.faces[fi];
      if (f.length !== 3) continue;
      for (let p = 0; p < 3; p++) {
        const u = f[p];
        const v = f[(p + 1) % 3];
        const k = edgeKey(u, v);
        const list = edgeToTris.get(k) ?? [];
        list.push({ faceIdx: fi, pos: p, u, v });
        edgeToTris.set(k, list);
      }
    }

    const consumed = new Set<number>();
    const mergedFaces: number[][] = [];

    for (const entries of edgeToTris.values()) {
      if (entries.length !== 2) continue;
      const [e1, e2] = entries;
      if (consumed.has(e1.faceIdx) || consumed.has(e2.faceIdx)) continue;
      // Ensure opposite half-edge directions for consistent winding
      if (e1.u !== e2.v || e1.v !== e2.u) continue;

      const n1 = triNormals[e1.faceIdx];
      const n2 = triNormals[e2.faceIdx];
      if (vecDot(n1, n2) < 0.9985) continue;

      const t1 = this.faces[e1.faceIdx];
      const t2 = this.faces[e2.faceIdx];
      const opp1 = t1[(e1.pos + 2) % 3];
      const opp2 = t2[(e2.pos + 2) % 3];
      if (opp1 === opp2) continue;

      const quad = [e1.u, opp2, e1.v, opp1];
      if (
        isConvexQuad(
          this.vertices[quad[0]],
          this.vertices[quad[1]],
          this.vertices[quad[2]],
          this.vertices[quad[3]],
          n1
        )
      ) {
        mergedFaces.push(quad);
        consumed.add(e1.faceIdx);
        consumed.add(e2.faceIdx);
      }
    }

    const nextFaces: number[][] = [];
    for (let fi = 0; fi < this.faces.length; fi++) {
      if (!consumed.has(fi)) {
        nextFaces.push(this.faces[fi]);
      }
    }
    this.faces = [...nextFaces, ...mergedFaces];
  }

  public getFaceNormal(faceIdx: number): Vec3 {
    const face = this.faces[faceIdx];
    if (!face || face.length < 3) return { x: 0, y: 1, z: 0 };

    // Newell's method handles arbitrary convex/slightly non-planar polygons accurately.
    let nx = 0;
    let ny = 0;
    let nz = 0;
    for (let i = 0; i < face.length; i++) {
      const curr = this.vertices[face[i]];
      const next = this.vertices[face[(i + 1) % face.length]];
      if (!curr || !next) continue;
      nx += (curr.y - next.y) * (curr.z + next.z);
      ny += (curr.z - next.z) * (curr.x + next.x);
      nz += (curr.x - next.x) * (curr.y + next.y);
    }
    return vecNormalize({ x: nx, y: ny, z: nz });
  }

  public getFaceCentroid(faceIdx: number): Vec3 {
    const face = this.faces[faceIdx];
    if (!face || face.length === 0) return { x: 0, y: 0, z: 0 };
    let sx = 0;
    let sy = 0;
    let sz = 0;
    for (const vi of face) {
      const v = this.vertices[vi];
      sx += v.x;
      sy += v.y;
      sz += v.z;
    }
    const inv = 1 / face.length;
    return { x: sx * inv, y: sy * inv, z: sz * inv };
  }

  public getEdges(): MeshEdge[] {
    const map = new Map<string, MeshEdge>();
    for (let fi = 0; fi < this.faces.length; fi++) {
      const f = this.faces[fi];
      for (let i = 0; i < f.length; i++) {
        const a = f[i];
        const b = f[(i + 1) % f.length];
        if (a === b) continue;
        const key = edgeKey(a, b);
        const existing = map.get(key);
        if (existing) {
          if (!existing.faces.includes(fi)) {
            existing.faces.push(fi);
          }
        } else {
          map.set(key, {
            key,
            a: Math.min(a, b),
            b: Math.max(a, b),
            faces: [fi],
          });
        }
      }
    }
    return Array.from(map.values());
  }

  public getEdgeCount(): number {
    return this.getEdges().length;
  }

  public getVertexIndicesForSelection(
    mode: EditSelectionMode,
    selection: { vertices: Iterable<number>; edges: Iterable<string>; faces: Iterable<number> }
  ): number[] {
    const set = new Set<number>();
    if (mode === 'vertex') {
      for (const vi of selection.vertices) {
        if (vi >= 0 && vi < this.vertices.length) set.add(vi);
      }
    } else if (mode === 'edge') {
      for (const k of selection.edges) {
        const [a, b] = parseEdgeKey(k);
        if (a >= 0 && a < this.vertices.length) set.add(a);
        if (b >= 0 && b < this.vertices.length) set.add(b);
      }
    } else {
      for (const fi of selection.faces) {
        const f = this.faces[fi];
        if (!f) continue;
        for (const vi of f) set.add(vi);
      }
    }
    return Array.from(set);
  }

  public moveVertices(vertexIndices: number[], delta: Vec3): void {
    for (const vi of vertexIndices) {
      const v = this.vertices[vi];
      if (!v) continue;
      v.x += delta.x;
      v.y += delta.y;
      v.z += delta.z;
    }
  }

  /**
   * Genuine topological face extrusion.
   * Boundary edges of the selected region generate outward-facing quad side walls,
   * while interior shared edges move together cleanly with zero internal duplicate faces.
   */
  public extrudeFaces(faceIndices: number[], distance: number): number[] {
    const validFaces = Array.from(
      new Set(faceIndices.filter((fi) => fi >= 0 && fi < this.faces.length))
    );
    if (validFaces.length === 0) return [];

    const selectedSet = new Set(validFaces);

    // Count directed half-edges inside selected faces to find exact boundary loops.
    const directedEdges = new Set<string>();
    const boundaryHalfEdges: Array<[number, number]> = [];
    for (const fi of validFaces) {
      const f = this.faces[fi];
      for (let i = 0; i < f.length; i++) {
        const a = f[i];
        const b = f[(i + 1) % f.length];
        directedEdges.add(`${a}>${b}`);
      }
    }
    for (const fi of validFaces) {
      const f = this.faces[fi];
      for (let i = 0; i < f.length; i++) {
        const a = f[i];
        const b = f[(i + 1) % f.length];
        if (!directedEdges.has(`${b}>${a}`)) {
          boundaryHalfEdges.push([a, b]);
        }
      }
    }

    // Compute per-vertex averaged normal across adjacent selected faces.
    const vertexNormals = new Map<number, Vec3>();
    for (const fi of validFaces) {
      const n = this.getFaceNormal(fi);
      for (const vi of this.faces[fi]) {
        const acc = vertexNormals.get(vi) ?? { x: 0, y: 0, z: 0 };
        vertexNormals.set(vi, vecAdd(acc, n));
      }
    }

    // Duplicate vertices used by selected faces and offset along averaged outward normal.
    const dupMap = new Map<number, number>();
    for (const [vi, accNormal] of vertexNormals.entries()) {
      const n = vecNormalize(accNormal);
      const src = this.vertices[vi];
      const newIdx = this.vertices.length;
      this.vertices.push(vecAdd(src, vecScale(n, distance)));
      dupMap.set(vi, newIdx);
    }

    // Create side wall quads along every boundary half-edge (outward winding).
    for (const [a, b] of boundaryHalfEdges) {
      const da = dupMap.get(a);
      const db = dupMap.get(b);
      if (da === undefined || db === undefined) continue;
      this.faces.push([a, b, db, da]);
    }

    // Move selected faces onto their duplicated vertices.
    const extrudedFaceIndices: number[] = [];
    for (let fi = 0; fi < this.faces.length; fi++) {
      if (!selectedSet.has(fi)) continue;
      this.faces[fi] = this.faces[fi].map((vi) => dupMap.get(vi) ?? vi);
      extrudedFaceIndices.push(fi);
    }

    return extrudedFaceIndices;
  }

  /**
   * Genuine topological face inset.
   * Each selected face is replaced by an inner face interpolated toward its centroid
   * and bridged around its perimeter with quad border faces.
   */
  public insetFaces(faceIndices: number[], amount = 0.25): number[] {
    const t = Math.min(Math.max(amount, 0.05), 0.9);
    const validFaces = Array.from(
      new Set(faceIndices.filter((fi) => fi >= 0 && fi < this.faces.length))
    );
    if (validFaces.length === 0) return [];

    const innerFaceIndices: number[] = [];

    for (const fi of validFaces) {
      const f = this.faces[fi];
      if (f.length < 3) continue;
      const centroid = this.getFaceCentroid(fi);

      const innerVerts: number[] = [];
      for (const vi of f) {
        const nextIdx = this.vertices.length;
        this.vertices.push(vecLerp(this.vertices[vi], centroid, t));
        innerVerts.push(nextIdx);
      }

      // Perimeter quad border faces preserving outward winding.
      const k = f.length;
      for (let i = 0; i < k; i++) {
        const j = (i + 1) % k;
        this.faces.push([f[i], f[j], innerVerts[j], innerVerts[i]]);
      }

      // Replace original face with inner inset polygon.
      this.faces[fi] = innerVerts;
      innerFaceIndices.push(fi);
    }

    return innerFaceIndices;
  }

  /**
   * Genuine geometric bevel/chamfer:
   * - Face mode: insets selected faces and lifts the inner cap along its normal (beveled face cap).
   * - Edge mode: splits each selected edge across its incident faces into a real chamfer strip.
   * - Vertex mode: bevels selected corner vertices by creating chamfer polygons connecting offset edge points.
   */
  public bevel(
    mode: EditSelectionMode,
    selection: { vertices: number[]; edges: string[]; faces: number[] },
    amount = 0.2
  ): { faces: number[]; edges: string[]; vertices: number[] } {
    const t = Math.min(Math.max(amount, 0.04), 0.45);

    if (mode === 'face') {
      const innerFaces = this.insetFaces(selection.faces, t);
      if (innerFaces.length === 0) return { faces: [], edges: [], vertices: [] };
      const liftedVerts = new Set<number>();
      for (const fi of innerFaces) {
        const n = this.getFaceNormal(fi);
        // Compute a sensible local scale factor from average edge length.
        const f = this.faces[fi];
        let edgeSum = 0;
        for (let i = 0; i < f.length; i++) {
          edgeSum += vecLen(vecSub(this.vertices[f[(i + 1) % f.length]], this.vertices[f[i]]));
        }
        const avgEdge = edgeSum / Math.max(f.length, 1);
        const lift = avgEdge * t * 0.45;
        for (const vi of f) {
          if (liftedVerts.has(vi)) continue;
          liftedVerts.add(vi);
          this.vertices[vi] = vecAdd(this.vertices[vi], vecScale(n, lift));
        }
      }
      return { faces: innerFaces, edges: [], vertices: [] };
    }

    if (mode === 'edge') {
      const targetEdgeSet = new Set(selection.edges);
      const allEdges = this.getEdges();
      const targetEdges = allEdges.filter((e) => targetEdgeSet.has(e.key));
      if (targetEdges.length === 0) return { faces: [], edges: [], vertices: [] };

      const beveledFaceIndices: number[] = [];
      const edgeSplits = new Map<string, Map<number, number>>(); // edgeKey -> (faceIdx -> newVertIdx)

      // Work one bevel edge at a time for clean manifold topology on quads & n-gons.
      for (const edge of targetEdges) {
        // Re-locate current faces sharing this exact edge.
        const currentEdge = this.getEdges().find((e) => e.key === edge.key);
        if (!currentEdge || currentEdge.faces.length !== 2) continue;

        const [fAIdx, fBIdx] = currentEdge.faces;
        const { a, b } = currentEdge;

        // Compute chamfer vertices pushed slightly toward each incident face centroid.
        const cA = this.getFaceCentroid(fAIdx);
        const cB = this.getFaceCentroid(fBIdx);

        const aInA = this.vertices.length;
        this.vertices.push(vecLerp(this.vertices[a], cA, t));
        const bInA = this.vertices.length;
        this.vertices.push(vecLerp(this.vertices[b], cA, t));

        const aInB = this.vertices.length;
        this.vertices.push(vecLerp(this.vertices[a], cB, t));
        const bInB = this.vertices.length;
        this.vertices.push(vecLerp(this.vertices[b], cB, t));

        // Detect direction of edge (a->b) in fA so the new bevel quad has exact outward winding.
        const fA = this.faces[fAIdx];
        let fAHasForward = false;
        for (let i = 0; i < fA.length; i++) {
          if (fA[i] === a && fA[(i + 1) % fA.length] === b) {
            fAHasForward = true;
            break;
          }
        }

        // Replace endpoints on fA and fB.
        this.faces[fAIdx] = fA.map((vi) => (vi === a ? aInA : vi === b ? bInA : vi));
        this.faces[fBIdx] = this.faces[fBIdx].map((vi) => (vi === a ? aInB : vi === b ? bInB : vi));

        // Update any end-cap faces touching a or b by inserting the split corner edge.
        for (let fi = 0; fi < this.faces.length; fi++) {
          if (fi === fAIdx || fi === fBIdx) continue;
          const f = this.faces[fi];
          const idxA = f.indexOf(a);
          const idxB = f.indexOf(b);
          if (idxA !== -1) {
            const prevV = f[(idxA - 1 + f.length) % f.length];
            const prevSharesFA = fA.includes(prevV) && fA.includes(a);
            const replacement = prevSharesFA ? [aInA, aInB] : [aInB, aInA];
            f.splice(idxA, 1, ...replacement);
          } else if (idxB !== -1) {
            const prevV = f[(idxB - 1 + f.length) % f.length];
            const prevSharesFA = fA.includes(prevV) && fA.includes(b);
            const replacement = prevSharesFA ? [bInA, bInB] : [bInB, bInA];
            f.splice(idxB, 1, ...replacement);
          }
        }

        // Create the bevel quad strip connecting fA's new edge to fB's new edge.
        const bevelQuad = fAHasForward
          ? [aInA, bInA, bInB, aInB]
          : [bInA, aInA, aInB, bInB];
        const newFaceIdx = this.faces.length;
        this.faces.push(bevelQuad);
        beveledFaceIndices.push(newFaceIdx);

        edgeSplits.set(edge.key, new Map([[fAIdx, aInA], [fBIdx, aInB]]));
      }

      this.compact();
      return {
        faces: beveledFaceIndices.filter((fi) => fi < this.faces.length),
        edges: [],
        vertices: [],
      };
    }

    // Vertex bevel: chamfer each selected corner vertex into a new polygon connecting offset edge points.
    const targetVerts = Array.from(
      new Set(selection.vertices.filter((vi) => vi >= 0 && vi < this.vertices.length))
    );
    const createdFaces: number[] = [];

    for (const vi of targetVerts) {
      if (vi >= this.vertices.length) continue;
      const center = this.vertices[vi];
      const incidentFaces: number[] = [];
      for (let fi = 0; fi < this.faces.length; fi++) {
        if (this.faces[fi].includes(vi)) {
          incidentFaces.push(fi);
        }
      }
      if (incidentFaces.length < 2) continue;

      const pairToNewVert = new Map<string, number>();
      const getOffsetVert = (neighborIdx: number): number => {
        const k = `${vi}_${neighborIdx}`;
        const existing = pairToNewVert.get(k);
        if (existing !== undefined) return existing;
        const newIdx = this.vertices.length;
        this.vertices.push(vecLerp(center, this.vertices[neighborIdx], t));
        pairToNewVert.set(k, newIdx);
        return newIdx;
      };

      const capVertsSet = new Set<number>();
      let avgNormal: Vec3 = { x: 0, y: 0, z: 0 };

      for (const fi of incidentFaces) {
        avgNormal = vecAdd(avgNormal, this.getFaceNormal(fi));
        const f = this.faces[fi];
        const idx = f.indexOf(vi);
        if (idx === -1) continue;
        const prev = f[(idx - 1 + f.length) % f.length];
        const next = f[(idx + 1) % f.length];
        const vPrev = getOffsetVert(prev);
        const vNext = getOffsetVert(next);
        capVertsSet.add(vPrev);
        capVertsSet.add(vNext);
        f.splice(idx, 1, vPrev, vNext);
      }

      const capVerts = Array.from(capVertsSet);
      if (capVerts.length >= 3) {
        // Order cap vertices radially around the averaged vertex normal for consistent winding.
        const n = vecNormalize(avgNormal);
        const up = Math.abs(n.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
        const tangent = vecNormalize(vecCross(up, n));
        const bitangent = vecCross(n, tangent);
        const capCenter = capVerts.reduce(
          (acc, idx) => vecAdd(acc, this.vertices[idx]),
          { x: 0, y: 0, z: 0 }
        );
        const avgPos = vecScale(capCenter, 1 / capVerts.length);

        capVerts.sort((ia, ib) => {
          const da = vecSub(this.vertices[ia], avgPos);
          const db = vecSub(this.vertices[ib], avgPos);
          const angA = Math.atan2(vecDot(da, bitangent), vecDot(da, tangent));
          const angB = Math.atan2(vecDot(db, bitangent), vecDot(db, tangent));
          return angA - angB;
        });

        createdFaces.push(this.faces.length);
        this.faces.push(capVerts);
      }
    }

    this.compact();
    return { faces: createdFaces.filter((fi) => fi < this.faces.length), edges: [], vertices: [] };
  }

  /**
   * Merges all specified vertices into a single surviving vertex at their centroid.
   * Cleans degenerate edges and faces with fewer than 3 unique vertices.
   */
  public mergeVertices(vertexIndices: number[]): number | null {
    const valid = Array.from(
      new Set(vertexIndices.filter((vi) => vi >= 0 && vi < this.vertices.length))
    ).sort((a, b) => a - b);
    if (valid.length < 2) return null;

    const target = valid[0];
    const removedSet = new Set(valid.slice(1));

    let sx = 0;
    let sy = 0;
    let sz = 0;
    for (const vi of valid) {
      sx += this.vertices[vi].x;
      sy += this.vertices[vi].y;
      sz += this.vertices[vi].z;
    }
    const inv = 1 / valid.length;
    this.vertices[target] = { x: sx * inv, y: sy * inv, z: sz * inv };

    const nextFaces: number[][] = [];
    for (const f of this.faces) {
      const remapped = f.map((vi) => (removedSet.has(vi) ? target : vi));
      // Collapse consecutive duplicates while preserving order.
      const deduped: number[] = [];
      for (let i = 0; i < remapped.length; i++) {
        const curr = remapped[i];
        const prev = deduped[deduped.length - 1];
        if (curr !== prev) deduped.push(curr);
      }
      if (deduped.length > 1 && deduped[0] === deduped[deduped.length - 1]) {
        deduped.pop();
      }
      if (new Set(deduped).size >= 3) {
        nextFaces.push(deduped);
      }
    }

    this.faces = nextFaces;
    const oldTargetPos = this.vertices[target];
    this.compact();

    // Find new compacted index for merged centroid vertex.
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < this.vertices.length; i++) {
      const d = vecLen(vecSub(this.vertices[i], oldTargetPos));
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return this.vertices.length > 0 ? bestIdx : null;
  }

  /**
   * Deletes selected vertices, edges, or faces and compacts unused vertices.
   */
  public deleteElements(
    mode: EditSelectionMode,
    selection: { vertices: number[]; edges: string[]; faces: number[] }
  ): boolean {
    const initialFaceCount = this.faces.length;

    if (mode === 'face') {
      const removeSet = new Set(selection.faces);
      if (removeSet.size === 0) return false;
      this.faces = this.faces.filter((_, fi) => !removeSet.has(fi));
    } else if (mode === 'edge') {
      const removeEdges = new Set(selection.edges);
      if (removeEdges.size === 0) return false;
      this.faces = this.faces.filter((f) => {
        for (let i = 0; i < f.length; i++) {
          const a = f[i];
          const b = f[(i + 1) % f.length];
          if (removeEdges.has(edgeKey(a, b))) return false;
        }
        return true;
      });
    } else {
      const removeVerts = new Set(selection.vertices);
      if (removeVerts.size === 0) return false;
      this.faces = this.faces.filter((f) => !f.some((vi) => removeVerts.has(vi)));
    }

    this.compact();
    return this.faces.length !== initialFaceCount;
  }

  /** Removes unused vertices and degenerate faces, keeping indices contiguous. */
  public compact(): void {
    const validFaces = this.faces.filter((f) => new Set(f).size >= 3);
    const used = new Map<number, number>();
    const nextVerts: Vec3[] = [];

    const mapIndex = (oldIdx: number): number => {
      const existing = used.get(oldIdx);
      if (existing !== undefined) return existing;
      const newIdx = nextVerts.length;
      const v = this.vertices[oldIdx] ?? { x: 0, y: 0, z: 0 };
      nextVerts.push({ x: v.x, y: v.y, z: v.z });
      used.set(oldIdx, newIdx);
      return newIdx;
    };

    this.faces = validFaces.map((f) => f.map(mapIndex));
    this.vertices = nextVerts;
  }

  /** Emits a clean non-indexed BufferGeometry with flat face normals and box-projected UVs. */
  public toBufferGeometry(): THREE.BufferGeometry {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const triToFace: number[] = [];

    const projectUv = (v: Vec3, n: Vec3): [number, number] => {
      const ax = Math.abs(n.x);
      const ay = Math.abs(n.y);
      const az = Math.abs(n.z);
      if (ay >= ax && ay >= az) {
        return [v.x * 0.5 + 0.5, v.z * 0.5 + 0.5];
      }
      if (ax >= az) {
        return [v.z * 0.5 + 0.5, v.y * 0.5 + 0.5];
      }
      return [v.x * 0.5 + 0.5, v.y * 0.5 + 0.5];
    };

    for (let fi = 0; fi < this.faces.length; fi++) {
      const f = this.faces[fi];
      if (f.length < 3) continue;
      const n = this.getFaceNormal(fi);

      for (let i = 1; i + 1 < f.length; i++) {
        const v0 = this.vertices[f[0]];
        const v1 = this.vertices[f[i]];
        const v2 = this.vertices[f[i + 1]];
        if (!v0 || !v1 || !v2) continue;

        positions.push(v0.x, v0.y, v0.z, v1.x, v1.y, v1.z, v2.x, v2.y, v2.z);
        normals.push(n.x, n.y, n.z, n.x, n.y, n.z, n.x, n.y, n.z);

        const uv0 = projectUv(v0, n);
        const uv1 = projectUv(v1, n);
        const uv2 = projectUv(v2, n);
        uvs.push(uv0[0], uv0[1], uv1[0], uv1[1], uv2[0], uv2[1]);
        triToFace.push(fi);
      }
    }

    this.triToFace = triToFace;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }
}
