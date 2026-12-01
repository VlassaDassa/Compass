import * as T from 'three';

// Fit the shadow camera to the actual scene, including buildings at negative coordinates.
// A bounding sphere remains safe for any direction of the directional light.
export function fitDirectionalShadow(light,bounds){
  if(bounds.isEmpty())return false;
  const sphere=bounds.getBoundingSphere(new T.Sphere()),radius=Math.max(1,sphere.radius)*1.12;
  const offset=new T.Vector3(-1.05,-.8,1.65).normalize().multiplyScalar(radius*2.5);
  light.target.position.copy(sphere.center);
  light.position.copy(sphere.center).add(offset);
  const camera=light.shadow.camera;
  camera.left=-radius;camera.right=radius;camera.top=radius;camera.bottom=-radius;
  camera.near=Math.max(.1,radius*.05);camera.far=offset.length()+radius*1.2;
  camera.updateProjectionMatrix();
  return true;
}
