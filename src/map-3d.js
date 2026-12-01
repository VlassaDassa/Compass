import * as T from 'three';
import {createFurniture,createPlatform,createZoneWalls,structuralEdgeColor,zoneSurfaceColor} from './map-3d-models.js';
import {doorWallPlacement} from '../dist/map-walls.js';
import {fitDirectionalShadow} from './map-3d-lighting.js';
import {objectSize,seatSize} from '../dist/office-model.js';

const sx=.82,sy=.46,projectionScale=sx*Math.SQRT2;
const cameraHeight=Math.sqrt(4*sy*sy/(projectionScale*projectionScale-2*sy*sy));

export function createOfficeRenderer(viewport){
  let renderer;
  try{renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'});}catch{return null;}
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  // Reuse the shadow map while only the camera moves; invalidate on scene changes.
  renderer.shadowMap.autoUpdate=false;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
  renderer.domElement.className='office-webgl';renderer.domElement.setAttribute('aria-hidden','true');viewport.prepend(renderer.domElement);
  const scene=new T.Scene(),camera=new T.OrthographicCamera();camera.up.set(0,0,1);camera.position.set(20000,20000,20000*cameraHeight);camera.lookAt(0,0,0);camera.near=1;camera.far=100000;
  scene.add(new T.HemisphereLight(0xffeee0,0x1a1719,.72));
  const key=new T.DirectionalLight(0xffd5b3,4.2);key.position.set(-400,-500,1500);key.castShadow=true;
  const shadowResolution=Math.min(renderer.capabilities.maxTextureSize,matchMedia('(max-width: 760px)').matches?1024:2048);
  key.shadow.mapSize.set(shadowResolution,shadowResolution);key.shadow.intensity=.4;key.shadow.bias=-.00015;key.shadow.normalBias=.25;
  scene.add(key);scene.add(key.target);
  const rim=new T.DirectionalLight(0xf4ad7e,.5);rim.position.set(1000,500,500);scene.add(rim);
  // Broad warm source gives the scene a directional pool of light without a second shadow pass.
  const warmLight=new T.PointLight(0xffad73,1,0,1);scene.add(warmLight);
  const makeContent=()=>{const group=new T.Group();group.matrixAutoUpdate=false;group.matrix.set(0,1,0,0,1,0,0,0,0,0,1,0,0,0,0,1);return group;};
  // Soft contact shading keeps the small models grounded without expensive shadow maps.
  const shadowSize=64,shadowPixels=new Uint8Array(shadowSize*shadowSize*4);
  for(let y=0;y<shadowSize;y++)for(let x=0;x<shadowSize;x++){const i=(y*shadowSize+x)*4,d=Math.hypot((x+0.5-shadowSize/2)/(shadowSize/2),(y+0.5-shadowSize/2)/(shadowSize/2));shadowPixels[i+3]=Math.round(55*Math.pow(Math.max(0,1-d*d),2));}
  const shadowTexture=new T.DataTexture(shadowPixels,shadowSize,shadowSize,T.RGBAFormat);shadowTexture.needsUpdate=true;
  const shadowMaterial=new T.MeshBasicMaterial({map:shadowTexture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  const hitGeometry=new T.BoxGeometry(1,1,1),hitMaterial=new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false,colorWrite:false});
  let content=makeContent(),entities=new Map(),hitTargets=[],furnitureTargets=[],currentFloor,currentMap,lastSceneKey='',previewDirty=false,interacting=false,shadowDirty=false;scene.add(content);
  const raycaster=new T.Raycaster(),pointer=new T.Vector2();let drawWidth=0,drawHeight=0,drawRatio=0,renderFrame=0,popFrame=0;
  function renderNow(){if(!currentFloor||!currentMap?.camera)return;const rect=viewport.getBoundingClientRect();if(!rect.width||!rect.height)return;
    const c=currentMap.camera,iso=currentMap.iso,scale=Math.min(rect.width/c.w,rect.height/c.h),w=rect.width/scale,h=rect.height/scale;
    camera.left=(c.x+c.w/2-w/2-iso.ox)/projectionScale;camera.right=camera.left+w/projectionScale;
    camera.top=(iso.oy-c.y-c.h/2+h/2)/projectionScale;camera.bottom=camera.top-h/projectionScale;camera.updateProjectionMatrix();
    // Supersampling preserves narrow edges when the entire floor is zoomed out.
    // Bound the buffer on large monitors rather than stretching a low-res canvas.
    const ratio=interacting?1:Math.max(1,Math.min(Math.max(devicePixelRatio||1,1.5),2,Math.sqrt(8000000/(rect.width*rect.height))));
    if(rect.width!==drawWidth||rect.height!==drawHeight||ratio!==drawRatio){renderer.setPixelRatio(ratio);renderer.setSize(rect.width,rect.height,false);drawWidth=rect.width;drawHeight=rect.height;drawRatio=ratio;}
    renderer.render(scene,camera);
  }
  function render(){if(!renderFrame)renderFrame=requestAnimationFrame(()=>{renderFrame=0;renderNow();});}
  function release(group){const geometry=new Set(),material=new Set();group.traverse(item=>{if(item.geometry)geometry.add(item.geometry);if(item.material)for(const m of Array.isArray(item.material)?item.material:[item.material])material.add(m);});
    // Shared meshes survive redraws; scene-specific allocations are disposed
    // once the next scene no longer references them.
    return{geometry,material};
  }
  function rebuild(floor,map){const css=getComputedStyle(document.documentElement),sceneKey=JSON.stringify(floor)+'|'+css.getPropertyValue('--map-base')+'|'+css.getPropertyValue('--map-zone');currentFloor=floor;currentMap=map;if(sceneKey===lastSceneKey&&!previewDirty){render();return;}lastSceneKey=sceneKey;previewDirty=false;cancelAnimationFrame(popFrame);popFrame=0;const previousIds=new Set(entities.keys());scene.remove(content);const previous=release(content);content=makeContent();entities=new Map();hitTargets=[];furnitureTargets=[];scene.add(content);
    const theme=(key,fallback)=>{const value=css.getPropertyValue(key).trim();return /^#[\da-f]{6}$/i.test(value)?new T.Color(value):new T.Color(fallback);};
    const baseColor=theme('--map-base',0x151619).lerp(new T.Color(0x332c29),.38),sideColor=baseColor.clone().multiplyScalar(.62),zoneBase=theme('--map-zone',0x303139).lerp(new T.Color(0x4a403d),.38),baseEdge=structuralEdgeColor(baseColor);
    for(const plan of floor.plans||[{floor,x:0,y:0,width:floor.width,height:floor.height}]){
    const local=plan.floor||{width:plan.width,height:plan.height,rooms:[],seats:[],objects:[]},platform=new T.Group();platform.position.set(plan.x,plan.y,0);content.add(platform);if(plan.building)entities.set('building:'+plan.building.id,platform);
    const groundShadow=new T.Mesh(new T.PlaneGeometry(local.width+260,local.height+260),shadowMaterial);groundShadow.position.set(local.width/2+25,local.height/2+25,-42);groundShadow.raycast=()=>{};platform.add(groundShadow);
    const base=createPlatform(local.width,local.height,26,baseColor,sideColor,baseEdge,true);base.position.z=-12;base.userData.mapTarget=plan.floor?{kind:'floor',id:local.id}:{kind:'building',id:plan.building.id};platform.add(base);if(plan.floor)entities.set('floor:'+local.id,base);
    const parents=new Map();for(const room of [...local.rooms].sort((a,b)=>Number(b.open)-Number(a.open))){const group=new T.Group();group.position.set(room.x,room.y,room.open?-4:0);if(!room.open){const shadow=new T.Mesh(new T.PlaneGeometry(room.width+110,room.height+110),shadowMaterial);shadow.position.set(room.x+room.width/2+12,room.y+room.height/2+12,-11.8);shadow.raycast=()=>{};platform.add(shadow);}group.userData.mapTarget={kind:'room',id:room.id};group.userData.floorId=local.id;const zone=zoneSurfaceColor(zoneBase,room.color),wallColor=structuralEdgeColor(zone);group.add(createPlatform(room.width,room.height,room.open?8:12,zone,sideColor,wallColor),createZoneWalls(room,local.rooms,local.objects,wallColor));parents.set(room.id,group);entities.set('room:'+room.id,group);platform.add(group);}
    const add=(kind,item,mesh)=>{const g=new T.Group(),parent=parents.get(item.roomId);g.position.set(item.x,item.y,parent?0:-12);g.userData.mapTarget={kind,id:item.id};g.userData.floorId=local.id;g.userData.furniture=mesh;const size=kind==='seat'?seatSize(item):objectSize(item),w=size.width,h=size.height;if(!['door','window'].includes(item.kind)){const shadow=new T.Mesh(new T.PlaneGeometry(w*1.32,h*1.32),shadowMaterial);shadow.position.set(w/2+4,h/2+6,.12);shadow.raycast=()=>{};g.add(shadow);}const target=new T.Mesh(hitGeometry,hitMaterial),hitHeight=['television','door','window'].includes(item.kind)?110:50;target.scale.set(Math.max(w+16,36),Math.max(h+16,36),hitHeight);target.position.set(w/2+mesh.position.x,h/2+mesh.position.y,hitHeight/2);target.userData.mapTarget={kind,id:item.id};g.add(target);hitTargets.push(target);g.userData.hitTarget=target;g.add(mesh);furnitureTargets.push(mesh);(parent||platform).add(g);entities.set(kind+':'+item.id,g);};
    for(const seat of local.seats)add('seat',seat,createFurniture(seat.kind==='television'?'television':'workstation',seat.width??120,seat.height??75,seat.rotation||0));
    for(const object of local.objects||[]){const mesh=createFurniture(object.kind,object.width,object.height,object.rotation||0),attachment=doorWallPlacement(object,local.rooms);if(attachment)mesh.position.add(new T.Vector3(attachment.offset.x,attachment.offset.y,0));add('object',object,mesh);}
    }
    content.updateWorldMatrix(true,true);const bounds=new T.Box3().setFromObject(content),extent=Math.max(floor.width,floor.height,1),center=bounds.isEmpty()?new T.Vector3():bounds.getCenter(new T.Vector3());
    fitDirectionalShadow(key,bounds);warmLight.position.copy(center).add(new T.Vector3(-extent*.35,-extent*.3,extent*.28));warmLight.intensity=extent*.55;warmLight.distance=extent*1.6;renderer.shadowMap.needsUpdate=true;
    const next=release(content);for(const value of previous.geometry)if(!next.geometry.has(value))value.dispose();for(const value of previous.material)if(!next.material.has(value))value.dispose();
    viewport.classList.add('webgl-ready');render();
    const fresh=previousIds.size?[...entities].filter(([key])=>/^(seat|object|room):/.test(key)&&!previousIds.has(key)).map(([,entity])=>entity):[];
    if(fresh.length&&document.documentElement.dataset.motion!=='false'&&!matchMedia('(prefers-reduced-motion: reduce)').matches){const started=performance.now();for(const entity of fresh)entity.scale.setScalar(.82);const animate=time=>{const t=Math.min(1,(time-started)/240),scale=.82+.18*(1-Math.pow(1-t,3));for(const entity of fresh)entity.scale.setScalar(scale);renderer.shadowMap.needsUpdate=true;render();if(t<1)popFrame=requestAnimationFrame(animate);else popFrame=0;};popFrame=requestAnimationFrame(animate);}
  }
  function pick(clientX,clientY){
    if(!currentFloor||!currentMap?.camera)return null;const rect=viewport.getBoundingClientRect();
    pointer.set((clientX-rect.left)/rect.width*2-1,-(clientY-rect.top)/rect.height*2+1);scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);raycaster.setFromCamera(pointer,camera);
    // Visible geometry wins over forgiving hit boxes and the larger zones behind it.
    const visibleHit=raycaster.intersectObjects(furnitureTargets,true)[0];if(visibleHit){let object=visibleHit.object;while(object&&!object.userData.mapTarget)object=object.parent;if(object)return object.userData.mapTarget;}
    const easyHits=raycaster.intersectObjects(hitTargets,false);if(easyHits.length){let best=easyHits[0].object,bestDistance=Infinity;for(const hit of easyHits){const center=hit.object.getWorldPosition(new T.Vector3()).project(camera),distance=Math.hypot((center.x-pointer.x)*rect.width,(center.y-pointer.y)*rect.height);if(distance<bestDistance){best=hit.object;bestDistance=distance;}}return best.userData.mapTarget;}
    for(const hit of raycaster.intersectObject(content,true)){if(!hit.object.isMesh)continue;let object=hit.object;while(object){if(object.userData.mapTarget)return object.userData.mapTarget;object=object.parent;}}
    return null;
  }
  return{rebuild,render,pick,setInteracting(value){if(interacting===value)return;interacting=value;if(!value&&shadowDirty){renderer.shadowMap.needsUpdate=true;shadowDirty=false;}render();},preview(kind,id,point){const entity=entities.get(kind+':'+id),source=currentFloor.plans?.find(p=>p.floor?.id===entity?.userData.floorId)?.floor||currentFloor;if(!entity||entity.userData.previewX===point.x&&entity.userData.previewY===point.y)return;entity.userData.previewX=point.x;entity.userData.previewY=point.y;previewDirty=true;entity.position.x=point.x;entity.position.y=point.y;const object=kind==='object'&&source.objects?.find(o=>o.id===id);if(object?.kind==='door'){const attachment=doorWallPlacement({...object,...point},source.rooms),offset=attachment?.offset||{x:0,y:0},mesh=entity.userData.furniture,target=entity.userData.hitTarget;target.position.x+=offset.x-mesh.position.x;target.position.y+=offset.y-mesh.position.y;mesh.position.set(offset.x,offset.y,0);}if(kind==='building'||kind==='floor'){content.updateWorldMatrix(true,true);fitDirectionalShadow(key,new T.Box3().setFromObject(content));}if(interacting)shadowDirty=true;else renderer.shadowMap.needsUpdate=true;render();},dispose(){cancelAnimationFrame(renderFrame);cancelAnimationFrame(popFrame);const last=release(content);for(const g of last.geometry)g.dispose();for(const m of last.material)m.dispose();shadowTexture.dispose();renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();viewport.classList.remove('webgl-ready');}};
}
