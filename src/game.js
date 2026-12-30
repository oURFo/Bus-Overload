import {GripSite,MAX_HOLDERS,dependsOn,resolveGrips,LIMIT_PER_GRIP} from './grips.js';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import RAPIER from '@dimforge/rapier3d-compat';
const $=s=>document.querySelector(s);
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const PI=Math.PI;
const UI={waiting:$('#waitingCount'),scene:$('#scene'),count:$('#count'),inside:$('#insideCount'),roofCount:$('#roofCount'),rate:$('#rate'),meter:$('#meter'),stage:$('#stage'),msg:$('#centerMessage'),depart:$('#depart'),roof:$('#roof'),roofLabel:$('#roofLabel'),height:$('#height'),heightVal:$('#heightVal'),tip:$('#tip'),runTitle:$('#runTitle'),runText:$('#runText'),departure:$('#departureText'),progress:$('#journeyProgress'),toast:$('#toast'),modal:$('#modal'),content:$('#modalContent')};
let world,scene,camera,renderer,controls,bus,land,wheels=[],passengers=[],roofMeshes=[],clickables=[],windows=[[],[]],busColliders=new Set(),peopleByCollider=new Map(),held=null,roofHidden=false,phase='intro',phaseTime=0,last=0,accumulator=0,departure=0,arrived=0,drivingSet=new Set(),lastCounts={inside:0,roof:0,total:0},toastTimer,runOrigin=0;
const LIMIT=260, FLOOR=.68, ROOF=3.56, HALF_X=7.55/2, HALF_Z=4.30/3, H=1.68;
const ROWS=5, CAPACITY=ROWS*4, WAITING=14;
const palette=[0xf28749,0x4598c5,0x72b95c,0xe6bd3f,0x9b79c9,0xe66e79,0x2a9c97,0x5073a0,0xc56442,0xa9ae53,0x5bbcc0,0x98745e];
const skins=[0xf5c28f,0xe2a778,0xc88857,0x976043,0xf2d0ae,0xb7774f],hair=[0x303539,0x62432d,0x885c43,0xd5a25d,0x24272c];
let seed=1651;function rnd(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}const pick=a=>a[Math.floor(rnd()*a.length)];
const geometries=new Map(),materials=new Map();
function geoBox(x,y,z){let k='b'+[x,y,z].join(',');if(!geometries.has(k))geometries.set(k,new THREE.BoxGeometry(x,y,z));return geometries.get(k)}
function material(c,extra={}){let k=c+JSON.stringify(extra);if(!materials.has(k))materials.set(k,new THREE.MeshStandardMaterial({color:c,roughness:.83,...extra}));return materials.get(k)}
function mesh(group,geom,mat,x,y,z,shadow=true){let m=new THREE.Mesh(geom,mat);m.position.set(x,y,z);m.castShadow=shadow;m.receiveShadow=true;group.add(m);return m}
function box(g,x,y,z,w,h,d,c,extra={},shadow=true){return mesh(g,geoBox(w,h,d),material(c,extra),x,y,z,shadow)}
function sphere(g,x,y,z,r,c,scale=[1,1,1]){let k='s'+r;if(!geometries.has(k))geometries.set(k,new THREE.SphereGeometry(r,10,7));let m=mesh(g,geometries.get(k),material(c),x,y,z);m.scale.set(...scale);return m}
function cyl(g,x,y,z,r1,r2,h,c,axis='y',segments=12){let k='c'+[r1,r2,h,segments].join(',');if(!geometries.has(k))geometries.set(k,new THREE.CylinderGeometry(r1,r2,h,segments));let m=mesh(g,geometries.get(k),material(c),x,y,z);if(axis==='z')m.rotation.x=PI/2;if(axis==='x')m.rotation.z=PI/2;return m}
function colliderBox(x,y,z,w,h,d,{busPart=true,friction=.8}={}){const c=world.createCollider(RAPIER.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(x,y,z).setFriction(friction).setRestitution(0.02));if(busPart)busColliders.add(c.handle);return c}
function physBox(g,x,y,z,w,h,d,c,opts={}){let m=box(g,x,y,z,w,h,d,c,opts.mat??{},opts.shadow??true);let co=colliderBox(x,y,z,w,h,d,opts);m.userData.physics=co;return m}
function textTexture(text,bg,fg,w=512,h=128){const cv=document.createElement('canvas');cv.width=w;cv.height=h;const ctx=cv.getContext('2d');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=fg;ctx.font='900 '+Math.floor(h*.48)+'px sans-serif';ctx.fillText(text,w/2,h/2);const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;return t}
function sign(g,text,x,y,z,w,h,ry=0,bg='#164a50',fg='#fff7c1'){let m=mesh(g,new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:textTexture(text,bg,fg),side:THREE.DoubleSide}),x,y,z,false);m.rotation.y=ry;return m}
function clearGroup(g){if(g)scene.remove(g)}
function environment(){
 land=new THREE.Group();scene.add(land);box(land,0,-.17,0,200,.25,70,0x9abda5,{},false);
 box(land,0,-.055,-1,200,.11,12,0x5b7278,{},false);
 box(land,0,.07,7.6,200,.22,5.5,0xc4d4cf,{},false);
 box(land,0,.06,-8.9,200,.2,4.9,0xb9ccc5,{},false);
 box(land,0,.16,4.85,200,.17,.25,0xe8e3d2,{},false);
 for(let i=-16;i<17;i++){let d=box(land,i*6,-.004,-4.7,2.6,.018,.15,0xe9e7d3,{},false);}
 for(let i=-22;i<23;i++){let d=box(land,i*4,.18,7.4,.06,.014,5,0x9fb4b0,{},false);}
 for(let x=-78;x<80;x+=12){let block=new THREE.Group();block.position.x=x;land.add(block);let ht=3+Math.floor(rnd()*5);box(block,0,ht/2,-14,9,ht,5,pick([0x8fb2ac,0xbad2cd,0xc8bca1,0x86a7b1]),{},true);for(let j=0;j<ht/1.4;j++)for(let k=-3;k<=3;k++){box(block,k*1.13,.9+j*1.34,-11.48,.65,.72,.06,0x527e86,{roughness:.4},false)}box(block,0,ht+.1,-14,9.4,.22,5.4,0xe5daca);for(const z of [-10.2,12.2]){cyl(block,3,1,z,.12,.19,2,0x75684b);sphere(block,3,2.65,z,.95,0x548e6e,[1,1.15,1]);sphere(block,2.55,2.95,z,.7,0x83b080)}}
 for(let i=0;i<4;i++)box(land,-9.7+1.1*i,.01,3.8,.82,.026,.33,0xf1e6c9,{},false);
 const stop=new THREE.Group();stop.position.set(6.6,0,7.7);land.add(stop);
 cyl(stop,0,1.6,0,.085,.14,3.2,0x55736f);box(stop,0,2.9,0,.88,.75,.12,0x1d746a);sign(stop,'BUS',0,2.9,.07,.78,.38,0,'#1d746a','#ffffff');box(stop,0,2.26,0,.7,.35,.09,0xeef2e2);sign(stop,'01',0,2.26,.052,.55,.31,0,'#eef2e2','#265c59');
 let shelter=new THREE.Group();shelter.position.set(-3,0,8.9);land.add(shelter);for(let x of [-2.5,2.5])for(let z of [-.9,.9])cyl(shelter,x,1.2,z,.065,.085,2.4,0x608782);box(shelter,0,2.52,0,5.6,.16,2.4,0x3d7f79);box(shelter,0,.63,.45,4,.15,.55,0xd7c28c);for(let x of [-1.7,1.7])box(shelter,x,.35,.45,.13,.55,.13,0x506f70);
 box(land,1.7,.19,6.01,11,.025,3,0xf2d990,{},false);for(let x=-3.5;x<7;x+=.7)box(land,x,.215,4.58,.37,.016,.13,0xf6efc9,{},false);
}
function createBus(){
 handles.length=0;
 bus=new THREE.Group();scene.add(bus);
 const body=0xeec052,trim=0x245968,dark=0x263e46,glass=0x83c2d1,seat=0x348f91,metal=0x91a3a2;
 const length=2*HALF_X,width=2*HALF_Z;
 physBox(bus,0,FLOOR-.14,0,length,.28,width,0x4b7176);
 box(bus,0,.34,0,length,.28,width,trim);
 for(let x of [-2.55,2.55])for(let z of [-1.31,1.31]){
 const wheel=new THREE.Group();wheel.position.set(x,.62,z);bus.add(wheel);cyl(wheel,0,0,0,.63,.63,.39,0x263339,'z',16);cyl(wheel,0,0,z>0?.21:-.21,.36,.36,.08,0x9caaa9,'z',12);for(let a=0;a<6;a++)box(wheel,.25*Math.cos(a*PI/3),.25*Math.sin(a*PI/3),z>0?.26:-.26,.075,.075,.027,0x526b70);wheels.push(wheel);
 }
 // All roof collision is permanent, independent from presentation.
 roofMeshes.push(physBox(bus,0,ROOF+.12,0,length,.24,width,body));
 const deck=ROOF+.24;
 // Two condenser housings and side ducts leave open pockets for riders.
 for(const x of [-1.7,1.7]){
  const corners=[];
  for(const side of [-1,1])corners.push([-.78,.78].map(z=>V(x+side*.59,deck+.68,z)));
  handles.push(new GripSite('ac',corners,true));
  roofMeshes.push(physBox(bus,x,deck+.34,0,1.18,.68,1.62,0xe6eeed));
  for(const z of [-.39,.39]){
   roofMeshes.push(cyl(bus,x,deck+.695,z,.34,.34,.03,trim));
   for(let i=-2;i<=2;i++)roofMeshes.push(box(bus,x+i*.11,deck+.72,z,.038,.025,.59,metal));
  }
  for(const side of [-1,1])for(let i=0;i<3;i++)
   roofMeshes.push(box(bus,x,deck+.22+i*.11,side*.815,.91,.055,.02,trim));
 }
 for(const side of [-1,1]){
  handles.push(new GripSite('duct',[[-1.32,1.32].map(x=>V(x,deck+.44,side*1.17))],true));
  roofMeshes.push(physBox(bus,0,deck+.22,side*1.17,2.7,.44,.29,trim));
  roofMeshes.push(box(bus,0,deck+.45,side*1.17,2.63,.035,.24,metal));
  const x=side*(HALF_X-.09);
  physBox(bus,x,1.12,0,.18,.88,width,body);
  physBox(bus,x,2.36,0,.18,1.60,width,glass,{mat:{transparent:true,opacity:.43,depthWrite:false}});
  physBox(bus,x,3.36,0,.18,.4,width,body);
  const end=side*(HALF_X+.01);
  box(bus,end,.77,0,.09,.14,width,trim);
  for(const z of [-1,1])box(bus,end,1.1,z,.08,.24,.38,side>0?0xfff7bc:0xe36a49);
  sign(bus,'08  PARK',end,3.32,0,1.64,.34,side*PI/2,'#223c43','#ffdf6c');
 }
 // The two end bays on the curb side are permanent entrances.
 const edges=[[-HALF_X,-2.28],[-2.28,0],[0,2.28],[2.28,HALF_X]];
 const sides=[{z:HALF_Z,edges},{z:-HALF_Z,edges}];
 for(let side=0;side<2;side++){const {z,edges}=sides[side];let s=Math.sign(z);
 for(const [a,b] of edges){const x=(a+b)/2,w=b-a;
 physBox(bus,a+.025,2.19,z,.085,2.98,.16,trim);
 if(side===0&&Math.abs(x)>2.28){
  // Sliding rails share one door capacity, clear of the front and rear end panels.
  const left=a===-HALF_X?a+.18:a+.0675;
  const right=b===HALF_X?b-.18:b-.0175;
  handles.push(new GripSite('door',[left,right].map(post=>[.92,3.16].map(y=>V(post,y,z-.08)))));
  for(const post of [left,right]){
   box(bus,post,2.04,z-.08,.055,2.24,.055,0xffcc43);
  }
  physBox(bus,x,3.39,z,w,.34,.16,body);
  box(bus,x,FLOOR+.005,z-.07,w-.09,.015,.15,0xffcc43);
  continue;
 }
 physBox(bus,x,1.22,z,w-.035,1.08,.15,body);box(bus,x,1.05,z+s*.10,w-.035,.19,.035,trim);physBox(bus,x,3.38,z,w-.035,.33,.15,body);
 let pane=physBox(bus,x,2.52,z,w-.12,1.39,.11,glass,{mat:{transparent:true,opacity:.38,roughness:.18,depthWrite:false},shadow:false});let obj={mesh:pane,collider:pane.userData.physics,open:false,kind:'window',side};windows[side].push(obj);pane.userData.action=()=>{if(obj.open&&nearOpening(obj)){toast('車窗有乘客阻擋');return}setOpening(obj,!obj.open);updateControls()};clickables.push(pane);
 // A click-friendly frame strip persists when a window is open.
 let rim=box(bus,x,1.79,z+s*.1,w-.10,.07,.11,trim);rim.userData.action=pane.userData.action;clickables.push(rim);
 }
 physBox(bus,HALF_X-.05,2.19,z,.1,2.98,.18,trim);
 }
 const seatPositions=[];
 for(let row=0;row<ROWS;row++){
  const x=(row-(ROWS-1)/2)*.91-.025;
  for(const z of [-1.077,-.55,.55,1.077]){
   physBox(bus,x,1.05,z,.58,.16,.49,seat);
   physBox(bus,x-.305,1.46,z,.12,.87,.49,seat);
   box(bus,x,.86,z,.16,.3,.16,metal);
   handles.push(new GripSite('seat',[[V(x-.305,1.9,z-.21),V(x-.305,1.9,z+.21)]]));
   seatPositions.push([x+.055,z]);
  }
 }
 box(bus,0,FLOOR+.004,0,4.56,.008,.58,0x608b8b);
 physBox(bus,3.32,1.23,-.85,.46,.6,.82,trim);
 const steering=cyl(bus,3.04,1.67,-.85,.19,.19,.055,dark,'x');steering.rotation.z=PI/2.6;
 sign(bus,'BUS OVERLOAD',0,1.29,HALF_Z+.09,2.43,.4,0,'#245968','#f7eeb8');
 return seatPositions;
}
function createPerson(x,y,z,{seated=false,queue=false,initial=false,active=true}={}){
 const size=.94+rnd()*.1,r=(seated ? .235 : initial ? .205 : .25)*size,hh=(seated ? .56 : .9)*size-r;
 // Spawn relative to the supporting surface, including individual height variation.
 y+=hh+r+.015;
 const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x,y,z).setLinearDamping(.65).setAngularDamping(3).setCcdEnabled(true).setCanSleep(true));
 const collider=world.createCollider(RAPIER.ColliderDesc.capsule(hh,r).setDensity(1.4).setFriction(.68).setRestitution(.025),body);
 const group=new THREE.Group();scene.add(group);const shirt=pick(palette),skin=pick(skins),hairColor=pick(hair),pants=pick([0x374b59,0x52626f,0x3f4b4c,0x534a43]);
 // Standing height 1.80 m before scaling. Shift the upper body down for seated hips.
 const arms=[];
 const t=seated ? -.18 : .16;
 sphere(group,0,t,0,.27,shirt,[.79,1.43,.95]);
 sphere(group,0,t-.31,0,.21,pants,[.91,.68,1.08]);
 cyl(group,0,t+.395,0,.077,.085,.15,skin,'y',8);
 sphere(group,0,t+.57,0,.148,skin,[.94,1.08,.96]);
 sphere(group,-.014,t+.64,0,.15,hairColor,[.95,.66,.98]);
 for(const s of [-1,1])sphere(group,.126,t+.58,s*.055,.018,0x273c42);
 sphere(group,.143,t+.54,0,.029,skin,[1,.8,.8]);
 for(const s of [-1,1]){
  const arm=cyl(group,.012,t-.04,s*(seated ? .212 : .263),.075,.09,.58,shirt,'y',8);
  arm.rotation.x=seated ? 0 : s*.14;
  const hand=sphere(group,.035,t-.37,s*(seated ? .216 : .304),.078,skin);
  arms.push({arm,hand,origin:arm.position.clone(),rotation:arm.quaternion.clone(),
   rest:hand.position.clone(),shoulder:V(.012,t+.25,s*.21)});
  if(seated){
   cyl(group,.18,-.47,s*.115,.094,.099,.38,pants,'x',8);
   cyl(group,.365,-.69,s*.115,.082,.09,.45,pants,'y',8);
   box(group,.42,-.93,s*.115,.24,.12,.17,0x303a3a);
  }else{
   cyl(group,0,-.48,s*.109,.101,.08,.69,pants,'y',8);
   box(group,.052,-.84,s*.109,.255,.12,.175,0x303a3a);
  }
 }
 group.scale.setScalar(size);group.rotation.y=queue?-PI/2:0;
 if(queue)body.setRotation({x:0,y:-Math.SQRT1_2,z:0,w:Math.SQRT1_2},true);
 let p={body,collider,group,arms,queue,initial,seated,active,r,hh,grabbed:false,dropped:false,wasBoarded:initial,stable:false,balance:true,origin:V(x,y,z),id:passengers.length+1};
 group.traverse(o=>{o.userData.person=p});
 body.lockRotations(true,true);body.setEnabled(active);group.visible=active;
 passengers.push(p);peopleByCollider.set(collider.handle,p);return p
}
function activatePerson(p){p.active=true;p.body.setEnabled(true);p.group.visible=true;p.body.wakeUp()}
function waitingSpot(i){
 const row=Math.floor(i/7);
 if(row<3)return {x:(i%7-3)*1.12,z:4.95+row*1.05};
 const extra=i-21;
 return {x:(extra%2?1:-1)*(4.48+Math.floor(extra/6)*1.08),z:4.95+(extra%3)*1.05};
}
function refill(){
 if(phase!=='load')return;
 const active=passengers.filter(p=>p.active);
 let count=0;
 for(const p of active){
  if(!p.queue)continue;
  const t=p.body.translation();
  if(Math.hypot(t.x-p.origin.x,t.z-p.origin.z)>.65||t.y>1.45){
   p.queue=false;
  }else count++;
 }
 if(count>=WAITING||active.length>=LIMIT)return;
 // Test the full capsule, including horizontal people and displaced bystanders.
 for(let i=0;i<33;i++){
  const {x,z}=waitingSpot(i);
  if(world.intersectionWithShape({x,y:.96,z},{x:0,y:0,z:0,w:1},new RAPIER.Capsule(.65,.30)))continue;
  createPerson(x,0,z,{queue:true});return;
 }
}
const reactions={
 grab:['欸！放我下來！','我自己會走啦！','抓錯人了吧？','我的包包！'],
 push:['借過要講啦！','欸，踩到我了！','別再擠了啦！','誰的手肘啊？','我臉貼窗了啦！'],
 hard:['靠！擠屁啊！','你趕著投胎喔！','撞三小啦！','有沒有長眼睛啊！','搞什麼鬼啊！'],
 slip:['抓不住啦！','手要斷了啦！','快拉我一把！'],
 fall:['讓我站起來啦！','誰來扶我一下？','哎唷，我的腰！']
};
let bubble=null, nextTalk=0;
function silence(){
 bubble?.el.remove();
 bubble=null;
}
function complain(p,kind){
 const now=performance.now(), angry=kind==='hard';
 if(p.dropped||!p.active||(roofHidden&&onTop(p.body.translation())))return;
 const interrupt=bubble&&((bubble.kind==='grab'&&kind==='push')||(angry&&bubble.kind!=='hard'));
 if(now<nextTalk&&!interrupt)return;
 if(now<(p.quietUntil||0)&&!angry)return;
 silence();
 const el=document.createElement('div'),lines=reactions[kind];
 el.className='speech '+kind;
 el.textContent=lines[Math.floor(Math.random()*lines.length)];
 UI.scene.append(el);
 bubble={el,p,kind,until:now+1650};
 nextTalk=now+1950;
 p.quietUntil=now+3600;
}
function drawSpeech(now){
 if(!bubble)return;
 const {p,el,until}=bubble;
 if(now>until||phase==='result'||p.dropped||!p.group.visible){silence();return}
 const pos=p.group.localToWorld(V(0,(p.hh+p.r)/p.group.scale.x,0)).project(camera);
 el.hidden=Math.abs(pos.z)>1||Math.abs(pos.x)>1||Math.abs(pos.y)>1;
 el.style.left= Math.max(85,Math.min(innerWidth-85,(1+pos.x)*innerWidth/2))+'px';
 el.style.top=Math.max(55,(1-pos.y)*innerHeight/2-16)+'px';
}
// Only react to actual passenger contacts during a drag or shortly after release.
function checkPush(p){
 let victim,peak=0;
 world.contactPairsWith(p.collider,c=>{
  const other=peopleByCollider.get(c.handle);
  if(!other||other.grabbed||other.dropped||!other.active)return;
  world.contactPair(p.collider,c,m=>{
   let impulse=0;
   for(let i=0;i<m.numContacts();i++)impulse+=m.contactImpulse(i);
   const impact=impulse/other.body.mass();
   if(impact>peak){peak=impact;victim=other}
  });
 });
 if(peak>.32)complain(victim,peak>1.6?'hard':'push');
}
function regainBalance(p){
 if(p.swinging||p.balance||p.grabbed||p.dropped)return;
 if(p.rest>0){p.rest--;return}
 if(p.body.isSleeping())return;
 const up=V(0,1,0).applyQuaternion(p.group.quaternion);
 if(up.y>.9)p.fell=false;
 if(up.y>.9995)return;
 const v=p.body.linvel();
 if(Math.abs(v.y)>2.5)return;
 let touching=false;
 world.contactPairsWith(p.collider,()=>{touching=true});
 if(!touching)return;
 if(up.y<.45&&!p.fell){p.fell=true;complain(p,'fall')}
 // Rotate through contacts. Never move the body directly or disable collision.
 const axis=V(-up.z,0,up.x);
 if(axis.lengthSq()<1e-6)axis.set(1,0,0);
 const speed=Math.min(3.6,Math.acos(clamp(up.y,-1,1))*6);
 axis.normalize().multiplyScalar(speed*(phase==='drive' ? .36 : .65));
 const a=p.body.angvel();
 p.body.setAngvel({x:a.x*.35+axis.x,y:a.y*.92,z:a.z*.35+axis.z},true);
}
function setup(){
 practicePending=false;
 camera.fov=42;camera.updateProjectionMatrix();
 if(ride){scene.remove(ride,mountain);ride=null}
 endLesson();
 if(held)release(null,false);press=null;
 silence();nextTalk=0;
 if(world)world.free();world=new RAPIER.World({x:0,y:-9.81,z:0});world.timestep=1/60;
 world.numSolverIterations=6;world.numAdditionalFrictionIterations=2;
 clearGroup(bus);clearGroup(land);for(const p of passengers)p.group.removeFromParent();
 passengers=[];busColliders=new Set();peopleByCollider=new Map();wheels=[];roofMeshes=[];clickables=[];windows=[[],[]];held=null;seed=1651;phase='intro';phaseTime=0;departure=0;arrived=0;drivingSet.clear();roofHidden=false;lastCounts={inside:0,roof:0,total:0};
 colliderBox(0,-.12,0,200,.24,60,{busPart:false,friction:1});environment();let seats=createBus();
 for(let [x,z] of seats)createPerson(x,1.13,z,{seated:true,initial:true,active:false});
 // Ten stand in the aisle, eighteen behind the seats and twelve by the front door.
 const stand=(x,z)=>createPerson(x,FLOOR,z,{initial:true,active:false});
 for(let i=0;i<10;i++)stand(-1.95+i*.435,0);
 for(const x of [-3.35,-2.89,-2.43,2.42,2.86]){
  for(let j=0;j<6;j++)stand(x,-1.095+j*.445);
 }
 for(let i=0;i<WAITING;i++){
  const {x,z}=waitingSpot(i);
  createPerson(x,0,z,{queue:true});
 }
 refillClock=0;bus.position.x=-21;
 setView('iso');updateControls();UI.depart.disabled=true;UI.progress.style.width='0%';UI.stage.textContent='公車進站中';UI.runTitle.textContent='中央站';UI.runText.textContent='公車正在抵達';UI.departure.textContent='等待公車停靠。';UI.depart.innerHTML='發車！<span>▶</span>';UI.msg.hidden=false;UI.msg.innerHTML='公車進站中<small>20 人坐滿，另有 40 人站立</small>';UI.modal.hidden=true;UI.tip.innerHTML='<b>玩法</b><p>拖住候車乘客，從車門或車窗送進車廂，再用透視整理人群。</p>';runOrigin=performance.now();updateHUD();
}
function setOpening(item,open){if(!item)return;item.open=open;item.collider.setEnabled(!open);item.mesh.visible=!open;if(item.frame)item.frame.visible=!open}
function nearOpening(item){if(!item)return false;let pos=item.mesh.position,sx=item.mesh.geometry.parameters.width/2,sy=item.mesh.geometry.parameters.height/2;
 return passengers.some(p=>{if(!p.active)return false;let t=p.body.translation();return Math.abs(t.x-pos.x)<sx+p.r&&Math.abs(t.y-pos.y)<sy+p.hh+p.r&&Math.abs(t.z-pos.z)<.30+p.r})}
function toggleWindows(side){if(phase!=='load')return;let group=windows[side],open=group.some(w=>!w.open),blocked=0;
 for(let w of group){if(!open&&nearOpening(w)){blocked++;continue}setOpening(w,open)}if(blocked)toast('部分車窗被乘客阻擋');updateControls()}
function toggleRoof(){if(phase==='intro')return;roofHidden=!roofHidden;if(stage===3&&roofHidden)showLesson(4);for(let m of roofMeshes)m.visible=!roofHidden;
 // Rendering only. Roof colliders are never toggled.
 updateControls();toast(roofHidden?'車廂透視：頂棚碰撞仍然存在':'已恢復頂棚顯示');}
function updateControls(){
 $('#touchRoof').setAttribute('aria-pressed',String(roofHidden));
 $('#touchRoof').textContent=roofHidden?'復原頂棚':'透視';
 $('#touchRoof').disabled=phase==='intro';
 UI.roof.classList.toggle('active',roofHidden);UI.roofLabel.textContent=roofHidden?'頂棚隱藏 · 物理碰撞保留':'頂棚正常顯示';
 for(let i=0;i<2;i++){
 let a=$('#windows'+i),c=windows[i].filter(w=>w.open).length;a.classList.toggle('active',c>0);a.querySelector('b').textContent=c===0?'關閉':c===windows[i].length?'開啟':c+' 扇開啟';a.disabled=phase!=='load';
 }UI.roof.disabled=phase==='intro';UI.height.disabled=!held;
}
const mobile=matchMedia('(pointer:coarse), (max-width:700px), (max-height:500px)');
let selectedView='iso';
function touchMenu(open){
 $('#game').classList.toggle('menu-open',open);
 $('#touchMenu').setAttribute('aria-expanded',String(open));
}
function setView(type){
 selectedView=type;
 if(held)held.cameraShift=0;
 touchMenu(false);
 const target=V(0,1.3,1.25),positions={iso:phase==='drive'?V(15,10,14):V(8,12,19),top:V(0,20,.01),right:V(0,7,18),left:V(0,7,-18),front:V(17,8,0),back:V(-17,8,0)};
 controls.target.copy(target);camera.position.copy(positions[type]);if(mobile.matches){
  // Keep both ends of the bus and the queue visible on narrow screens.
  const offset=camera.position.sub(target);
  const distance=Math.max(innerHeight/innerWidth*13.4,innerWidth>innerHeight?17:15);
  target.z=2.15;
  camera.position.copy(offset.setLength(distance)).add(target);
 }controls.update();if(held)heightChange(held.height);document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===type))
}
function toast(t){UI.toast.textContent=t;UI.toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>UI.toast.classList.remove('show'),2300)}
let pointer=new THREE.Vector2(),ray=new THREE.Raycaster(),plane=new THREE.Plane(V(0,1,0),0),hit=V(),press=null,grabMarker;
function setPointer(e){const r=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(pointer,camera)}
function currentPos(p){let t=p.body.translation();return V(t.x,t.y,t.z)}
function inCabin(t){return Math.abs(t.x)<HALF_X-.13&&Math.abs(t.z)<HALF_Z-.12&&t.y>FLOOR+.18&&t.y<ROOF-.02}
function onTop(t){return Math.abs(t.x)<HALF_X+0.17&&Math.abs(t.z)<HALF_Z+.17&&t.y>ROOF+.20&&t.y<12}
function pointerTarget(y){plane.constant=-y;return ray.ray.intersectPlane(plane,hit)?hit.clone():null}
function startGrab(p,e){if(phase!=='load'||!p.active||p.dropped)return;

 if((stage===1||stage===2)&&!p.initial){
  trainee=p;showLesson(2);
 }
 complain(p,'grab');p.grabbed=true;p.queue=false;p.balance=false;p.body.lockRotations(false,true);p.body.wakeUp();let t=currentPos(p);
 let inside=inCabin(t);let y=inside?t.y:onTop(t)?t.y:Math.max(H,t.y);
 y=Math.min(y,Number(UI.height.max));
 let at=pointerTarget(y)||t.clone();held={id:e.pointerId,p,tilt:false,target:V(t.x,y,t.z),offset:V(t.x-at.x,0,t.z-at.z),height:y,pointer:{x:e.clientX,y:e.clientY},lastVelocity:V(),lastMove:performance.now()};
 $('#game').classList.add('grabbing');
 $('#touchHeight').textContent=y.toFixed(2)+' m';
 $('#touchTilt').textContent='轉橫向';
 if(y>5)heightChange(y);
 controls.enabled=false;renderer.domElement.setPointerCapture(e.pointerId);renderer.domElement.style.cursor='grabbing';UI.height.value=clamp(y,.78,Number(UI.height.max));UI.heightVal.textContent=y.toFixed(2)+' m';UI.height.disabled=false;
 grabMarker.visible=true;UI.tip.innerHTML='<b>已抓住乘客</b><p>拖曳調整位置。滾輪／W S 升降，Q 切換橫向；快速拖動後放開可投擲。</p>';
}
function pointerDown(e){
 if(held){e.stopImmediatePropagation();return}
 if(e.pointerType==='touch'&&!e.isPrimary){press=null;return}
 if(e.button!==0||phase!=='load')return;
 press=null;setPointer(e);
 let candidates=passengers.filter(p=>p.active&&!p.dropped&&(!roofHidden||!onTop(p.body.translation()))).map(p=>p.group);
 // Ignore transparent panes for selection, but solid hull and visible roof block selection.
 const hits=ray.intersectObjects([...candidates,...clickables.filter(o=>o.visible),...(!roofHidden?roofMeshes.filter(o=>o.visible):[])],true);
 let first=hits[0];
 if(!first&&e.pointerType==='touch'){
  // Enlarge only queue targets in empty screen space. Never bypass a roof or window hit.
  let closest=null,best=20;
  for(const p of passengers){
   if(!p.queue||!p.active||!p.group.visible)continue;
   const pos=p.group.position.clone().project(camera);
   if(Math.abs(pos.z)>1)continue;
   const distance=Math.hypot((pos.x+1)*innerWidth/2-e.clientX,(1-pos.y)*innerHeight/2-e.clientY);
   if(distance<best){closest=p;best=distance}
  }
  if(closest){startGrab(closest,e);e.stopImmediatePropagation()}
  return;
 }
 if(!first)return;
 if(first.object.userData.person){startGrab(first.object.userData.person,e);e.stopImmediatePropagation();return}
 if(first.object.userData.action)press={id:e.pointerId,action:first.object.userData.action,x:e.clientX,y:e.clientY};
}
function moveHeld(e){if(!held||e.pointerId!==held.id)return;setPointer(e);held.pointer={x:e.clientX,y:e.clientY};
 let at=pointerTarget(held.height);if(at){let newTarget=at.add(held.offset);newTarget.y=held.height;newTarget.x=clamp(newTarget.x,-13,13);newTarget.z=clamp(newTarget.z,-7.5,10);
 let dt=clamp((performance.now()-held.lastMove)/1000,.012,.15);held.lastVelocity.copy(newTarget.clone().sub(held.target).divideScalar(dt)).clampLength(0,14);held.lastMove=performance.now();held.target.copy(newTarget);}
}
// Keep the drag plane below the camera even when lifting above the bus.
function followLift(y){
 const shift=Math.max(0,y-5);
 const delta=shift-(held.cameraShift||0);
 camera.position.y+=delta;
 controls.target.y+=delta;
 camera.updateMatrixWorld();
 held.cameraShift=shift;
}
function heightChange(y){
 if(!held)return;held.height=clamp(y,.76,Number(UI.height.max));
 followLift(held.height);
 const fake={clientX:held.pointer.x,clientY:held.pointer.y};setPointer(fake);
 let at=pointerTarget(held.height);if(at){held.offset.x=held.target.x-at.x;held.offset.z=held.target.z-at.z}
 held.target.y=held.height;$('#touchHeight').textContent=held.height.toFixed(2)+' m';UI.height.value=held.height;UI.heightVal.textContent=held.height.toFixed(2)+' m';
}
function release(e,throwIt=true){
 if(!held||(e&&e.pointerId!==held.id))return;
 stopLift();
 $('#game').classList.remove('grabbing');
 followLift(0);
 const id=held.id;let {p,lastVelocity,lastMove}=held;
 p.rest=20;p.grabbed=false;if(p===trainee)p.releasedAt=performance.now();let t=currentPos(p);let v=p.body.linvel();let out=V(v.x,v.y,v.z);
 if(throwIt&&performance.now()-lastMove<120){out.lerp(lastVelocity,.24).clampLength(0,9)}
 else out.multiplyScalar(.35);
 p.body.setLinvel({x:out.x,y:out.y,z:out.z},true);held=null;grabMarker.visible=false;controls.enabled=true;
 if(renderer.domElement.hasPointerCapture(id))renderer.domElement.releasePointerCapture(id);
 renderer.domElement.style.cursor='grab';UI.height.disabled=true;UI.heightVal.textContent='—';UI.tip.innerHTML='<b>整理車廂</b><p>門口擠滿了？切換車廂透視，把裡面的乘客往深處推擠。</p>';
}
function pointerUp(e){if(held){release(e);return}if(press&&press.id===e.pointerId){if(Math.hypot(e.clientX-press.x,e.clientY-press.y)<6&&phase==='load')press.action();press=null}}
// Once a rider is lost, follow the road in route coordinates, away from the
// bus-local station floor. Keep forward momentum and tumble over the guardrail.
function leaveBus(p,t){
 letGo(p);
 const r=route[rideTick],v=p.body.linvel();
 const side=Math.sign(t.z)||Math.sign(r.az)||1;
 p.dropped=true;
 p.fall={index:rideTick,distance:r.dist,speed:clamp(r.v+v.x,0,r.v+2),
  side,offset:t.x,lateral:t.z,height:t.y,up:Math.max(3.9,v.y),
  outward:clamp(side*v.z,6.5,10),spin:side*(4+p.id%4)};
 p.body.setEnabled(false);
 p.group.visible=true;
 mountain.add(p.group);
 tumble(p);
}
function tumble(p){
 const f=p.fall,g=p.group,dt=1/HZ;
 f.distance+=f.speed*dt;
 f.speed*=.982;
 while(f.index<route.length-1&&route[f.index].dist<f.distance)f.index++;
 const r=route[f.index],c=Math.cos(r.heading),s=Math.sin(r.heading);
 f.lateral+=f.side*f.outward*dt;
 if(Math.abs(f.lateral)>6)f.outward*=.96;
 f.height+=f.up*dt;
 f.up-=9.81*dt;
 // Longitudinal falls can start behind the bumper. Clear the shoulder first.
 if(Math.abs(f.lateral)<5.4)f.height=Math.max(f.height,1.34*clamp((Math.abs(f.lateral)-2.2)/1.65,0,1));
 g.position.set(r.x+c*f.offset-s*f.lateral,r.y+f.height+r.grade*f.offset,r.z+s*f.offset+c*f.lateral);
 g.rotateX(f.spin*dt);g.rotateZ(2.4*dt);
 if(f.height < -19){p.active=false;g.visible=false;g.removeFromParent()}
}
const handles=[];
let peakLoad=0,slips=0;
function releaseHand(a){
 if(!a.grip)return;
 if(a.grip.joint)world.removeImpulseJoint(a.grip.joint,true);
 a.arm.position.copy(a.origin);a.arm.quaternion.copy(a.rotation);a.arm.scale.y=1;
 a.hand.position.copy(a.rest);
 if(a.grip.other)a.grip.other.heldBy=null;
 else a.grip.handle.release(a.owner);
 a.grip=null;
 a.owner.retry=rideTick+24+a.owner.id%17;
}
function letGo(p){
 for(const a of p.arms)releaseHand(a);
 if(p.heldBy)releaseHand(p.heldBy);
}
function reach(p){
 const current=p.arms.find(a=>a.grip);
 if(current&&(!current.grip.other||(p.swinging&&p.supported)))return;
 p.retry=rideTick+12+p.id%6;
 const here=p.group.position,roof=here.y>ROOF+.20;
 // Allow a last reach just outside the edge, but never through the ceiling.

 if(!roof&&!inCabin(here)&&(here.y<FLOOR+.18||Math.abs(here.z)>HALF_Z+.48||Math.abs(here.x)>HALF_X+.48))return;
 // Compare both hands first, then commit only the best reachable target.
 let best=Infinity,choice=null;
 for(const arm of p.arms){
  const shoulder=arm.shoulder.clone().multiplyScalar(p.group.scale.x).applyQuaternion(p.group.quaternion).add(here);
  function consider(rail,handle,other){
   const [start,end]=rail;
   const along=end.clone().sub(start);
   const t=clamp(shoulder.clone().sub(start).dot(along)/along.lengthSq(),0,1);
   const point=start.clone().lerp(end,t);
   const d=shoulder.distanceTo(point);
   if(d<.08||d>.81)return;
   const score=d+(other ? .22 : 0);
   if(score<best){best=score;choice={arm,point,handle,other,rail,t}}
  }
  for(const h of handles){
   if(h.roof!==roof||h.full)continue;
   for(const rail of h.rails)consider(rail,h,null);
  }
  if(!current)for(const q of drivingSet){
   if(q===p||q.dropped||q.heldBy||roof!==(q.group.position.y>ROOF+.20))continue;
   if(shoulder.distanceToSquared(q.group.position)>.81**2||dependsOn(q,p))continue;
   const side=shoulder.clone().sub(q.group.position).applyQuaternion(q.group.quaternion.clone().invert()).z<0?-1:1;
   const top=V(0,q.seated ? .07 : .41,side*.18).multiplyScalar(q.group.scale.x);
   const start=top.clone().applyQuaternion(q.group.quaternion).add(q.group.position);
   consider([start,start.clone().lerp(q.group.position,.45)],null,q);
  }
 }
 if(!choice)return;
 if(choice.handle&&!choice.handle.reserve(p))return;
 if(current)releaseHand(current);
 const {arm,point,handle,other}=choice;
 arm.owner=p;
 if(other)other.heldBy=arm;
 let rail=choice.rail,t=choice.t;
 if(other){
  const start=point.clone().sub(other.group.position).applyQuaternion(other.group.quaternion.clone().invert());
  const side=Math.sign(start.z);
  rail=[start,...(other.seated?[V(0,-.46,side*.12),V(.36,-.48,side*.12),V(.36,-.86,side*.12)]:[V(0,-.79,side*.11)]).map(v=>v.multiplyScalar(other.group.scale.x))];
  t=0;
 }
 arm.grip={point,handle,other,rail,t,local:rail[0].clone().lerp(rail[1],t),offset:here.clone().sub(point),load:0};
}
// A rope joint goes slack when the elbow bends. Rapier transmits the pull
// back through each shoulder while leaving the chain free to swing.
let busAnchor;
function swingChains(riders,r){
 for(const p of riders)p.swinging=false;
 for(const root of riders){
  const grip=root.arms.find(a=>a.grip)?.grip;
  if(!grip?.handle||grip.handle.kind==='seat')continue;
  const footing=6+(root.id%4)*1.5; // Stagger loss of footing across chains.
  if(!grip.joint&&(!root.heldBy||Math.abs(r.az)<footing))continue;
  const roof=grip.handle.roof;
  for(let p=root;p;p=p.heldBy?.owner){
   const arm=p.arms.find(a=>a.grip),g=arm.grip;
   p.swinging=true;
   if(!g.joint){
    const shoulder=arm.shoulder.clone().multiplyScalar(p.group.scale.x);
    const rope=RAPIER.JointData.rope((g.other ? .86 : .72)*p.group.scale.x,shoulder,g.local);
    g.joint=world.createImpulseJoint(rope,p.body,g.other?.body??busAnchor,true);
   }
   // Lift feet clear of the deck during a hard turn, then let gravity
   // drop the outer links below their pivot once they clear the edge.
   const pos=p.group.position,v=p.body.linvel();
   const pull=clamp((Math.abs(r.az)-4)/7,0,1);
   const edge=clamp((HALF_Z+.55-Math.abs(pos.z))/.65,0,1);
   const height=roof?ROOF+1.65:2.05;
   const lift=edge*pull*clamp(11+(height-pos.y)*42-v.y*7,0,36);
   p.body.addForce({x:0,y:lift*p.body.mass(),z:r.az*pull*.65*p.body.mass()},true);
   const up=V(0,1,0).applyQuaternion(p.group.quaternion);
   const target=V(0,1,-r.az*.065).normalize();
   const spin=up.cross(target).multiplyScalar(7).addScaledVector(p.body.angvel(),.36);
   p.body.setAngvel(spin,true);
  }
 }
}
function syncGrip(g){
 g.point.copy(g.local);
 if(g.other)g.point.applyQuaternion(g.other.group.quaternion).add(g.other.group.position);
}
function slideGrip(p,g,r){
 const stress=clamp((Math.abs(r.az)-4)/10,0,1);
 const {rail,other}=g;
 const i=Math.min(Math.floor(g.t),rail.length-2);
 const tangent=rail[i+1].clone().sub(rail[i]);
 const length=tangent.length();
 let speed=0;
 if(other){
  // Slip down the clothes under tension, with stops at the ankles.
  if(g.joint&&p.supported)speed=stress*(1.4+Math.min(g.load,2));
 }else{
  const pull=p.group.position.clone().sub(g.point).multiplyScalar(10);
  pull.add(V(r.ax,-5+r.ay*.3,r.az));
  speed=stress*clamp(pull.dot(tangent)/length*.21,-3,3);
 }
 g.t=clamp(g.t+speed/(length*HZ),0,rail.length-1);
 const j=Math.min(Math.floor(g.t),rail.length-2);
 g.local.copy(rail[j]).lerp(rail[j+1],g.t-j);
 if(g.joint&&speed)g.joint.setAnchor2(g.local);
 syncGrip(g);
}
function solveHands(r){
 const riders=[];
 for(const p of drivingSet){
  if(p.dropped)continue;
  riders.push(p);
  if(rideTick>=(p.retry||0))reach(p);
 }
 const fixed=resolveGrips(riders,r.sway,a=>{
  slips++;complain(a.owner,'slip');releaseHand(a);
 });
 peakLoad=Math.max(0,...fixed.values());
 swingChains(riders,r);
 for(const p of riders){
  const hands=p.arms.filter(a=>a.grip);
  for(const {grip:g} of hands){
   const other=g.other;
   peakLoad=Math.max(peakLoad,g.load);
   slideGrip(p,g,r);
   if(g.joint)continue;
   const velocity=V().copy(p.body.linvel());
   if(other)velocity.sub(other.body.linvel());
   // Compliant hold around the initial relative pose, with equal opposite
   // reaction on another rider. Unanchored groups have no external support.
   const force=g.point.clone().add(g.offset).sub(p.group.position)
    .multiplyScalar(340).addScaledVector(velocity,-24)
    .multiplyScalar(p.body.mass());
   p.body.addForce(force,true);
   if(other)other.body.addForce(force.negate(),true);
  }
 }
}
function brace(p,r,vertical){
 const v=p.body.linvel(),up=V(0,1,0).applyQuaternion(p.group.quaternion);
 const stress=Math.min(1,Math.abs(r.az)/24+Math.abs(vertical)/70+Math.abs(v.z)*.15+Math.max(0,1-up.y));
 p.effort=(p.effort||0)+(stress-(p.effort||0))*.13;
 // A standing rider can brace with their feet only while in contact.
 if(!p.swinging&&!p.seated&&up.y>.55&&Math.abs(v.y)<1.6){
  let contact=false;
  world.contactPairsWith(p.collider,c=>{if(busColliders.has(c.handle))contact=true});
  if(contact){
   const strength=(2+(p.id*13%9)*1.65)*up.y;
   const push=clamp(-r.az*.76-v.z*4,-strength,strength);
   p.body.addForce({x:0,y:0,z:p.body.mass()*push},true);
  }
 }
}
function poseGrip(p){
 if(p.dropped)return;
 const effort=p.effort||0;
 for(const a of p.arms){
  const g=a.grip;
  const {arm,hand,shoulder}=a;
  if(!g){
   const side=Math.sign(shoulder.z);
   const swing=Math.sin(rideTick*.19+p.id*2+side);
   const angle=effort*(1.55+.55*swing);
   const dir=V(.48*Math.sin(angle),-Math.cos(angle),side*.88*Math.sin(angle)).normalize();
   arm.quaternion.setFromUnitVectors(V(0,-1,0),dir);
   arm.position.copy(shoulder).addScaledVector(dir,.29);
   hand.position.copy(shoulder).addScaledVector(dir,.62);
   continue;
  }
  syncGrip(g);
  const dir=g.point.clone().sub(p.group.position).applyQuaternion(p.group.quaternion.clone().invert())
   .divideScalar(p.group.scale.x).sub(shoulder);
  const len=clamp(dir.length(),.12,.96);
  dir.normalize();
  arm.quaternion.setFromUnitVectors(V(0,-1,0),dir);
  arm.scale.y=len/.58;
  arm.position.copy(shoulder).addScaledVector(dir,len*.5);
  hand.position.copy(shoulder).addScaledVector(dir,len);
 }
}
function physicsStep(){
 if(held){let p=held.p,t=currentPos(p);let v=held.target.clone().sub(t).multiplyScalar(11).clampLength(0,8.8);
 p.body.setLinvel({x:v.x,y:v.y+.35,z:v.z},true);
 let q=p.body.rotation();let ang=p.body.angvel();let up=V(0,1,0).applyQuaternion(new THREE.Quaternion(q.x,q.y,q.z,q.w));let desired=held.tilt?V(1,0,0):V(0,1,0);let spin=up.cross(desired).multiplyScalar(9);p.body.setAngvel({x:ang.x*.38+spin.x,y:ang.y*.38+spin.y,z:ang.z*.38+spin.z},true);
 }
 // In the bus-local reference frame, acceleration and turns apply actual forces
 // to dynamic passengers. The floor, seats, roof and gates remain solid.
 if(phase==='drive'){
 rideTick=Math.min(rideTick+1,route.length-1);
 const {ax,ay,az,pitchForce}=route[rideTick];
 for(const p of drivingSet){
  if(p.dropped)continue;
  const mass=p.body.mass();
  const vertical=clamp(ay+pitchForce*p.body.translation().x,-30,27);
  p.body.resetForces(true);
  p.body.addForce({x:ax*mass,y:vertical*mass,z:az*mass},true);
  brace(p,route[rideTick],vertical);
 }
 solveHands(route[rideTick]);
 }
 world.step();
 for(let p of passengers){if(!p.active)continue;
 if(p.dropped){tumble(p);continue}
 let t=p.body.translation(),q=p.body.rotation();p.group.position.set(t.x,t.y,t.z);p.group.quaternion.set(q.x,q.y,q.z,q.w);
 if(p.grabbed||p.rest>0)checkPush(p);
 else if(!p.balance&&!p.dropped&&performance.now()>=nextTalk){
  const v=p.body.linvel();
  if(Math.hypot(v.x,v.z)>1.4)checkPush(p);
 }
 regainBalance(p);
 if(phase==='drive'&&drivingSet.has(p)&&!p.supported&&
    (((Math.abs(t.z)>HALF_Z+.75||Math.abs(t.x)>HALF_X+1)&&t.y<1.25)||t.y<.5)){
  leaveBus(p,t);continue;
 }
 if(p.balance&&!p.queue&&(phase==='drive'||Math.hypot(t.x-p.origin.x,t.z-p.origin.z)>.24)){p.balance=false;p.body.lockRotations(false,true)}

 if(phase==='load'&&!p.queue&&!p.initial&&!p.grabbed&&(Math.abs(t.x)>18||Math.abs(t.z)>14||t.y<-.5)){p.active=false;p.body.setEnabled(false);p.group.visible=false;}
 // Hide roof riders from selection and view in cabin mode ONLY, not physics.
 p.group.visible=p.active&&!(roofHidden&&onTop(t));
 }
 if(phase==='drive')for(const p of drivingSet)poseGrip(p);
 if(held){let t=currentPos(held.p);grabMarker.position.set(t.x,Math.max(.03,t.y-held.p.hh-held.p.r-.02),t.z);grabMarker.scale.setScalar(1.06+Math.sin(performance.now()*.009)*.08)}
}
function supportedPassengers(){
 // Contact graph rooted in fixed vehicle colliders, excluding ground.
 let supported=new Set(),neighbors=new Map();
 for(let p of passengers){if(!p.active||p.grabbed||p.dropped)continue;let t=p.body.translation();if(!inCabin(t)&&!onTop(t)&&!(Math.abs(t.x)<HALF_X+.3&&Math.abs(t.z)<HALF_Z+.3&&t.y>FLOOR+.35))continue;
 let n=[];let contact=false;world.contactPairsWith(p.collider,other=>{if(busColliders.has(other.handle)&&other.isEnabled())contact=true;let near=peopleByCollider.get(other.handle);if(near&&near.active&&!near.grabbed&&!near.dropped)n.push(near)});neighbors.set(p,n);if(contact)supported.add(p);
 }
 for(let i=0;i<10;i++){let change=false;for(let [p,ns] of neighbors){if(!supported.has(p)&&ns.some(n=>supported.has(n))){supported.add(p);change=true}}if(!change)break}
 let inside=0,roof=0,set=new Set();
 for(let p of neighbors.keys()){
 let t=p.body.translation(),v=p.body.linvel();let moving=Math.hypot(v.x,v.y,v.z);let groundContact=t.y-(p.r+p.hh)<.12&& !inCabin(t);
 let valid=supported.has(p)||inCabin(t)&&moving<1.2;
 if(!valid||groundContact)continue;
 if(inCabin(t)){inside++;set.add(p);p.wasBoarded=true}
 else if(onTop(t)&&supported.has(p)){roof++;set.add(p);p.wasBoarded=true}
 }
 return {inside,roof,total:inside+roof,set}
}
let lastHUD=0;
function updateHUD(){let counts=phase==='intro'?{inside:passengers.filter(p=>p.active&&p.initial).length,roof:0,total:passengers.filter(p=>p.active&&p.initial).length}:supportedPassengers();
 if(phase==='drive'||phase==='result'){counts.inside=0;counts.roof=0;counts.set=new Set([...drivingSet].filter(p=>!p.dropped&&(p.supported||inCabin(p.body.translation())||onTop(p.body.translation()))));for(let p of counts.set){if(inCabin(p.body.translation()))counts.inside++;else counts.roof++}counts.total=counts.inside+counts.roof}
 if(phase==='load')checkLesson(counts);
 UI.roofCount.previousElementSibling.textContent=(phase==='drive'||phase==='result')?'車頂及懸掛':'車頂上';
 lastCounts=counts;UI.count.textContent=counts.total;UI.inside.textContent=counts.inside;UI.roofCount.textContent=counts.roof;let pct=Math.round(counts.total/CAPACITY*100);UI.rate.textContent=pct+'%';UI.meter.style.width=Math.min(pct,100)+'%';UI.meter.style.background=pct>100?'#fbc951':'#42d9ba';
 UI.waiting.textContent=passengers.filter(p=>p.queue&&p.active).length;
 if(phase==='load'){UI.depart.disabled=counts.total===0;UI.runText.textContent='車門／車窗上車中';UI.departure.textContent=passengers.filter(p=>p.active).length>=LIMIT?'已達本次測試的實例保護上限。':'整理車廂，挑戰更高的到站人數。'}
}
function depart(){
 touchMenu(false);
 if(phase!=='load')return;if(held)release(null,false);let counts=supportedPassengers();if(!counts.total){toast('請至少讓一名乘客穩定上車');return}
 endLesson();
 departure=counts.total;drivingSet=counts.set;phase='drive';phaseTime=0;UI.stage.textContent='前往山林公園站';UI.depart.disabled=true;UI.depart.textContent='行駛中…';UI.runTitle.textContent='行駛中';UI.runText.textContent='出發 '+departure+' 人';UI.departure.textContent='山路挑戰 · 連續髮夾彎';UI.tip.innerHTML='<b>穩定性測試</b><p>前兩彎暖身，後續逐彎加強。乘客會伸手穩住身體，最後髮夾彎甩力達 100%。</p>';updateControls();
 // Remove waiting and other people who weren't counted at departure from the active vehicle simulation.
 for(let p of passengers){if(!drivingSet.has(p)){p.body.setEnabled(false);p.active=false;p.group.visible=false}}
 if(roofHidden)toggleRoof();setView('iso');startMountain();toast('🚍 發車！出發人數 '+departure);
}
// Sample the route at the physics rate. +X is forward, +Z is the door side.
const TRIP=19, HZ=60;
const bends=[
 [1.65,3.05,24,'暖身右彎'],
 [3.18,4.91,-46,'緩左彎'],
 [5.06,6.87,65,'上坡右彎'],
 [7.02,9.34,-102,'上坡左彎'],
 [9.51,11.8,121,'右急彎'],
 [11.93,13.69,-130,'下坡左彎'],
 [13.82,15.45,149,'下坡急右彎'],
 [15.58,17.12,-175,'最後髮夾彎']
];
const speeds=[
 [0,0],[1.9,10],[3.18,13],[5.06,15],[7.02,17],
 [9.51,19],[11.93,20],[13.82,21],[15.58,24],[16.45,26],[17.12,23],[TRIP,0]
];
let mountain,ride,rideTick=0;
// Each feature is centred on the distance reached at the indicated second.
const roughSpots=[
 [1.85,.45,10],[2.58,-.28,9],[3.35,.74,13],[4.63,.47,10],
 [5.21,-.32,9],[5.86,.61,12],[6.75,.86,14],[7.81,-.26,9],
 [8.66,.55,11],[9.46,.78,13],[10.48,-.31,10],[11.28,.54,11],
 [12.03,.83,14],[13.04,-.34,10],[13.76,.62,12],[14.61,.52,10],
 [15.47,.89,15],[16.49,-.3,10],[17.13,.6,12]
];
const axle=2.55;
function suspension(path){
 const features=roughSpots.map(([t,h,w])=>[path[Math.round(t*HZ)].dist,h*clamp((t-1)/13,.08,1),w]);
 function profile(distance){
  let y=0;
  for(const [center,h,width] of features){
   const u=(distance-center)/width;
   if(Math.abs(u)<.5)y+=h*(1+Math.cos(2*PI*u))*.5;
  }
  return y;
 }
 // Spring and damper at each axle, solved at the same 60 Hz as Rapier.
 let front=0,rear=0,vf=0,vr=0;
 for(const r of path){
  r.road=profile(r.dist);
  r.front=profile(r.dist+axle);
  r.rear=profile(r.dist-axle);
  vf+=(225*(r.front-front)-14*vf)/HZ;
  vr+=(225*(r.rear-rear)-14*vr)/HZ;
  front+=vf/HZ;rear+=vr/HZ;
  r.lift=(front+rear)/2;
  r.pitch=Math.atan2(front-rear,2*axle);
  r.pitchForce=0;
 }
 for(let i=1;i<path.length-1;i++){
  const a=path[i-1],b=path[i],c=path[i+1];
  b.ay=(2*(b.y+b.lift)-a.y-a.lift-c.y-c.lift)*HZ*HZ;
  b.pitchForce=(2*b.pitch-a.pitch-c.pitch)*HZ*HZ;
 }
}
function routeSamples(){
 const path=[];
 let x=0,y=0,z=0,heading=0,dist=0,speed=0;
 for(let i=0;i<=TRIP*HZ;i++){
  const t=i/HZ,k=speeds.findIndex(([end],j)=>j>0&&t<=end);
  const [a,v0]=speeds[k-1],[b,v1]=speeds[k];
  const v=1.25*(v0+(v1-v0)*(t-a)/(b-a));
  let yaw=0,label=t<1.65?'爬坡加速':t>=17.12?'進站急煞':'出彎加速';
  for(const [start,end,degrees,name] of bends){
   if(!yaw&&t>=start-.12&&t<start)label='接'+name;
   if(t<start||t>end)continue;
   const edge=.43;
   const u=Math.min(1,(t-start)/edge,(end-t)/edge);
   yaw=degrees*PI/180*(.5-.5*Math.cos(PI*u))/(end-start-edge);
   label=(bends.findIndex(b=>b[0]===start)+1)+'/8 '+name;
  }
  const grade=.135*Math.sin(2*PI*t/TRIP)+.035*Math.sin(6*PI*t/TRIP);
  const step=v/HZ;
  heading+=yaw/HZ;dist+=step;
  x+=Math.cos(heading)*step;z+=Math.sin(heading)*step;y+=step*grade;

  path.push({x,y,z,heading,dist,v,grade,label,turn:Math.abs(v*yaw),
   ax:-(v-speed)*HZ-9.81*grade,az:-v*yaw,ay:0});
  speed=v;
 }
 suspension(path);
 // Ease into each bend. Keep physical side force and grip load on the same scale.
 const peaks=[.12,.23,.35,.47,.59,.72,.86,1];
 for(const r of path){
  r.ax*=.32+.68*clamp(r.dist/220,0,1);
  r.sway=Math.min(.16,Math.hypot(r.ax,r.ay*.35)/100);
 }
 bends.forEach(([start,end],index)=>{
  const section=path.slice(Math.ceil(start*HZ),Math.floor(end*HZ)+1);
  const top=Math.max(...section.map(r=>r.turn));
  const demands=section.map(r=>Math.hypot(r.turn,r.ax*.4,r.ay*.26));
  const maxDemand=Math.max(...demands);
  section.forEach((r,i)=>{
   r.az=r.az/top*27*peaks[index];
   r.sway=Math.max(r.sway,peaks[index]*demands[i]/maxDemand);
  });
 });
 return path;
}
const route=routeSamples();
function buildMountain(){
 const root=new THREE.Group(),sections=[];
 const points=Array.from({length:19},(_,i)=>V(2*i-36,0,0));
 for(const r of route){
  const p=V(r.x,r.y+r.road,r.z);
  if(p.distanceTo(points.at(-1))>=2){
   p.rough=Math.abs(r.road)>.08;
   points.push(p);
  }
 }
 const end=route.at(-1);
 for(let d=2;d<=36;d+=2)points.push(V(end.x+d*Math.cos(end.heading),end.y,end.z+d*Math.sin(end.heading)));

 for(let i=1;i<points.length;i++){
  const p=points[i-1],q=points[i],delta=q.clone().sub(p),len=delta.length();
  const g=new THREE.Group();
  root.add(g);sections.push(g);
  g.position.copy(p).lerp(q,.5);
  g.rotation.order='YXZ';
  g.rotation.y=-Math.atan2(delta.z,delta.x);
  g.rotation.z=Math.asin(delta.y/len);
  const slab=(y,z,w,h,d,c)=>box(g,0,y,z,w,h,d,c,{},false);
  slab(-.32,0,len+.95,.6,8.8,p.rough?0x394856:0x495968);
  // Vertical rock faces extend to the valley floor, independent of road pitch.
  const cliff=new THREE.Group();
  g.add(cliff);cliff.rotation.z=-g.rotation.z;
  const depth=g.position.y+25;
  box(cliff,0,-.38-depth/2,0,len+1.55,depth,10,0x62786c,{},false);
  for(const side of [-1,1]){
   slab(.004,side*3.7,len+.79,.04,.12,0xf3eee0);
   slab(.6,side*4.12,len+.86,.21,.13,0xbacbcb);
   slab(.31,side*4.12,.13,.68,.14,0x53636a);
   slab(.77,side*4.12,.26,.18,.17,i%2===0?0xffba36:0xf3eee0);
  }
  if(i%2)slab(.008,0,1.48,.05,.14,0xffce54);
  if(i%3===0){
   const side=i%2?1:-1,h=1.65+(i%5)*.18;
   // The entire trunk base fits on the 0.6 m shoulder outside the asphalt.
   const treeZ=side*4.69;
   cyl(cliff,0,.17,treeZ,.105,.16,1.54,0x694f3d);
   cyl(cliff,0,h*.5+.26,treeZ,.06,.78,h,0x21594d,'y',7);
   cyl(cliff,0,h*.86+.26,treeZ,.04,.59,h*.76,0x398060,'y',7);
  }
 }
 // Keep distant ridges clear of the roadway, including the returning switchbacks.
 const bounds=new THREE.Box3().setFromPoints(points).expandByScalar(90);
 const {min,max}=bounds;
 for(let x=min.x;x<max.x;x+=15)for(let z=min.z;z<max.z;z+=15){
  const gap=Math.min(...points.map(p=>Math.hypot(x-p.x,z-p.z)));
  if(gap<12||gap>90)continue;
  const peak=Math.min(gap*.6,30)*(1+.32*Math.sin(x*11+z));
  const r=Math.min(gap*.86,24);
  cyl(root,x,(peak-26)/2,z,1,r,peak+26,gap<32?0x467e68:0x567f84,'y',7);
  if(peak>21)cyl(root,x,peak-(peak+26)*.1,z,1.05,r*.2+1,(peak+26)*.2,0xd5e8df,'y',7);
 }
 box(root,(min.x+max.x)/2,-25,(min.z+max.z)/2,max.x-min.x,1,max.z-min.z,0x739997,{},false);
 root.userData.sections=sections;
 return root;
}
function startMountain(){
 busAnchor=world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
 land.visible=false;
 mountain??=buildMountain();
 scene.add(mountain);
 ride=new THREE.Group();scene.add(ride);ride.add(bus);
 for(const p of drivingSet)ride.add(p.group);
 rideTick=0;peakLoad=0;slips=0;
 updateHUD();showMountain();
}
function showMountain(){
 const r=route[rideTick];
 camera.fov=42+5*(r.v/32.5)**2;
 camera.updateProjectionMatrix();
 mountain.rotation.y=r.heading;
 mountain.position.set(-r.x,-r.y,-r.z).applyQuaternion(mountain.quaternion);
 for(const g of mountain.userData.sections)g.visible=Math.hypot(g.position.x-r.x,g.position.z-r.z)<52;
 ride.position.y=r.lift;
 ride.rotation.z=Math.atan(r.grade)-r.ax*.004+r.pitch;
 ride.rotation.x=r.az*.007;
 for(const wheel of wheels){
  const x=wheel.position.x;
  const road=x>0?r.front:r.rear;
  wheel.position.y=.62+clamp(road-r.lift-x*Math.sin(r.pitch),-.25,.21);
  wheel.rotation.z=-r.dist/.63;
 }
 UI.stage.textContent=r.label+' · '+Math.round(r.v*3.6)+' km/h';
 UI.progress.style.width=100*rideTick/(TRIP*HZ)+'%';
 UI.runText.textContent='出發 '+departure+' 人 · 剩餘 '+lastCounts.total+' 人';
 const sway=Math.round(r.sway*100)+'%';
 UI.departure.textContent='甩力 '+sway+'　最大負荷 '+peakLoad.toFixed(2)+' / '+LIMIT_PER_GRIP+'　鬆手 '+slips+' 次';
 if(mobile.matches)UI.stage.textContent+=' · 甩力 '+sway;

}

function finish(){phase='result';phaseTime=0;updateHUD();arrived=lastCounts.total;UI.departure.textContent='山路挑戰完成';UI.stage.textContent='山林公園站 · 抵達';UI.runTitle.textContent='山林公園站';UI.runText.textContent='成功抵達 '+arrived+' 人';UI.depart.textContent='已抵達';UI.departure.textContent='本次挑戰完成！';UI.progress.style.width='100%';showResult()}
function showModal(html){touchMenu(false);if(held)release(null,false);UI.content.innerHTML=html;UI.modal.hidden=false}
function showResult(){showModal('<h2>成功抵達下一站！</h2><p>山林公園站 · 本次載客挑戰結算</p><div class="result-counts"><div><span>出發站人數</span><b>'+departure+'</b></div><div class="green"><span>到站人數</span><b>'+arrived+'</b></div></div><div class="result-detail"><span>掉落 '+(departure-arrived)+' 人</span><span>抵達率 '+Math.round(arrived/departure*100)+'%</span></div><button class="primary" id="playAgain">再玩一次</button>');$('#playAgain').onclick=setup}
let liftTimer,liftId;
function stopLift(e){
 if(e&&e.pointerId!==liftId)return;
 clearInterval(liftTimer);liftId=null;
}
function tiltHeld(){
 if(!held)return;
 held.tilt=!held.tilt;
 $('#touchTilt').textContent=held.tilt?'轉直立':'轉橫向';
 toast(held.tilt?'已切換橫向姿勢':'已切換直立姿勢');
}
function bindTouch(canvas){
 $('#touchMenu').onclick=()=>touchMenu(!$('#game').classList.contains('menu-open'));
 $('#touchRoof').onclick=()=>{touchMenu(false);toggleRoof()};
 $('#touchTilt').onpointerdown=e=>{e.preventDefault();tiltHeld()};
 for(const btn of document.querySelectorAll('[data-lift]')){
  btn.onpointerdown=e=>{
   if(!held)return;
   e.preventDefault();stopLift();liftId=e.pointerId;
   btn.setPointerCapture(liftId);
   const step=()=>heightChange(held.height+Number(btn.dataset.lift)*.25);
   step();liftTimer=setInterval(step,85);
  };
  btn.onlostpointercapture=btn.onpointercancel=btn.onpointerup=stopLift;
 }
 canvas.addEventListener('pointerdown',e=>{
  touchMenu(false);pointerDown(e);
 },true);
 canvas.addEventListener('lostpointercapture',e=>release(e,false));
 window.addEventListener('blur',()=>{press=null;release(null,false)});
}
const lesson=$('#lesson'),ring=$('#lessonRing');
let stage=-1,trainee=null,practicePending=false;
function endLesson(){
 stage=-1;trainee=null;lesson.hidden=ring.hidden=true;
 $('#game').removeAttribute('data-lesson');
}
function showLesson(n){
 stage=n;
 const touch=mobile.matches;
 const steps=[
  ['抓住候車乘客',touch?'用一根手指按住黃圈裡的人，先別放開。':'用滑鼠左鍵按住黃圈裡的人，先別放開。'],
  ['從車門拖進去','拖到黃圈，等乘客進到車內再放手。前後門都能進。'],
  ['看看車廂裡面',touch?'上車成功！點下方「透視」，看看走道還有多少空間。':'上車成功！按 R 或點「車廂透視」，看看走道還有多少空間。'],
  ['準備發車','透視只隱藏頂棚。可以繼續塞人，或按「發車」挑戰到站人數。']
 ];
 lesson.hidden=false;
 $('#game').dataset.lesson=n;
 $('#lessonStep').textContent='操作教學　'+n+' / 4';
 $('#lessonTitle').textContent=steps[n-1][0];
 $('#lessonText').textContent=steps[n-1][1];
 $('#skipLesson').textContent=n===4?'結束':'跳過';
 ring.hidden=true;
}
function beginLesson(){
 UI.modal.hidden=true;
 if(phase!=='load')return;
 if(roofHidden)toggleRoof();
 setView('top');trainee=null;showLesson(1);
}
$('#skipLesson').onclick=()=>endLesson();
function checkLesson(counts){
 if(stage!==2||held||!trainee)return;
 if(counts.set.has(trainee)&&inCabin(trainee.body.translation())){
  showLesson(roofHidden?4:3);
 }else if(!trainee.active||performance.now()-trainee.releasedAt>1200){
  showLesson(1);
  $('#lessonText').textContent='再試一次。拖到車門內側，停一下再放手。';
 }
}
function drawLesson(){
 if(stage!==1&&stage!==2)return;
 let point;
 if(stage===1){
  const p=passengers.find(p=>p.active&&p.queue&&p.origin.x>3&&p.origin.z<5.5)
   ||passengers.find(p=>p.active&&p.queue);
  if(p)point=currentPos(p);
 }else if(held){
  // Show the pointer position that moves the grabbed body inside the nearest door.
  point=V(trainee.origin.x<0?-2.95:2.95,held.height,.52);
  point.x-=held.offset.x;point.z-=held.offset.z;
 }
 if(!point){ring.hidden=true;return}
 point.project(camera);
 ring.hidden=Math.abs(point.z)>1||Math.abs(point.x)>1||Math.abs(point.y)>1;
 ring.style.left=(1+point.x)*innerWidth/2+'px';
 ring.style.top=(1-point.y)*innerHeight/2+'px';
}
function help(){
 const touch=mobile.matches;
 const rows=touch?[
 ['抓取與投擲','單指按住乘客拖動。放手就會鬆開，快速滑動再放手可以投擲。'],
 ['升降與翻轉','持續按住乘客，用另一指長按升高或降低，點「轉橫向」穿過車窗。'],
 ['調整視角','從空白處滑動旋轉，雙指捏合縮放、同向滑動平移。「視角・車窗」可切到俯視。']
 ]:[
 ['抓取與投擲','按住左鍵拖動乘客。鬆開放下，快速拖動再鬆開可以投擲。'],
 ['升降與翻轉','抓住時用滾輪或 W / S 升降，按 Q 切換橫向或直立。'],
 ['調整視角','右鍵拖曳旋轉，中鍵拖曳平移，滾輪縮放，按 C 重置。']
 ];
 rows.push(['門窗與走道','前後門常開。打開車窗後可橫放乘客送入。'+(touch?'點「透視」':'按 R')+'可整理走道，頂棚仍會擋人。'],
 ['單手抓握','車內只能抓黃色門框握把和椅背，車頂只能抓冷氣機和管道。每次只能用一隻手抓一處，承受全部負荷。每人同時只能被一人抓住，拉力會沿人鏈傳遞。每張椅背限 1 人直接抓握。每扇門框、每台冷氣和每條管道各限 '+MAX_HOLDERS+' 人直接抓握。同一物件合計最多承受 '+LIMIT_PER_GRIP+' 人份的最大甩力。'],['車頂與山路','先從車外把人升到 5 公尺以上，再移到車頂，放在冷氣機之間。抓力不足會被甩向彎道外側，到站人數越多越好。']);
 
 showModal('<h2>操作教學</h2><p>開局 60 人（300%），每多載一人增加 5 個百分點。</p>'+
  '<button class="primary" id="practice">跟著練習上車</button>'+
  '<div class="manual">'+rows.map(([title,body])=>'<h3>'+title+'</h3><p>'+body+'</p>').join('')+'</div><button class="secondary" id="gotIt">返回首頁</button>');
 $('#practice').onclick=()=>startGame(true);
 $('#gotIt').onclick=()=>UI.modal.hidden=true;
}

// CPU painter fallback: same Three.js scene, camera, picking and Rapier physics.
// Only the mesh rasterization differs, so the game remains playable without GPU WebGL.
class CanvasProjectionRenderer{
 constructor(){this.domElement=document.createElement('canvas');this.ctx=this.domElement.getContext('2d');this.shadowMap={};this.isFallback=true}
 setSize(w,h){this.w=w;this.h=h;this.domElement.width=w;this.domElement.height=h}
 setPixelRatio(){}
 render(scene,camera){
 let ctx=this.ctx,w=this.w,h=this.h;scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);
 ctx.globalAlpha=1;ctx.fillStyle='#a9c9c0';ctx.fillRect(0,0,w,h);
 const vp=new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),draw=[];
 const scratch=new THREE.Vector3(),a=new THREE.Vector4(),matrix=new THREE.Matrix4();let layer=0;
 function project(x,y,z){a.set(x,y,z,1).applyMatrix4(matrix);if(a.w<=.08)return null;return {x:(a.x/a.w*.5+.5)*w,y:(.5-a.y/a.w*.5)*h,z:a.z/a.w}}
 function visible(points){return points.every(Boolean)&&!(points.every(p=>p.x<-20)||points.every(p=>p.x>w+20)||points.every(p=>p.y<-20)||points.every(p=>p.y>h+20))}
 function face(points,color,alpha,tex=null){if(!visible(points))return;draw.push({points,z:points.reduce((a,p)=>a+p.z,0)/points.length,color,alpha,tex,layer})}
 function color(m,k){let hex=m.color?.getHex(THREE.SRGBColorSpace)??0x779999;const r=clamp(((hex>>16)&255)*k,0,255)|0,g=clamp(((hex>>8)&255)*k,0,255)|0,b=clamp((hex&255)*k,0,255)|0;return 'rgb('+r+','+g+','+b+')'}
 function cuboid(cx,cy,cz,a,b,c,m,alpha){const v=[[-a,-b,-c],[a,-b,-c],[a,b,-c],[-a,b,-c],[-a,-b,c],[a,-b,c],[a,b,c],[-a,b,c]].map(p=>project(p[0]+cx,p[1]+cy,p[2]+cz));const fs=[[0,1,2,3,.84],[4,7,6,5,.98],[0,4,5,1,.69],[3,2,6,7,1.12],[0,3,7,4,.83],[1,5,6,2,.92]];for(let f of fs)face(f.slice(0,4).map(i=>v[i]),color(m,f[4]),alpha)}
 scene.traverseVisible(o=>{
 if(!o.isMesh)return;if(o.parent!==land&&o.parent?.parent===land&&Math.abs(o.parent.position.x-camera.position.x)>44)return;let g=o.geometry,m=o.material;if(!g||!m)return;let p=g.parameters??{},alpha=m.transparent?m.opacity:1;matrix.multiplyMatrices(vp,o.matrixWorld);
 const center=project(0,0,0);layer=0;if(g.type==='BoxGeometry'&&o.parent===land&&o.position.y<.25){layer=p.width>40?(o.position.y<-.1?-4:-3):-2;}
 if(g.type==='BoxGeometry'){let len=p.width;if(len>4){let step=len>40?7:2.3;for(let x=-len/2;x<len/2;x+=step){let d=Math.min(step,len/2-x);cuboid(x+d/2,0,0,d/2,p.height/2,p.depth/2,m,alpha)}}else cuboid(0,0,0,p.width/2,p.height/2,p.depth/2,m,alpha);}
 else if(g.type==='SphereGeometry'&&center){
 let r=p.radius,pts=[project(r,0,0),project(-r,0,0),project(0,r,0),project(0,-r,0),project(0,0,r),project(0,0,-r)].filter(Boolean);if(pts.length<6)return;
 let rx=Math.sqrt(pts.filter((_,i)=>i%2===0).reduce((v,p)=>v+(p.x-center.x)**2,0)),ry=Math.sqrt(pts.filter((_,i)=>i%2===0).reduce((v,p)=>v+(p.y-center.y)**2,0));if(center.x+rx<0||center.x-rx>w||center.y+ry<0||center.y-ry>h)return;draw.push({center,rx,ry,z:center.z,color:color(m,1.05),alpha,layer});
 }else if(g.type==='CylinderGeometry'){let n=8,top=[],bot=[];for(let i=0;i<n;i++){let t=i/n*PI*2;top.push(project(Math.cos(t)*p.radiusTop,p.height/2,Math.sin(t)*p.radiusTop));bot.push(project(Math.cos(t)*p.radiusBottom,-p.height/2,Math.sin(t)*p.radiusBottom))}face(top,color(m,1.09),alpha);face(bot,color(m,.73),alpha);for(let i=0;i<n;i++)face([top[i],top[(i+1)%n],bot[(i+1)%n],bot[i]],color(m,.87+.19*Math.sin(i/n*PI*2)),alpha)
 }else if(g.type==='PlaneGeometry'){let points=[project(-p.width/2,p.height/2,0),project(p.width/2,p.height/2,0),project(p.width/2,-p.height/2,0),project(-p.width/2,-p.height/2,0)];face(points,color(m,1),alpha,m.map?.image)}
 else if(g.type==='RingGeometry'&&center){let pts=[];for(let i=0;i<20;i++){let t=i/20*PI*2;pts.push(project(Math.cos(t)*p.outerRadius,Math.sin(t)*p.outerRadius,0))}face(pts,'#72eec5',.63)}
 });
 draw.sort((a,b)=>a.layer-b.layer||b.z-a.z);
 for(let d of draw){ctx.globalAlpha=d.alpha;if(d.center){ctx.beginPath();ctx.ellipse(d.center.x,d.center.y,Math.max(.2,d.rx),Math.max(.2,d.ry),0,0,PI*2);ctx.fillStyle=d.color;ctx.fill();continue}
 let ps=d.points;ctx.beginPath();ctx.moveTo(ps[0].x,ps[0].y);for(let i=1;i<ps.length;i++)ctx.lineTo(ps[i].x,ps[i].y);ctx.closePath();ctx.fillStyle=d.color;ctx.fill();
 if(d.tex){ctx.save();ctx.clip();let [a,b,,c]=ps;ctx.transform((b.x-a.x)/d.tex.width,(b.y-a.y)/d.tex.width,(c.x-a.x)/d.tex.height,(c.y-a.y)/d.tex.height,a.x,a.y);ctx.drawImage(d.tex,0,0);ctx.restore()}
 }
 ctx.globalAlpha=1;
 }
}
function drawCover(){
 const portrait=innerWidth<=innerHeight;
 const distance=portrait?Math.max(14,11/camera.aspect):Math.max(11.8,19/camera.aspect);
 camera.position.copy(V(.75,.36,1).setLength(distance)).add(V(0,2.75,0));
 camera.lookAt(0,2.75,0);
 camera.setViewOffset(innerWidth,innerHeight,portrait?0:-innerWidth*.195,portrait?-innerHeight*.067:0,innerWidth,innerHeight);
 renderer.render(scene,camera);
}
function showCover(){
 setup();
 phase='home';controls.enabled=false;bus.position.x=0;
 for(const p of passengers){
  p.group.visible=p.initial;
  if(p.initial){p.group.position.copy(p.origin);drivingSet.add(p)}
 }
 for(const [x,z,base] of [[-2.9,.7,0],[-2.9,-.45,0],[-1.6,.5,.68],[0,0,0],[.7,.05,0],[1.55,.48,.68],[2.9,.72,0]]){
  const p=createPerson(x,ROOF+.24+base,z);
  p.group.position.copy(p.origin);p.group.rotation.z=x*.08;
  p.effort=1;poseGrip(p);drivingSet.add(p);
 }
 startMountain();rideTick=495;showMountain();drawCover();
 $('#startGame').textContent='開始遊戲';
 $('#startGame').disabled=$('#help').disabled=false;
 $('#startGame').onclick=()=>startGame(false);
}
function startGame(practice){
 if(phase!=='home')return;

 $('#game').classList.remove('home');
 camera.clearViewOffset();controls.enabled=true;
 setup();practicePending=practice;last=performance.now();requestAnimationFrame(frame);
}
async function init(){
 await RAPIER.init();
 scene=new THREE.Scene();scene.background=new THREE.Color(0xb6d9db);scene.fog=new THREE.Fog(0xb6d9db,47,115);
 camera=new THREE.PerspectiveCamera(42,innerWidth/innerHeight,.1,180);
 try{renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});}catch{renderer=new CanvasProjectionRenderer();}renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.22;UI.scene.append(renderer.domElement);
 scene.add(new THREE.HemisphereLight(0xf5ffff,0x738c75,2.3));
 const sun=new THREE.DirectionalLight(0xfff3d8,2.5);sun.position.set(-13,22,14);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-18,right:18,top:17,bottom:-17,near:.1,far:65});sun.shadow.normalBias=.035;sun.shadow.bias=-.0001;scene.add(sun);scene.add(sun.target);
 controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.15;controls.minDistance=6;controls.maxDistance=54;controls.maxPolarAngle=PI/2-.035;controls.minPolarAngle=.02;controls.mouseButtons={LEFT:null,MIDDLE:THREE.MOUSE.PAN,RIGHT:THREE.MOUSE.ROTATE};controls.touches={ONE:THREE.TOUCH.ROTATE,TWO:THREE.TOUCH.DOLLY_PAN};controls.zoomSpeed=.8;
 grabMarker=new THREE.Mesh(new THREE.RingGeometry(.31,.4,24),new THREE.MeshBasicMaterial({color:0x52ffbc,side:THREE.DoubleSide,depthTest:false,transparent:true,opacity:.85}));grabMarker.rotation.x=-PI/2;grabMarker.renderOrder=999;grabMarker.visible=false;scene.add(grabMarker);
 const canvas=renderer.domElement;canvas.style.cursor='grab';canvas.addEventListener('contextmenu',e=>e.preventDefault());bindTouch(canvas);canvas.addEventListener('pointermove',moveHeld);canvas.addEventListener('pointerup',pointerUp);canvas.addEventListener('pointercancel',e=>{press=null;release(e,false)});canvas.addEventListener('wheel',e=>{if(held){e.preventDefault();e.stopImmediatePropagation();heightChange(held.height-e.deltaY*.004)}},{passive:false,capture:true});
 UI.height.addEventListener('input',e=>heightChange(Number(e.target.value)));UI.roof.onclick=toggleRoof;for(let i=0;i<2;i++){$('#windows'+i).onclick=()=>toggleWindows(i)}document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));UI.depart.onclick=depart;$('#restart').onclick=setup;$('#help').onclick=help;
 $('#homeButton').onclick=()=>{
  showModal('<h2>返回首頁？</h2><p>這一局的進度會清除。</p><button class="primary" id="confirmHome">返回首頁</button><button class="secondary" id="resume">繼續遊戲</button>');
  $('#confirmHome').onclick=()=>location.reload();
  $('#resume').onclick=()=>UI.modal.hidden=true;
 };$('#closeModal').onclick=()=>UI.modal.hidden=true;UI.modal.addEventListener('click',e=>{if(e.target===UI.modal)UI.modal.hidden=true});
 window.addEventListener('keydown',e=>{if(phase==='home'||!UI.modal.hidden||e.target.matches('input,select'))return;if(held&&e.key.toLowerCase()==='q')tiltHeld();if(held&&e.key.toLowerCase()==='w')heightChange(held.height+.25);if(held&&e.key.toLowerCase()==='s')heightChange(held.height-.25);if(e.key.toLowerCase()==='r')toggleRoof();if(e.key.toLowerCase()==='c')setView('iso');if(e.key==='Escape')release(null,false)});
 let wasMobile=mobile.matches,portrait=innerWidth<innerHeight;
 window.addEventListener('resize',()=>{
 const rotated=portrait!==(innerWidth<innerHeight);
 portrait=innerWidth<innerHeight;
 if(phase==='home'){
  camera.aspect=innerWidth/innerHeight;renderer.setSize(innerWidth,innerHeight);drawCover();return;
 }
 if(wasMobile!==mobile.matches||rotated&&mobile.matches){
  release(null,false);setView(selectedView);if(stage>=0)showLesson(stage);wasMobile=mobile.matches;
 }
 camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
 showCover()
}
let refillClock=0;
function frame(now){
 let dt=Math.min(phase==='drive'?.25:.10,(now-last)/1000);last=now;let paused=!UI.modal.hidden&&phase!=='result';
 if(!paused){phaseTime+=dt;accumulator+=dt;
 if(phase==='intro'){
 let t=clamp(phaseTime/1.55,0,1);bus.position.x=-21*(1-t)**2;
 if(phaseTime<1.55)for(let wheel of wheels)wheel.rotation.z-=dt*6;
 else {UI.stage.textContent='乘客自動上車';UI.msg.innerHTML='乘客上車中<small>初始載客量 300%</small>';let n=Math.floor((phaseTime-1.55)*50);let inits=passengers.filter(p=>p.initial);for(let i=0;i<Math.min(n,inits.length);i++){if(!inits[i].active)activatePerson(inits[i])}if(phaseTime>2.95){phase='load';phaseTime=0;UI.stage.textContent='自由塞人階段';UI.msg.hidden=true;UI.depart.disabled=false;updateControls();if(practicePending){practicePending=false;beginLesson()}else toast(mobile.matches?'單指拖人 · 滑空白處旋轉 · 雙指縮放':'開始！從開啟的車門拖入乘客');}}
 }
 while(accumulator>=1/60){if(phase!=='result')physicsStep();accumulator-=1/60}
 if(phase==='load'){refillClock+=dt;if(refillClock>.25){refillClock=0;refill()}}
 if(now-lastHUD>220){lastHUD=now;updateHUD()}
 if(phase==='drive'){
  showMountain();
  if(rideTick===route.length-1)finish();
 }
 }
 controls.update();renderer.render(scene,camera);drawSpeech(now);drawLesson();requestAnimationFrame(frame)
}
init().catch(e=>{console.error(e);$('#game').classList.remove('home');UI.msg.hidden=false;UI.msg.innerHTML='無法啟動 3D 遊戲<small>請使用支援 WebGL 的瀏覽器重新整理</small>'});
