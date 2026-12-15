import * as THREE from 'three';
import { createMaterial } from '../shared/materials.js';
import { terrainGeometry } from './landscape.js';

export function makeTerrainMesh(args) {
  const ground = new THREE.Mesh(terrainGeometry(args),
    createMaterial('Lambert', { vertexColors:true, flatShading:true, color:'#ffffff' }));
  ground.userData.geometryType='custom';
  ground.userData.isTerrain=true;
  ground.name=ground.userData.name=args.name;
  ground.position.fromArray(args.at ?? [0,0,0]);
  return ground;
}
