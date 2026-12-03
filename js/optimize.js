import { Float32BufferAttribute, Matrix4, Mesh } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/**
 * Bakes a static subtree into a handful of meshes grouped by material and
 * shadow settings. This is the difference between a scene that merely looks
 * detailed and one that also runs at a pleasant frame rate.
 *
 * Anything animated, interactive, instanced, a point cloud, or using a custom
 * shader is intentionally left alone.
 */
export function mergeStatic(root, excludeRoots = [], name = "merged-static") {
  if (!root) return { before: 0, after: 0, mergedGroups: 0, saved: 0 };
  root.updateWorldMatrix(true, true);

  const excluded = new Set();
  for (const item of excludeRoots) {
    if (!item) continue;
    item.traverse((object) => excluded.add(object));
  }

  const rootInverse = new Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  const removedGeometries = new Set();
  let before = 0;

  root.traverse((object) => {
    if (!object.isMesh || object.isInstancedMesh) return;
    if (!object.visible) return;
    before++;
    if (excluded.has(object)) return;
    if (object.userData?.noMerge) return;
    if (Array.isArray(object.material)) return;
    const material = object.material;
    if (!material || material.isShaderMaterial) return;
    if (material.vertexColors) return;
    if (!object.geometry?.attributes?.position) return;
    if (!object.geometry.attributes.normal) return;
    if (object.geometry.morphAttributes && Object.keys(object.geometry.morphAttributes).length > 0) return;

    const key = `${material.uuid}|${object.castShadow ? 1 : 0}|${object.receiveShadow ? 1 : 0}|${object.renderOrder}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        material,
        castShadow: object.castShadow,
        receiveShadow: object.receiveShadow,
        renderOrder: object.renderOrder,
        geometries: [],
        objects: []
      };
      buckets.set(key, bucket);
    }

    let geometry = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone();
    if (!geometry.attributes.uv) {
      const count = geometry.attributes.position.count;
      geometry.setAttribute("uv", new Float32BufferAttribute(new Float32Array(count * 2), 2));
    }
    for (const attr of Object.keys(geometry.attributes)) {
      if (!["position", "normal", "uv"].includes(attr)) geometry.deleteAttribute(attr);
    }
    const localMatrix = new Matrix4().copy(rootInverse).multiply(object.matrixWorld);
    geometry.applyMatrix4(localMatrix);
    geometry.clearGroups();
    bucket.geometries.push(geometry);
    bucket.objects.push(object);
  });

  let mergedGroups = 0;
  let after = before;
  for (const bucket of buckets.values()) {
    if (bucket.geometries.length < 2) {
      for (const geometry of bucket.geometries) geometry.dispose();
      continue;
    }
    const merged = mergeGeometries(bucket.geometries, false);
    for (const geometry of bucket.geometries) geometry.dispose();
    if (!merged) continue;
    merged.computeBoundingSphere();
    merged.computeBoundingBox();
    const mesh = new Mesh(merged, bucket.material);
    mesh.name = `${name}-${mergedGroups}`;
    mesh.castShadow = bucket.castShadow;
    mesh.receiveShadow = bucket.receiveShadow;
    mesh.renderOrder = bucket.renderOrder;
    root.add(mesh);
    for (const object of bucket.objects) {
      removedGeometries.add(object.geometry);
      if (object.parent) object.parent.remove(object);
    }
    after -= bucket.objects.length - 1;
    mergedGroups++;
  }

  // Cloned merge inputs are already disposed above. Original geometries are
  // only released when no remaining mesh in the subtree still references them.
  if (removedGeometries.size > 0) {
    const live = new Set();
    root.traverse((object) => {
      if (object.isMesh && object.geometry) live.add(object.geometry);
    });
    for (const geometry of removedGeometries) {
      if (geometry && !live.has(geometry)) geometry.dispose();
    }
  }

  return { before, after, mergedGroups, saved: before - after };
}