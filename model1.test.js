const assert=require('node:assert/strict')
const vm=require('node:vm'),fs=require('node:fs')
const {EmergentGarden,size}=vm.runInNewContext(['garden.js','model3.js','model1.js']
  .map(f=>fs.readFileSync(__dirname+'/'+f,'utf8')).join('\n')+
  ';densityTarget=()=>{throw Error("unexpected target")};({EmergentGarden,size})')
const habitat={land:new Uint8Array(size).fill(1)}
habitat.land.set([0,1,2,3])
const g=new EmergentGarden([],habitat)
const rules={biomassTarget:1,radius:1,lifetime:2,spread:0,biomassGrowth:0,spawn0:0,spawn1:0,spawn2:100,spawn3:0,expiredDecay:100}
g.step(rules)
assert.equal(g.count,1)
assert.equal(g.cells[2],1)
rules.spawn2=0
g.step({...rules,spread:100})
assert.equal(g.count,2)
g.step({...rules,spread:100})
assert.equal(g.count,4)
assert.equal(Math.max(...g.cells),1)
g.step({...rules,expiredDecay:0})
assert.equal(g.count,4)
g.step(rules)
assert.equal(g.count,0)
g.step({...rules,spawn0:100,spawn3:100})
assert.equal(g.cells[0],0)
assert.equal(g.cells[3],1)
assert.equal(g.plant(1,rules),true)
const growth=new EmergentGarden([],habitat)
const growOnly={...rules,biomassGrowth:100,lifetime:8}
growth.plant(100,growOnly)
for(let turn=1;turn<=8;turn++){
  growth.step(growOnly)
  assert.equal(growth.count,1)
  assert.equal(growth.cells[100],Math.min(7,1+turn))
}
growth.step(growOnly)
assert.equal(growth.cells[100],6)
const both=new EmergentGarden([],habitat)
both.plant(100,growOnly)
both.step({...growOnly,spread:100})
assert.equal(both.cells[100],2)
assert.equal(both.count,2)
assert.equal(both.cells.reduce((a,b)=>a+b),3)
console.log('Model I terrain seeding, lifetime, spreading, decay and density feedback passed')

const fixedRules={...rules,lifetime:1,reductions:0,expiredDecay:0}
const fixed=new EmergentGarden([100],habitat)
for(let t=1;t<=9;t++){
  fixed.step(fixedRules)
  assert.equal(fixed.cells[100],Math.min(7,t))
  assert.equal(fixed.cells.filter(Boolean).length,1)
}
const patch=new EmergentGarden([100],habitat)
const active={...fixedRules,spread:100,biomassGrowth:100}
patch.step(active)
assert.equal(patch.cells[100],1)
assert.equal(patch.cells.filter(Boolean).length,2)
patch.step(active)
assert.equal(patch.cells[100],3)
assert.equal(patch.cells.filter(Boolean).length,4)
assert.equal(patch.parents.filter(p=>p===patch.parents[100]).length,4)
patch.toggleSource(100)
assert.equal(patch.active.size,0)
for(let i=0;i<3;i++)patch.step({...active,expiredDecay:100})
assert.equal(patch.cells.filter(Boolean).length,0)
const replenished=new EmergentGarden([100],habitat)
for(let i=0;i<3;i++){
  replenished.step({...fixedRules,includeProtected:true,reductions:1})
  assert.equal(replenished.reduced,1)
  assert.equal(replenished.cells[100],0)
}
replenished.step(fixedRules)
assert.equal(replenished.cells[100],1)
console.log('Fixed seed deposits, natural spread, removal and replenishment passed')
const immediate=new EmergentGarden([100],habitat)
immediate.plant(103,{lifetime:10})
const denseRules={...active,radius:5,expiredDecay:100,spread:0,biomassGrowth:0}
immediate.step(denseRules)
assert.equal(immediate.cells[100],0)
assert.equal(immediate.active.size,2)
immediate.step({...fixedRules,spread:100})
assert.equal(immediate.cells.filter(Boolean).length,4)
immediate.step(denseRules)
assert.equal(immediate.cells[100],1)
assert.equal(immediate.cells.filter(Boolean).length,3)
console.log('Immediate permanent patch decay and seed persistence passed')
const falloff=new EmergentGarden([0])
const origin=falloff.active.get(0)
for(const [site,d] of [[1,1],[2,2],[3,3],[149,1],[148,2]]){
  assert.equal(falloff.spreadMultiplier(origin,site,{distanceFactor:50}),.5**d)
}
falloff.step({...active,distanceFactor:0})
assert.equal(falloff.cells.filter(Boolean).length,1)
falloff.plant(100,active)
falloff.step({...active,distanceFactor:0})
assert.equal(falloff.cells.filter(Boolean).length,2)
assert.equal(falloff.cells[0],3)
const temporary=new EmergentGarden([],habitat)
temporary.plant(100,{lifetime:5})
temporary.step({...active,distanceFactor:100})
const child=temporary.cells.findIndex((value,i)=>value && i!==100)
assert.equal(temporary.parents[child],temporary.active.get(100))
assert.equal(temporary.spreadMultiplier(temporary.parents[child],103,{distanceFactor:50}),.125)
console.log('Distance scaling for permanent spawners and temporary seed descendants passed')
const ring=new EmergentGarden([1],habitat)
const deposits={...fixedRules,depositRing:true,expiredDecay:100}
ring.step(deposits)
assert.equal(ring.cells.filter(Boolean).length,6)
assert.equal(ring.cells[0],0)
assert.equal(ring.count,0)
assert.equal(ring.parents.filter(p=>p===ring.active.get(1)).length,6)
ring.step(deposits)
assert.equal(ring.cells.reduce((a,b)=>a+b),12) // exempt core contributes no density
for(let t=0;t<10;t++)ring.step({...deposits,expiredDecay:0})
assert.equal(ring.cells.reduce((a,b)=>a+b),42)
ring.step({...deposits,includeProtected:true,reductions:7,harvestRadius:1})
assert.equal(ring.reduced,6) // one neighbour is water
console.log('Guaranteed deposits skip water, decay order and capacity passed')

// One radius-1 neighbourhood has seven hexes. At 2500 units per
// 2500 hexes its local target is exactly seven biomass units.
const density=new EmergentGarden([],{land:new Uint8Array(size).fill(1)})
const feedback={...rules,biomassTarget:2500,radius:1,spawn1:0,expiredDecay:10}
density.step(feedback)
const base={...feedback,spawn1:20}
for(const [mass,seed,decay] of [[0,.2,0],[3,.2*4/7,0],[7,0,0],[14,0,.1],[21,0,.2]]){
  density.cells[149]=Math.min(7,mass)
  density.cells[0]=Math.min(7,Math.max(0,mass-7))
  density.cells[1]=Math.max(0,mass-14)
  density.cachedRadius=0
  assert.equal(density.measure(1)[0],mass)
  assert.ok(Math.abs(density.seedChance(0,base)-seed)<1e-10)
  assert.ok(Math.abs(density.decayChance(0,base)-decay)<1e-10)
}
assert.equal(density.decayChance(0,{expiredDecay:80}),1)
console.log('Wrapped biomass totals, seed suppression and excess decay passed')
const coast=new EmergentGarden([0],habitat)
assert.equal(coast.sources.size,0)
assert.equal(coast.plant(0),false)
coast.plant(1)
coast.cells[1]=3
coast.step({...feedback,expiredDecay:0})
assert.equal(coast.localLand[1],6)
assert.equal(coast.densityRatio(1),.5)
assert.equal(coast.per2500(3),7500/(size-1))
assert.equal(coast.seedChance(1,base),.1)
console.log('Land-only local and global density passed')
