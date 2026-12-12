import * as THREE from 'three';
import {
  createCustomGeometry,
  createLatheGeometry,
  createLimbLoftGeometry,
  createPyramidGeometry,
  createTaperedBoxGeometry,
  createWedgeGeometry,
} from './custom-geometries.js';

// Keep measuring, previewing and inserting on the same vertex definitions.
export const GEOMETRY_BUILDERS = {
  cube: (p) => new THREE.BoxGeometry(p.width ?? 2, p.height ?? 2, p.depth ?? 2),
  sphere: (p) => new THREE.SphereGeometry(p.radius ?? 1, p.widthSegments ?? 8, p.heightSegments ?? 6),
  cylinder: (p) =>
    new THREE.CylinderGeometry(p.radiusTop ?? 1, p.radiusBottom ?? 1, p.height ?? 2, p.radialSegments ?? 8),
  cone: (p) => new THREE.ConeGeometry(p.radius ?? 1, p.height ?? 2, p.radialSegments ?? 8),
  plane: (p) => new THREE.PlaneGeometry(p.width ?? 3, p.height ?? 3),
  capsule: (p) =>
    new THREE.CapsuleGeometry(p.radius ?? 0.8, p.length ?? 2, p.capSegments ?? 4, p.radialSegments ?? 8),
  torus: (p) =>
    new THREE.TorusGeometry(p.radius ?? 1, p.tube ?? 0.1, p.radialSegments ?? 4, p.tubularSegments ?? 8),
  wedge: (p) => createWedgeGeometry(p.width ?? 2, p.height ?? 2, p.depth ?? 2),
  pyramid: (p) => createPyramidGeometry(p.width ?? 2, p.height ?? 2),
  taperedBox: (p) => createTaperedBoxGeometry(p),
  limbLoft: (p) => createLimbLoftGeometry(p),
  lathe: (p) => createLatheGeometry(p),
  custom: (p) => createCustomGeometry(p.vertices || [], p.faces || [], p.uvs || []),
  label: () => null,
};
