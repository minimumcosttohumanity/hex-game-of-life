const assert=require('node:assert/strict')
const vm=require('node:vm'),fs=require('node:fs')
const {Garden,SeedGarden,EmergentGarden,size,hexDistance}=vm.runInNewContext(
  ['garden.js','model3.js','model1.js'].map(f=>fs.readFileSync(__dirname+'/'+f,'utf8')).join('\n')+
  ';({Garden,SeedGarden,EmergentGarden,size,hexDistance})')
function lane(Model=Garden,cost=1){
  const land=new Uint8Array(size)
  land.fill(cost,0,41)
  const g=new Model([0],{land,birth:[0,1,1,1],decay:[0,0,0,0],foothill:new Uint8Array(size),preference:0})
  for(let i=28;i<=32;i++)g.plant(i)
  return g
}
const rules={migration:true,reductions:4,hallSpeed:10,breederSpeed:2,harvestRadius:4,
  seeds:0,spread:0,spawn1:0,spawn2:0,spawn3:0,biomassGrowth:0,expiredDecay:0}
for(const Model of [Garden,SeedGarden,EmergentGarden]){
  for(const cost of [1,2,3]){
    const g=lane(Model,cost),team=g.teams.get(0)
    g.step(rules)
    const destination=Math.floor(10/cost)
    assert.equal(g.teams.get(destination),team)
    assert.equal(team.moved,true)
    assert.equal(team.ratio,0)
    assert.equal(team.history.length,1)
    assert.ok(team.workers.every(i=>i<=Math.floor(2/cost)))
    assert.ok(g.exempt.has(destination)&&!g.exempt.has(0))
    if(Model===EmergentGarden){
      assert.equal(g.active.has(0),false)
      assert.equal(g.active.get(destination).expires,Infinity)
    }
  }
}
const threshold=lane()
const team=threshold.teams.get(0)
team.collected=3
threshold.migrateHalls(rules)
assert.equal(team.ratio,.75)
assert.equal(team.moved,false)
team.collected=2
threshold.migrateHalls({...rules,migration:false})
assert.equal(team.moved,false)
threshold.migrateHalls({...rules,reductions:0})
assert.equal(team.moved,false)
threshold.migrateHalls(rules)
assert.equal(team.moved,true)
const barrier=lane()
barrier.habitat.land[18]=0
barrier.step(rules)
assert.ok(barrier.sources.has(0))
const returning=lane()
returning.teams.get(0).workers=[0]
returning.moveSource(0,10)
returning.plant(1)
returning.reduceAroundSources(1,false,3,2)
assert.equal(returning.reduced,0)
assert.equal(returning.teams.get(10).workers[0],2)
for(const cost of [1,2,3]){
  const g=lane(Garden,cost)
  g.plant(9)
  g.reduceAroundSources(1,false,20,5)
  assert.equal(g.teams.get(0).workers[0],Math.floor(5/cost))
}
console.log('Migration threshold, movement costs, water, history and Breeder catch-up passed')
for(const Model of [Garden,SeedGarden,EmergentGarden]){
  const spaced=new Model([0,14,136,15,135])
  assert.deepEqual([...spaced.sources.keys()],[0,15,135])
  assert.equal(spaced.moveSource(15,14),false)
  assert.ok(spaced.sources.has(15))
  if(Model===EmergentGarden)assert.equal(spaced.active.get(15).expires,Infinity)
}
// Both ends of this corridor are legal hall sites. The only path goes
// through the other hall's exclusion zone, so the first hall must stay.
const narrow=lane()
narrow.toggleSource(20)
narrow.cells.fill(0)
narrow.plant(40)
assert.equal(narrow.migrationStep(0,50,false),0)
// On open land the same destination is reachable by going around.
const detour=new Garden([0,20])
detour.plant(40)
assert.notEqual(detour.migrationStep(0,10,false),0)
assert.notEqual(detour.migrationStep(0,10,false),10)
for(let t=0;t<8;t++){
  for(const team of detour.teams.values())team.collected=0
  detour.migrateHalls({...rules,hallSpeed:5})
  const [a,b]=detour.sources.keys()
  assert.ok(detour.teams.has(a) && detour.teams.has(b))
  assert.ok(hexDistance(a,b)>=15)
}
console.log('Wrapped hall placement, blocked crossings and migration detours passed')
