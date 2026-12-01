import {mapColors,objectKinds,objectSize} from './office-model.js';
import {mapArtDefs,furnitureArt} from './map-art.js';


const palette=value=>mapColors[value]||mapColors.stone;
const short=(text,max)=>text.length>max?text.slice(0,Math.max(1,max-1))+'…':text;
const entityLabel={floor:'плана',room:'зоны',object:'объекта',seat:'рабочего места'};
const ISO_X=.82,ISO_Y=.46,ISO_PADDING=120,ISO_DEPTH=28;
export function isoTransform(floor,padding=floor.plans?180:ISO_PADDING){
  const x0=floor.minX??0,y0=floor.minY??0,x1=floor.maxX??floor.width,y1=floor.maxY??floor.height;
  const points=[[x0,y0],[x1,y0],[x0,y1],[x1,y1]].map(([x,y])=>({x:ISO_X*(x-y),y:ISO_Y*(x+y)}));
  const xs=points.map(point=>point.x),ys=points.map(point=>point.y),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  return{sx:ISO_X,sy:ISO_Y,ox:padding-minX,oy:padding-minY,width:maxX-minX+padding*2,height:maxY-minY+padding*2};
}
export function projectIsoPoint(iso,x,y){return{x:iso.ox+iso.sx*(x-y),y:iso.oy+iso.sy*(x+y)};}
export function isoRectBounds(iso,x,y,width,height,padding=0){
  const points=[[x,y],[x+width,y],[x,y+height],[x+width,y+height]].map(([px,py])=>projectIsoPoint(iso,px,py));
  const xs=points.map(point=>point.x),ys=points.map(point=>point.y),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  return{x:minX-padding,y:minY-padding,w:maxX-minX+padding*2,h:maxY-minY+padding*2};
}
const isoMatrix=iso=>`translate(${iso.ox} ${iso.oy}) matrix(${iso.sx} ${iso.sy} ${-iso.sx} ${iso.sy} 0 0)`;
const pointsForRect=(iso,x,y,width,height)=>[[x,y],[x+width,y],[x+width,y+height],[x,y+height]].map(([px,py])=>projectIsoPoint(iso,px,py));
const pathPolygon=points=>points.map((point,index)=>`${index?'L':'M'}${point.x} ${point.y}`).join(' ')+'Z';
const drop=point=>({x:point.x,y:point.y+ISO_DEPTH});
const inverseMatrix=iso=>{const a=1/(2*iso.sx),b=-1/(2*iso.sx),c=1/(2*iso.sy),d=1/(2*iso.sy);return{a,b,c,d};};
const readableLabel=(iso,x,y)=>{const m=inverseMatrix(iso),e=x-m.a*x-m.c*y,f=y-m.b*x-m.d*y;return`matrix(${m.a} ${m.b} ${m.c} ${m.d} ${e} ${f})`;};
export function zoneCaptionPlacement(room,rooms){
  const blocked=side=>rooms.some(other=>{if(other.id===room.id||other.open)return false;const horizontal=side==='n'||side==='s',overlap=horizontal?other.x<room.x+room.width&&other.x+other.width>room.x:other.y<room.y+room.height&&other.y+other.height>room.y;if(!overlap)return false;const gap=side==='n'?room.y-other.y-other.height:side==='s'?other.y-room.y-room.height:side==='w'?room.x-other.x-other.width:other.x-room.x-room.width;return gap>=0&&gap<130;});
  const side=['n','s','e','w'].find(side=>!blocked(side))||'n';return{side,x:side==='w'?0:side==='e'?room.width:room.width/2,y:side==='n'?0:side==='s'?room.height:room.height/2};
}
export function mapCaption(label,x,y,iso,escape,kind='room',side='n'){
  const text=short(label,26),hasIcon=kind==='building'||kind==='room',height=hasIcon?34:25,width=Math.max(68,text.length*(hasIcon?8.3:7.5)+(hasIcon?57:24)),m=inverseMatrix(iso),top=kind==='building'?-108:kind==='room'?(['s','e'].includes(side)?28:-72):0,angle=['w','e'].includes(side)?-17:17;
  const icon=kind==='building'?'M3 16V4l8-2v14M11 7h5v9M2 16h15M6 6h1m-1 3h1m-1 3h1m2-6h1m-1 3h1m-1 3h1':/печа|принтер/i.test(label)?'M4 7V2h10v5M4 15H2V7h14v8h-2M5 12h8v6H5zM13 9h1':/переговор|встреч/i.test(label)?'M6 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm-5 9v-2a5 5 0 0 1 10 0v2m1-14a3 3 0 0 1 0 6m2 2a4 4 0 0 1 3 4v2':'M2 3h14v10H2zM9 13v3m-4 0h8';
  return `<g class="map-caption caption-${kind}" data-map-caption="true" data-caption-side="${side}" transform="translate(${x} ${y}) matrix(${m.a} ${m.b} ${m.c} ${m.d} 0 0)"><g class="caption-scale"><g transform="skewY(${angle})"><rect class="caption-plate" x="${-width/2}" y="${top}" width="${width}" height="${height}" rx="${height/2}"/>${hasIcon?`<circle class="caption-icon-bg" cx="${-width/2+19}" cy="${top+17}" r="13"/><g class="caption-icon" transform="translate(${-width/2+10} ${top+8})"><path d="${icon}"/></g><path class="caption-divider" d="M${-width/2+38} ${top+7}v20"/>`:''}<text class="caption-text" x="${hasIcon?19:0}" y="${top+(hasIcon?22:17)}" text-anchor="middle">${escape(text)}</text></g></g></g>`;
}
const extrusion=(iso,points,kind,style='')=>{const [,b,c,d]=points,faces=[[b,c,drop(c),drop(b)],[c,d,drop(d),drop(c)]];return`<g class="iso-extrusion ${kind}" style="${style}" aria-hidden="true"><path class="iso-face iso-face-right" d="${pathPolygon(faces[0])}"/><path class="iso-face iso-face-front" d="${pathPolygon(faces[1])}"/><path class="iso-edge" d="M${drop(b).x} ${drop(b).y}L${drop(c).x} ${drop(c).y}L${drop(d).x} ${drop(d).y}"/></g>`;};
export function resizeHandles(kind,id,width,height,selected=true){
  const edges=[['n',0,0,width,0,'верхний'],['e',width,0,width,height,'правый'],['s',width,height,0,height,'нижний'],['w',0,height,0,0,'левый']];
  const corners=[['nw',0,0,'верхний левый'],['ne',width,0,'верхний правый'],['se',width,height,'нижний правый'],['sw',0,height,'нижний левый']];
  const attrs=(axis,label)=>`data-resize-kind="${kind}" data-resize-id="${id}" data-resize-axis="${axis}" role="button" tabindex="${selected?0:-1}" aria-label="Изменить размер ${entityLabel[kind]}: ${label}" class="map-resize-edge ${axis}"`;
  return `<g class="map-resize-handles ${selected?'is-selected':''}">${selected?`<rect class="resize-selection" width="${width}" height="${height}" rx="2"/>`:''}${edges.map(([axis,x,y,x2,y2,label])=>`<path ${attrs(axis,label+' край')} d="M${x} ${y}L${x2} ${y2}"/>`).join('')}${corners.map(([axis,x,y,label])=>`<path ${attrs(axis,label+' угол')} d="M${x-4} ${y}H${x+4}"/>`).join('')}</g>`;
}
export function sceneSvg(scene,map,helpers){
  const iso=map.iso||isoTransform(scene),plans=scene.plans||[{floor:scene,x:0,y:0}];
  return `<defs>${mapArtDefs}<pattern id="office-dots" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".7" fill="#7fb5b0" fill-opacity=".16"/><path d="M0 0H24M0 0V24" stroke="#6c9b9a" stroke-opacity=".055"/></pattern></defs>${plans.map(plan=>floorScene(plan,map,helpers,iso)).join('')}`;
}
function floorScene(plan,map,{escape,seatSvg},iso){
  const floor=plan.floor||{id:'',width:plan.width,height:plan.height,rooms:[],seats:[],objects:[]},e=escape,worldTransform=isoMatrix(iso)+` translate(${plan.x} ${plan.y})`;
  const floorPoints=pointsForRect(iso,plan.x,plan.y,floor.width,floor.height),target=plan.floor?{kind:'floor',id:floor.id}:{kind:'building',id:plan.building.id};
  const roomSvg=room=>{
    const color=palette(room.color),selected=map.roomId===room.id&&!map.seatId&&!map.objectId,caption=zoneCaptionPlacement(room,floor.rooms),hideCaption=room.open||room.name.trim().toLocaleLowerCase('ru')==='коридор';


    const roomStyle=`--zone-ink:${color.ink};--zone-fill:${color.fill};--zone-header:${color.header}`;
    return`<g class="office-room map-zone ${room.open?'open-zone':''} ${selected?'selected':''}" data-room-shape="${room.id}" data-map-kind="room" data-map-id="${room.id}" transform="translate(${room.x} ${room.y})" style="${roomStyle}"><rect class="office-room-bg" data-zone-body="true" width="${room.width}" height="${room.height}" rx="3" data-layout="select-room" data-room="${room.id}"/>${hideCaption?'':`<g data-room-drag="${room.id}" data-layout="select-room" data-room="${room.id}" role="button" tabindex="0" aria-label="Зона ${e(room.name)}">${mapCaption(room.name,caption.x,caption.y,iso,e,'room',caption.side)}</g>`}${map.editing?resizeHandles('room',room.id,room.width,room.height,selected):''}${floor.seats.filter(s=>s.roomId===room.id).map(seat=>seatSvg(seat,iso)).join('')}</g>`;
  };
  const floorShell=`<g class="iso-floor-shell" aria-hidden="true"><path class="iso-floor-face" d="${pathPolygon([floorPoints[1],floorPoints[2],drop(floorPoints[2]),drop(floorPoints[1])])}"/><path class="iso-floor-face iso-floor-face-front" d="${pathPolygon([floorPoints[2],floorPoints[3],drop(floorPoints[3]),drop(floorPoints[2])])}"/><path class="iso-floor-edge" d="${pathPolygon(floorPoints)}"/></g>`;
  const roomShells=[...floor.rooms].sort((a,b)=>Number(b.open)-Number(a.open)).map(room=>{const color=palette(room.color),style=`--zone-ink:${color.ink};--zone-fill:${color.fill};--zone-header:${color.header}`;return extrusion(iso,pointsForRect(iso,plan.x+room.x,plan.y+room.y,room.width,room.height),`room ${room.open?'open':''}`,style);}).join('');
  const equipment=(floor.objects||[]).map(object=>{const parent=floor.rooms.find(room=>room.id===object.roomId);return`<g class="map-equipment-layer" data-parent-room="${parent?.id||''}" transform="translate(${parent?.x||0} ${parent?.y||0})">${objectSvg(object,map,e,iso)}</g>`;}).join('');
  const world=`<g class="iso-world" data-plan-building="${plan.building?.id||''}" data-plan-floor="${floor.id}" data-plan-level="${plan.level||floor.number||''}" data-missing-floor="${!plan.floor}" transform="${worldTransform}"><rect class="map-floor-fill" data-map-kind="${target.kind}" data-map-id="${target.id}" data-layout="select-floor" data-id="${floor.id}" width="${floor.width}" height="${floor.height}" rx="4"/><rect class="map-edit-grid" width="${floor.width}" height="${floor.height}" fill="url(#office-dots)"/><rect class="map-floor-edge" data-floor-edge="true" width="${floor.width}" height="${floor.height}" rx="4" fill="none"/><text class="map-floor-label" data-floor-label="true" x="0" y="-23" transform="${readableLabel(iso,0,-23)}">ПЛАН · ${floor.width} × ${floor.height}</text>${map.editing&&plan.floor?resizeHandles('floor',floor.id,floor.width,floor.height,false):''}${[...floor.rooms].sort((a,b)=>Number(b.open)-Number(a.open)).map(roomSvg).join('')}${equipment}${plan.building?`<g class="map-building-label" data-map-kind="building" data-map-id="${plan.building.id}" role="button" tabindex="0" aria-label="Корпус ${e(plan.building.name)}">${mapCaption(plan.building.name,floor.width/2,0,iso,e,'building')}${!plan.floor?mapCaption('Нет этажа '+plan.level,floor.width/2,floor.height/2,iso,e,'missing'):''}</g>`:''}</g>`;
  return`<g data-plan-shell="${plan.building?.id||''}">${floorShell}${roomShells}</g>${world}`;
}
function objectSvg(object,map,e,iso){
  const{width:w,height:h}=object,size=objectSize(object),color=palette(object.color||objectKinds[object.kind]?.color),rot=object.rotation||0,selected=map.objectId===object.id;
  return`<g class="map-object kind-${object.kind} ${selected?'selected':''}" data-map-kind="object" data-map-id="${object.id}" data-object="${object.id}" data-layout="select-object" data-room="${object.roomId||''}" role="button" tabindex="0" aria-label="${e(object.name)}" transform="translate(${object.x} ${object.y})" style="--object-ink:${color.ink};--object-fill:${color.fill}"><title>${e(object.name)}</title><rect class="object-hit" x="-10" y="-10" width="${size.width+20}" height="${size.height+20}" rx="4"/><g class="object-symbol">${furnitureArt(object.kind,w,h,rot)}</g>${object.kind==='marker'?`${mapCaption(object.name,size.width/2,size.height+8,iso,e,'marker')}`:''}${map.editing&&selected?`<g class="map-move-grip" data-map-move role="button" aria-label="Переместить ${e(object.name)}" transform="translate(${size.width/2} ${size.height/2})"><rect x="-16" y="-11" width="32" height="22" rx="6"/><path d="M-6 -4h1m5 0h1m5 0h1M-6 4h1m5 0h1m5 0h1"/></g>`:''}</g>`;
}
