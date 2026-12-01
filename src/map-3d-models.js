import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {wallSegments} from '../dist/map-walls.js';

const colors={wood:0xe6b995,woodEdge:0xa97e68,metal:0x98928d,dark:0x292727,screen:0x6a6865,ivory:0xdedbd6,fabric:0x8c8581,leaf:0x718f83,pot:0xa58b87,gold:0xb3a7d6,glass:0xb1c3de};
const materials=Object.fromEntries(Object.entries(colors).map(([key,color])=>[key,new T.MeshStandardMaterial({color,roughness:key==='metal'?.48:.76,metalness:key==='metal'?.28:0,emissive:key==='screen'?0x265267:0,emissiveIntensity:.35})]));
const geometries=new Map();
// Shared, deterministic mineral grain. Extruded platform UVs are in scene
// units, so a fixed repeat keeps the grain size consistent in every room.
const floorGrain=(()=>{
  const size=128,pixels=new Uint8Array(size*size*4);let seed=0x5a17;
  for(let i=0;i<size*size;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const value=240+(seed>>>28);
    pixels[i*4]=pixels[i*4+1]=pixels[i*4+2]=value;pixels[i*4+3]=255;
  }
  const texture=new T.DataTexture(pixels,size,size,T.RGBAFormat);
  texture.colorSpace=T.SRGBColorSpace;texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.repeat.set(1/100,1/100);texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.needsUpdate=true;
  return texture;
})();
// Round the two broad faces independently of thickness. A conventional
// rounded box limits the corner radius to half of the thin tabletop/backrest.
function roundedPart(w,d,h,radius){
  const thin=Math.min(w,d,h),axis=thin===h?'z':thin===d?'y':'x';
  const a=axis==='x'?h:w,b=axis==='z'?d:axis==='y'?h:d;
  const bevel=Math.min(.75,thin/4,radius/3),aw=a-2*bevel,bh=b-2*bevel,r=Math.min(radius,aw/2,bh/2);
  const s=new T.Shape();s.moveTo(r,0);s.lineTo(aw-r,0);s.quadraticCurveTo(aw,0,aw,r);s.lineTo(aw,bh-r);s.quadraticCurveTo(aw,bh,aw-r,bh);s.lineTo(r,bh);s.quadraticCurveTo(0,bh,0,bh-r);s.lineTo(0,r);s.quadraticCurveTo(0,0,r,0);
  const geometry=new T.ExtrudeGeometry(s,{depth:thin-2*bevel,curveSegments:8,steps:1,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:3});
  geometry.translate(-a/2+bevel,-b/2+bevel,-thin/2+bevel);
  if(axis==='y')geometry.rotateX(Math.PI/2);else if(axis==='x')geometry.rotateY(Math.PI/2);
  return geometry;
}
function box(g,x,y,z,w,d,h,material='metal',radius=0){
  const key=[w,d,h,radius].join('/');
  if(!geometries.has(key))geometries.set(key,radius?roundedPart(w,d,h,radius):new T.BoxGeometry(w,d,h));
  const mesh=new T.Mesh(geometries.get(key),materials[material]);mesh.position.set(x+w/2,y+d/2,z+h/2);g.add(mesh);return mesh;
}
function cylinder(g,x,y,z,r1,r2,h,material='metal',segments=12){
  const geometry=new T.CylinderGeometry(r1,r2,h,segments);geometry.rotateX(Math.PI/2);
  const mesh=new T.Mesh(geometry,materials[material]);mesh.position.set(x,y,z+h/2);g.add(mesh);return mesh;
}
function chair(g,x,y,scale=1,angle=0){
  const c=new T.Group();c.position.set(x,y,0);c.rotation.z=angle;c.scale.setScalar(scale);g.add(c);
  cylinder(c,0,0,0,2.1,2.1,18,'dark');
  for(let a=0;a<5;a++){const spoke=box(c,-1,0,2,2,14,2,'dark',.6);spoke.position.set(0,7,3);spoke.rotation.z=a*Math.PI*2/5;spoke.position.set(-Math.sin(spoke.rotation.z)*7,Math.cos(spoke.rotation.z)*7,3);}
  box(c,-13,-13,18,26,25,6,'fabric',8).name='chair-seat';
  const back=box(c,-13,8,23,26,6,25,'fabric',8);back.name='chair-back';back.rotation.x=-.12;
}
function desk(g,meeting=false){
  const w=meeting?140:120,h=38, left=meeting?17:5, top=meeting?19:3, tableWidth=meeting?106:110, tableDepth=meeting?42:49;
  for(const x of [left+6,left+tableWidth-9])for(const y of [top+5,top+tableDepth-8])box(g,x,y,0,3,3,h-3,'woodEdge',1);
  box(g,left,top,h-5,tableWidth,tableDepth,5,'wood',10).name='desk-top';
  if(meeting){box(g,62,34,h,18,13,1.8,'dark',3);for(const x of [42,98]){chair(g,x,9,.65,Math.PI);chair(g,x,72,.65);}return;}
  // The complete workstation is one draggable object, including equipment.
  box(g,48,13,h,23,9,2,'dark',2).name='monitor-base';
  box(g,57,15,h+2,4,3,7,'metal',1);
  box(g,43,12,h+9,34,3,20,'dark',3).name='monitor';
  box(g,45,15,h+11,30,.8,16,'screen',2);
  box(g,45,32,h,30,8,1.5,'ivory',2).name='keyboard';
  const mouse=new T.Mesh(new T.SphereGeometry(1,12,8),materials.ivory);mouse.scale.set(3,4,1.8);mouse.position.set(82,35,h+1.4);mouse.name='mouse';g.add(mouse);
  box(g,11,15,h,13,20,3,'dark',3).name='telephone';box(g,13,17,h+3,9,6,1,'screen',1);
  box(g,10,16,h+3,2,16,2,'metal',.8);
  chair(g,60,78,.9);
}
function printer(g){
  box(g,8,12,0,60,47,39,'ivory',8);box(g,12,15,39,52,40,6,'metal',7);
  box(g,15,11,45,46,34,6,'ivory',7);box(g,17,58,27,38,1.5,3,'dark',.5);
  box(g,51,43,46,9,7,1.5,'screen',.7);
}
function television(g){
  box(g,34,45,0,52,20,4,'dark',4).name='tv-base';
  box(g,56,28,4,8,7,32,'metal',2);
  box(g,4,24,34,112,6,64,'dark',7).name='tv-screen';
  box(g,8,30,38,104,1,56,'screen',5);
  box(g,86,44,4,22,18,6,'dark',3).name='nettop';
  box(g,89,61,6,15,1,1,'metal',.4);
}
function cabinet(g){
  box(g,2,4,0,81,51,96,'ivory',8);
  for(const x of [5,44]){box(g,x,55,4,36,1.5,87,'metal',.5);box(g,x+27,57,40,2,2,15,'dark',.5);}
}
function sofa(g){
  for(const x of [9,112])for(const y of [10,51])cylinder(g,x,y,0,2,2,8,'metal');
  box(g,4,5,7,122,55,17,'dark',9);box(g,8,4,24,114,11,30,'fabric',9);
  for(const x of [0,115])box(g,x,10,20,15,52,22,'fabric',7);
  for(const x of [17,67])box(g,x,19,24,46,38,9,'fabric',9);
}
function plant(g){
  cylinder(g,24,24,0,15,11,25,'pot',18);cylinder(g,24,24,25,16,16,4,'pot',18);
  cylinder(g,24,24,28,13,13,1,'dark');cylinder(g,24,24,29,1.2,1.6,35,'leaf');
  for(let i=0;i<9;i++){
    const angle=i*2.4,h=42+i*3;
    const leaf=new T.Mesh(new T.SphereGeometry(1,8,5),materials.leaf);
    leaf.scale.set(5,14,2.5);leaf.position.set(24+Math.cos(angle)*10,24+Math.sin(angle)*10,h);leaf.rotation.set(.5*Math.cos(angle),.45*Math.sin(angle),angle);g.add(leaf);
  }
}
function door(g){
  // A free-standing frame and open leaf; the footprint still controls placement.
  box(g,3,3,0,5,9,109,'ivory',2.5);box(g,72,3,0,5,9,109,'ivory',2.5);box(g,3,3,105,74,9,5,'ivory',2.5);
  const leaf=new T.Group();leaf.position.set(9,7,0);leaf.rotation.z=Math.PI/5;
  box(leaf,0,0,0,60,4,102,'wood',6);box(leaf,50,4,43,8,3,2,'metal',1);g.add(leaf);
}
function windowModel(g){
  for(const x of [3,104])box(g,x,4,22,4,8,75,'ivory',2);
  for(const z of [22,58,94])box(g,3,4,z,105,8,4,'ivory',2);
  box(g,54,4,22,4,8,76,'ivory',2);
  // Opaque softly lit panes remain legible without transparent sorting artifacts.
  for(const x of [8,59])for(const z of [27,63])box(g,x,7,z,44,1.5,29,'glass',4);
  box(g,0,0,19,110,16,4,'metal',4);
}
function flag(g){
  cylinder(g,16,28,0,13,16,5,'metal',18);cylinder(g,16,28,5,1.5,1.8,80,'ivory');
  const shape=new T.Shape();shape.moveTo(0,0);shape.lineTo(43,0);shape.lineTo(34,-15);shape.lineTo(43,-30);shape.lineTo(0,-30);shape.closePath();
  const mesh=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:1.2,bevelEnabled:false}),materials.gold);
  mesh.rotation.x=Math.PI/2;mesh.position.set(18,28,81);g.add(mesh);
}
function stairs(g){
  for(let i=0;i<8;i++){
    const top=(i+1)*8;
    box(g,5,i*18,0,90,18,top,'metal',3).name='stair-step';
    box(g,6,i*18,top-.5,88,2,1,'ivory',.2);
  }
  box(g,5,144,0,90,36,64,'metal',4).name='stair-landing';
  const rail=(a,b)=>{const direction=b.clone().sub(a),mesh=new T.Mesh(new T.CylinderGeometry(1.5,1.5,direction.length(),8),materials.ivory);mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),direction.normalize());mesh.name='stair-handrail';g.add(mesh);};
  for(const x of [3,97]){
    for(const [y,z]of [[8,8],[62,32],[116,56],[174,64]])cylinder(g,x,y,z,1.3,1.3,30,'ivory',8);
    rail(new T.Vector3(x,8,38),new T.Vector3(x,144,94));rail(new T.Vector3(x,144,94),new T.Vector3(x,174,94));
  }
}

export function createFurniture(kind,width,height,rotation=0){
  const definitions={workstation:[desk,120,100],television:[television,120,75],table:[g=>desk(g,true),140,80],printer:[printer,76,70],cabinet:[cabinet,85,60],sofa:[sofa,130,65],plant:[plant,48,48],door:[door,80,80],window:[windowModel,110,16],marker:[flag,75,54],stairs:[stairs,100,180]};
  const [build,w,d]=definitions[kind]||definitions.marker,g=new T.Group();build(g);
  // Every visible piece participates in lighting; helper meshes remain separate.
  g.traverse(item=>{if(item.isMesh){item.castShadow=true;item.receiveShadow=true;}});
  g.scale.set(width/w,height/d,Math.min(width/w,height/d));
  const pivot=new T.Group();pivot.add(g);pivot.rotation.z=rotation*Math.PI/180;
  if(rotation===90)pivot.position.x=height;else if(rotation===180)pivot.position.set(width,height,0);else if(rotation===270)pivot.position.y=width;
  return pivot;
}

// Structural edges follow the surface they enclose, independently of UI accent.
const zoneColors={teal:0x326b70,amber:0x92663d,violet:0x69528b,coral:0x925f56,blue:0x3e6089,stone:0x55575c};
// The saved zone colour is part of the map: keep it visible independently of the UI theme.
export function zoneSurfaceColor(surface,color){return new T.Color(surface).lerp(new T.Color(zoneColors[color]??zoneColors.stone),.7);}

export function structuralEdgeColor(surface){return new T.Color(surface).lerp(new T.Color(0xffffff),.14);}

// Both the floor and its walls follow the same circular corner.
const platformRadius=(width,height)=>Math.min(72,width/5,height/5);
export function createPlatform(width,height,depth,topColor,sideColor,borderColor=0x81729e,highlight=false){
  // The main slab has a satin finish: real lights create a broad reflection
  // that changes with the camera, while room floors remain more matte.
  const top=new T.MeshStandardMaterial({color:topColor,map:floorGrain,roughness:highlight?.78:.72,metalness:highlight?.04:.02}),side=new T.MeshStandardMaterial({color:sideColor,roughness:.57,metalness:.1});
  // The plan is much wider than it is deep: round its outline independently
  // of the slab thickness so corners remain visible at normal zoom.
  const radius=platformRadius(width,height),shape=new T.Shape();
  shape.moveTo(radius,0);shape.lineTo(width-radius,0);shape.absarc(width-radius,radius,radius,Math.PI*1.5,Math.PI*2,false);
  shape.lineTo(width,height-radius);shape.absarc(width-radius,height-radius,radius,0,Math.PI*.5,false);
  shape.lineTo(radius,height);shape.absarc(radius,height-radius,radius,Math.PI*.5,Math.PI,false);
  shape.lineTo(0,radius);shape.absarc(radius,radius,radius,Math.PI,Math.PI*1.5,false);
  const bevel=Math.min(1.5,depth/4),geometry=new T.ExtrudeGeometry(shape,{depth,steps:1,curveSegments:16,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2}),mesh=new T.Mesh(geometry,[top,side]);
  mesh.position.z=-depth-bevel;mesh.castShadow=true;mesh.receiveShadow=true;
  const group=new T.Group();group.add(mesh);
  if(highlight){
    const points=shape.getPoints(12).map(point=>new T.Vector3(point.x,point.y,.16));
    const line=new T.LineLoop(new T.BufferGeometry().setFromPoints(points),new T.LineBasicMaterial({color:new T.Color(borderColor).lerp(new T.Color(0xffbc8c),.42),transparent:true,opacity:.58,depthWrite:false}));
    line.name='platform-highlight';line.raycast=()=>{};group.add(line);
  }
  return group;
}

export function createZoneWalls(room,rooms,objects=[],wallColor=0x746b86){
  const group=new T.Group();if(room.open)return group;
  const thickness=5,height=32,segments=wallSegments(room,rooms,objects),material=new T.MeshStandardMaterial({color:new T.Color(wallColor).lerp(new T.Color(0xb4a49a),.32),roughness:.38,metalness:.16,vertexColors:true}),parts3d=[];
  const radius=platformRadius(room.width,room.height),reaches=(side,start,length)=>segments[side].some(([a,b])=>start?a<=.01&&b>=radius:b>=length-.01&&a<=length-radius);
  // Only round a corner when both adjoining wall runs exist far enough to
  // support the curve; doors and corridors at corners remain open.
  const nw=reaches('n',true,room.width)&&reaches('w',true,room.height),ne=reaches('n',false,room.width)&&reaches('e',true,room.height),se=reaches('s',false,room.width)&&reaches('e',false,room.height),sw=reaches('s',true,room.width)&&reaches('w',false,room.height);
  const ends={n:[nw,ne],s:[sw,se],w:[nw,sw],e:[ne,se]};
  for(const [side,parts]of Object.entries(segments))for(const [a,b]of parts){
    const horizontal=side==='n'||side==='s',length=horizontal?room.width:room.height;
    const from=Math.max(a,ends[side][0]?radius:0),to=Math.min(b,ends[side][1]?length-radius:length);if(to-from<.01)continue;
    const geometry=new T.BoxGeometry(horizontal?to-from:thickness,horizontal?thickness:to-from,height).toNonIndexed();
    geometry.translate(horizontal?(from+to)/2:side==='w'?thickness/2:room.width-thickness/2,horizontal?(side==='n'?thickness/2:room.height-thickness/2):(from+to)/2,height/2);parts3d.push(geometry);
  }
  for(const [enabled,cx,cy,start] of [[nw,radius,radius,Math.PI],[ne,room.width-radius,radius,Math.PI*1.5],[se,room.width-radius,room.height-radius,0],[sw,radius,room.height-radius,Math.PI*.5]]){
    if(!enabled)continue;const end=start+Math.PI/2,shape=new T.Shape();
    shape.absarc(cx,cy,radius,start,end,false);shape.lineTo(cx+Math.cos(end)*(radius-thickness),cy+Math.sin(end)*(radius-thickness));shape.absarc(cx,cy,radius-thickness,end,start,true);shape.closePath();
    parts3d.push(new T.ExtrudeGeometry(shape,{depth:height,steps:1,curveSegments:16,bevelEnabled:false}));
  }
  if(parts3d.length){const geometry=mergeGeometries(parts3d);for(const part of parts3d)part.dispose();
    // A soft warm rim on the upper surface stays part of the continuous wall mesh.
    const vertices=geometry.getAttribute('position'),tints=new Float32Array(vertices.count*3);
    for(let i=0;i<vertices.count;i++){const top=vertices.getZ(i)>height-.01;tints[i*3]=top?1.5:1;tints[i*3+1]=top?1.2:1;tints[i*3+2]=top?1.04:1;}
    geometry.setAttribute('color',new T.BufferAttribute(tints,3));
    const mesh=new T.Mesh(geometry,material);mesh.name='zone-wall';mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);}else material.dispose();
  return group;
}
