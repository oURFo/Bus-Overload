// Loads are measured in passengers at maximum sway, independent of body size.
export const LIMIT_PER_GRIP=5;
export const MAX_HOLDERS=3;

// All reachable points on a physical object share its slots and load.
export class GripSite {
 constructor(kind,rails,roof=false){
  this.kind=kind;
  this.rails=rails;
  this.roof=roof;
  this.holders=new Set();
 }
 get full(){return this.holders.size>=(this.kind==='seat' ? 1 : MAX_HOLDERS)}
 reserve(rider){
  if(this.full)return false;
  this.holders.add(rider);
  return true;
 }
 release(rider){this.holders.delete(rider)}
}

export function dependsOn(person,target,seen=new Set()){
 if(person===target)return true;
 if(seen.has(person))return false;
 seen.add(person);
 return person.arms.some(a=>a.grip?.other&&dependsOn(a.grip.other,target,seen));
}

// Links are acyclic. Accumulate from the outermost riders towards the bus.
// Recompute after every failure so the remaining links carry the updated load.
export function resolveGrips(riders,sway,release){
 const unit=Math.max(0,Math.min(1,sway));
 for(;;){
  const queue=[],fixed=new Map();
  for(const p of riders){p.incoming=0;p.load=unit;p.supported=false}
  for(const p of riders)for(const a of p.arms)if(a.grip?.other){
   if(++a.grip.other.incoming>1)throw new Error('Only one rider may hold a passenger');
  }
  for(const p of riders)if(!p.incoming)queue.push(p);
  let failed=null;
  for(const p of queue){
   const hands=p.arms.filter(a=>a.grip);
   if(hands.length>1)throw new Error('Only one hand may grip');
   for(const a of hands){
    const g=a.grip;
    g.load=p.load;
    if(g.load>LIMIT_PER_GRIP+1e-9){failed=a;break}
    if(g.other){
     g.other.load+=g.load;
     if(!--g.other.incoming)queue.push(g.other);
    }else{
     const sum=(fixed.get(g.handle)||0)+g.load;
     fixed.set(g.handle,sum);
     if(sum>LIMIT_PER_GRIP+1e-9){failed=a;break}
    }
   }
   if(failed)break;
  }
  if(failed){release(failed);continue}
  if(queue.length!==riders.length)throw new Error('Cyclic grip chain');
  for(let i=queue.length-1;i>=0;i--){
   const p=queue[i];
   p.supported=p.arms.some(a=>a.grip&&(!a.grip.other||a.grip.other.supported));
  }
  return fixed;
 }
}
