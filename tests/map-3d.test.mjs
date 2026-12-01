import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createZoneWalls,createFurniture,createPlatform,structuralEdgeColor,zoneSurfaceColor} from '../src/map-3d-models.js';
import {doorWallPlacement,wallSegments} from '../dist/map-walls.js';
import {fitDirectionalShadow} from '../src/map-3d-lighting.js';
import {sceneSvg,isoTransform,mapCaption,zoneCaptionPlacement} from '../dist/map-scene.js';

test('map walls derive from the chosen surface, not the interface accent',()=>{const surface=new T.Color('#303139'),edge=structuralEdgeColor(surface);assert.ok(edge.r>surface.r&&edge.g>surface.g&&edge.b>surface.b);assert.equal(surface.getHexString(),'303139');assert.notEqual(edge.getHexString(),structuralEdgeColor('#886655').getHexString());});

test('platform rims and solid walls carry non-interactive warm highlights',()=>{const group=createPlatform(400,300,26,0x444444,0x222222,0x777777,true),rim=group.getObjectByName('platform-highlight');assert.ok(rim);assert.equal(rim.material.transparent,true);const room={id:'a',x:0,y:0,width:400,height:300},wall=createZoneWalls(room,[room]).getObjectByName('zone-wall'),positions=wall.geometry.getAttribute('position'),colors=wall.geometry.getAttribute('color');assert.ok(colors);assert.equal(wall.material.vertexColors,true);let top=-1,bottom=-1;for(let i=0;i<positions.count;i++){if(positions.getZ(i)>31.99)top=i;else if(positions.getZ(i)<.01)bottom=i;}assert.ok(top>=0&&bottom>=0);assert.ok(colors.getX(top)>colors.getX(bottom));});

test('platform and wall outlines share all rounded corners',()=>{for(const [width,height]of [[500,400],[180,100]]){const room={id:'r',x:0,y:0,width,height},platform=createPlatform(width,height,12,0x444444,0x222222).children[0],floor=platform.geometry.getAttribute('position'),wall=createZoneWalls(room,[room]).children[0].geometry.getAttribute('position'),radius=Math.min(72,width/5,height/5),centres=[[radius,radius],[width-radius,radius],[width-radius,height-radius],[radius,height-radius]],floorPoints=[];for(let i=0;i<floor.count;i++)if(Math.abs(floor.getZ(i)+platform.position.z)<.001)floorPoints.push([floor.getX(i),floor.getY(i)]);for(const [cx,cy]of centres){let samples=0;for(let i=0;i<wall.count;i++){const x=wall.getX(i),y=wall.getY(i);if(Math.abs(wall.getZ(i)-32)>.001||Math.abs(Math.hypot(x-cx,y-cy)-radius)>.01||Math.abs(x-cx)>radius+.01||Math.abs(y-cy)>radius+.01)continue;const onCorner=(cx===radius?x<=cx:x>=cx)&&(cy===radius?y<=cy:y>=cy);if(!onCorner)continue;samples++;assert.ok(floorPoints.some(([fx,fy])=>Math.hypot(fx-x,fy-y)<.001),`wall and platform differ at ${x}, ${y}`);}assert.ok(samples>5,'corner is sampled');}}});

test('selected zone colours remain visibly different without modifying the base colour',()=>{const base=new T.Color('#303139'),before=base.getHexString(),colors=['teal','violet','coral','amber','blue'].map(color=>zoneSurfaceColor(base,color).getHexString());assert.equal(new Set(colors).size,colors.length);assert.equal(base.getHexString(),before);assert.equal(zoneSurfaceColor(base,'unknown').getHexString(),zoneSurfaceColor(base,'stone').getHexString());});

test('thin desk tops and chair backs have visibly rounded corners',()=>{
  for(const kind of ['workstation','table']){
    const model=createFurniture(kind,kind==='table'?140:120,kind==='table'?80:100);model.updateMatrixWorld(true);
    const top=model.getObjectByName('desk-top');top.geometry.computeBoundingBox();const hit=(x,y)=>new T.Raycaster(new T.Vector3(x,y,20).applyMatrix4(top.matrixWorld),new T.Vector3(0,0,-1).transformDirection(top.matrixWorld)).intersectObject(top).length>0;
    assert.ok(hit(0,0),'the centre of the top is solid');
    assert.equal(hit(-top.geometry.boundingBox.max.x+.5,-top.geometry.boundingBox.max.y+.5),false,'the top corner is rounded in plan');
  }
  const model=createFurniture('workstation',120,100);model.updateMatrixWorld(true);const back=model.getObjectByName('chair-back');back.geometry.computeBoundingBox();
  const hit=(x,z)=>new T.Raycaster(new T.Vector3(x,-20,z).applyMatrix4(back.matrixWorld),new T.Vector3(0,1,0).transformDirection(back.matrixWorld)).intersectObject(back).length>0;
  assert.ok(hit(0,0),'the chair back is solid');assert.equal(hit(-12.5,12),false,'the backrest corner is rounded');
});
test('a workstation includes a monitor, keyboard, mouse and desk phone',()=>{
  const model=createFurniture('workstation',120,75);for(const name of ['monitor','keyboard','mouse','telephone'])assert.ok(model.getObjectByName(name),name);
});
test('television is a screen with a connected nettop and no chair',()=>{const model=createFurniture('television',120,75);assert.ok(model.getObjectByName('tv-screen'));assert.ok(model.getObjectByName('nettop'));assert.equal(model.getObjectByName('chair-seat'),undefined);});

test('zone walls form one solid mesh of uniform height and leave corridor openings',()=>{
  const room={id:'r',x:0,y:0,width:500,height:400};const walls=createZoneWalls(room,[room]);assert.equal(walls.children.length,1);const mesh=walls.children[0];mesh.geometry.computeBoundingBox();assert.equal(Math.round(mesh.geometry.boundingBox.max.z-mesh.geometry.boundingBox.min.z),32);assert.equal(mesh.material.transparent,false);
  assert.equal(createZoneWalls({...room,open:true},[room]).children.length,0);
  const connected=createZoneWalls(room,[room,{id:'passage',x:150,y:-100,width:200,height:100,open:true}]);connected.updateMatrixWorld(true);const hit=x=>new T.Raycaster(new T.Vector3(x,2.5,60),new T.Vector3(0,0,-1)).intersectObject(connected,true).length>0;assert.equal(hit(250),false);assert.equal(hit(100),true);
  const cornerPassage={id:'passage',x:0,y:-100,width:90,height:100,open:true},cornerWalls=createZoneWalls(room,[room,cornerPassage]);assert.equal(wallSegments(room,[room,cornerPassage]).n[0][0],90);assert.equal(cornerWalls.children.length,1);
});
test('window panes can be raycast at their visible height above the floor',()=>{
  const scene=new T.Scene(),model=createFurniture('window',110,16);scene.add(model);scene.updateMatrixWorld(true);
  const camera=new T.PerspectiveCamera(30,1,.1,10000);camera.up.set(0,0,1);camera.position.set(250,250,260);camera.lookAt(27,8,75);camera.updateMatrixWorld(true);
  const ray=new T.Raycaster();ray.setFromCamera(new T.Vector2(0,0),camera);const hits=ray.intersectObject(model,true);assert.ok(hits.length);assert.ok(hits[0].point.z>60,'hit is on upright window rather than its footprint');
});
for(const [rotation,x,y,side]of [[0,100,0,'n'],[0,100,320,'s'],[180,100,320,'s'],[90,420,100,'e'],[270,0,100,'w']])test(`a ${rotation}° door cuts the ${side} wall and aligns its frame`,()=>{
  const room={id:'r',x:20,y:30,width:500,height:400},door={id:'door',kind:'door',roomId:'r',x,y,width:80,height:80,rotation};
  const placement=doorWallPlacement(door,[room]);assert.equal(placement.side,side);assert.equal(wallSegments(room,[room],[door])[side].length,2);assert.equal(createZoneWalls(room,[room],[door]).children.length,1);
  const model=createFurniture('door',80,80,rotation);model.position.add(new T.Vector3(x+room.x+placement.offset.x,y+room.y+placement.offset.y,0));model.updateMatrixWorld(true);
  const frame=new T.Vector3(40,7.5,0).applyMatrix4(model.children[0].matrixWorld);assert.ok(Math.abs((placement.axis==='x'?frame.y:frame.x)-placement.line)<.001);
  assert.deepEqual(wallSegments(room,[room],[{...door,x:200,y:150}]),wallSegments(room,[room]),'moving a door away restores the wall');
});
test('a floor-level door cuts both sides of a shared boundary, but furniture never cuts walls',()=>{
  const a={id:'a',x:0,y:0,width:500,height:400},b={id:'b',x:0,y:400,width:500,height:300},door={kind:'door',roomId:'',x:100,y:320,width:80,height:80,rotation:0};
  assert.equal(wallSegments(a,[a,b],[door]).s.length,2);assert.equal(wallSegments(b,[a,b],[door]).n.length,2);
  assert.deepEqual(wallSegments(a,[a,b],[{...door,kind:'table'}]),wallSegments(a,[a,b]));
});
test('furniture, platforms and walls cast and receive light-driven shadows',()=>{
  for(const kind of ['workstation','television','door','window','printer','cabinet','plant','sofa','marker','table','stairs']){let count=0;createFurniture(kind,80,80).traverse(mesh=>{if(mesh.isMesh){count++;assert.equal(mesh.castShadow,true,kind);assert.equal(mesh.receiveShadow,true,kind);}});assert.ok(count>0,kind);}
  const room={id:'r',x:0,y:0,width:400,height:300};for(const mesh of [createPlatform(400,300,12,0x444444,0x222222).children[0],createZoneWalls(room,[room]).children[0]]){assert.equal(mesh.castShadow,true);assert.equal(mesh.receiveShadow,true);}
});
test('the shadow camera fits a campus including negative coordinates',()=>{const light=new T.DirectionalLight(),bounds=new T.Box3(new T.Vector3(-1800,-500,-45),new T.Vector3(300,1200,180));assert.equal(fitDirectionalShadow(light,bounds),true);const camera=light.shadow.camera;camera.position.copy(light.position);camera.lookAt(light.target.position);camera.updateMatrixWorld();for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){const p=new T.Vector3(x,y,z).project(camera);assert.ok(Math.abs(p.x)<1&&Math.abs(p.y)<1&&Math.abs(p.z)<1,`corner ${x},${y},${z} outside shadow camera`);}assert.equal(fitDirectionalShadow(light,new T.Box3()),false);});
test('stairs are an actual stepped 3D mesh with an elevated landing and handrails',()=>{
  const model=createFurniture('stairs',100,180),steps=[],rails=[];model.traverse(mesh=>{if(mesh.name==='stair-step')steps.push(mesh);if(mesh.name==='stair-handrail')rails.push(mesh);});assert.equal(steps.length,8);assert.equal(rails.length,4);assert.deepEqual(steps.map(m=>m.position.z*2),[8,16,24,32,40,48,56,64]);model.updateMatrixWorld(true);const bounds=new T.Box3().setFromObject(model);assert.ok(bounds.max.z>90);assert.ok(bounds.max.x<=101);assert.ok(bounds.max.y<=181);
});
test('zone plaques sit wholly outside the north edge and open corridors have no label',()=>{
  const floor={id:'f',width:1000,height:680,objects:[],seats:[],rooms:[{id:'r',name:'Команда',x:20,y:30,width:500,height:400},{id:'c',name:'Коридор',x:20,y:450,width:500,height:100,open:true}]};
  const svg=sceneSvg(floor,{},{escape:s=>s,seatSvg:()=>''});assert.ok(svg.includes('Команда'));assert.ok(!svg.includes('Коридор'));assert.equal((svg.match(/caption-room/g)||[]).length,1);
  const closedCorridor={...floor,rooms:[floor.rooms[0],{...floor.rooms[1],open:false,name:' КОРИДОР '}]};const closedSvg=sceneSvg(closedCorridor,{},{escape:s=>s,seatSvg:()=>''});assert.ok(!closedSvg.includes('КОРИДОР'));assert.equal((closedSvg.match(/caption-room/g)||[]).length,1);
  const label=mapCaption('Команда',250,0,isoTransform(floor),s=>s);assert.ok(label.includes('y="-72"'));assert.ok(label.includes('height="34"'));assert.ok(label.includes('caption-icon-bg'));
  const front={id:'front',x:20,y:450,width:500,height:100};assert.equal(zoneCaptionPlacement(front,[floor.rooms[0],front]).side,'s','the label avoids a nearby zone behind it');
});
