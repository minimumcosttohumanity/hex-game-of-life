const assert=require('node:assert/strict')
const vm=require('node:vm')
const {Garden,neighbors,size,landscape,hexDistance}=vm.runInNewContext(require('node:fs').readFileSync(__dirname+'/garden.js','utf8')+';({Garden,neighbors,size,landscape,hexDistance})')
for(const center of [0,149,150,22499,11325]){
  const g=new Garden()
  g.plant(center)
  let ring=[center],seen=new Set(ring)
  for(let r=1;r<=74;r++){
    ring=ring.flatMap(i=>neighbors[i]).filter(i=>{
      if(seen.has(i))return false
      seen.add(i)
      return true
    })
    if([1,2,17,28,74].includes(r)){
      const field=g.measure(r)
      assert.equal(seen.size,1+3*r*(r+1))
      for(let i=0;i<size;i++)assert.equal(field[i],Number(seen.has(i)))
    }
  }
}
const g=new Garden([0,1,150,22499])
const rules={target:50,seeds:18,min:1,max:3,spread:0,vigor:1}
for(let i=0;i<450;i++)g.plant(i)
for(let t=0;t<120;t++){
  g.step(rules)
  const count=g.cells.reduce((s,v,i)=>s+Number(v>0&&!g.exempt.has(i)),0)
  assert.equal(g.count,count)
  assert.equal(g.measure(28).reduce((s,v)=>s+v,0),count*2437)
}
console.log('Wrapped neighbourhoods and spawner exclusions passed')

const h=new Garden([0])
for(const i of [0,1,2,3,147,4])h.plant(i)
h.cells[3]=5
h.measure(3)
h.reduceAroundSources(2)
assert.equal(h.reduced,2)
assert.equal(h.cells[3],4)
assert.equal(h.cells[147],0)
assert.equal(h.cells[4],1)
assert.equal(h.count,3)
assert.equal(h.measure(3)[0],2)
h.reduceAroundSources(0)
assert.equal(h.reduced,0)
h.reduceAroundSources(1)
assert.equal(h.cells[3],3)
h.reduceAroundSources(100,true)
assert.equal(h.reduced,5)
assert.equal(h.count,1)
const overlap=new Garden([0,1])
overlap.plant(0)
overlap.reduceAroundSources(100,true)
assert.equal(overlap.reduced,1)
assert.equal(overlap.cells[0],0)
overlap.step({...rules,target:0,reductions:1,includeProtected:true})
assert.equal(overlap.reduced,2)
assert.equal(overlap.count,0)
console.log('Reduction limits, protection, wrap, overlaps and counts passed')

const raw=vm.runInNewContext(require('node:fs').readFileSync(__dirname+'/terrain.js','utf8')+';terrain')
const habitat=landscape(raw)
for(let i=0;i<size;i++){
  const x=Math.floor(i/150),y=i%150,d=Math.min(x,y,149-x,149-y)
  if(d<5)assert.equal(habitat.land[i],0)
  if(d>=6)assert.equal(habitat.land[i],raw[i])
}
habitat.birth=[0,1,.45,.12]
habitat.decay=[1,0,1,1]
habitat.preference=15
const coast=habitat.land.findIndex((v,i)=>v===1 && neighbors[i].some(j=>!habitat.land[j]))
const shore=new Garden([coast],habitat)
shore.plant(0)
assert.equal(shore.cells[0],0)
for(let t=0;t<25;t++)shore.step({...rules,reductions:0})
assert.equal(shore.cells.some((v,i)=>v && !habitat.land[i]),false)
const testAge=new Garden([],habitat)
const plain=habitat.land.indexOf(1),hill=habitat.land.indexOf(2)
testAge.plant(plain)
testAge.plant(hill)

const isolated={target:50,seeds:0,spread:0,response:0,reductions:0}
habitat.birth=[0,1,1,1]
testAge.step(isolated)
assert.equal(testAge.cells[plain],2)
assert.equal(testAge.cells[hill],1) // simultaneous gain and loss
for(let i=0;i<12;i++)testAge.step(isolated)
assert.equal(testAge.cells[plain],7)
assert.equal(testAge.ages[plain],13)
habitat.birth[2]=0
testAge.step(isolated)
assert.equal(testAge.cells[hill],0)
assert.equal(testAge.ages[hill],0)
const nearest=new Garden([0])
for(const i of [3,4,145])nearest.plant(i)
nearest.cells[3]=6
nearest.ages[3]=15
nearest.reduceAroundSources(2)
assert.deepEqual([...nearest.hits],[3,4])
assert.equal(nearest.cells[3],5)
assert.equal(nearest.ages[3],15)
assert.equal(nearest.cells[145],1)
const empty=new Garden()
empty.step({...isolated,seeds:100,tolerance:100})
assert.equal(empty.count,0)
empty.plant(20)
empty.step({...isolated,spread:100})
assert.equal(neighbors[20].filter(i=>empty.cells[i]).length,1)
const ridge=new Uint8Array(size).fill(1)
ridge[30*150+70]=3
const profile=landscape(ridge)
for(let d=1;d<=4;d++){
  assert.equal(profile.foothill[(30-d)*150+70],1)
  assert.equal(profile.foothill[(30+d)*150+70],0)
}
assert.equal(profile.foothill[25*150+70],0)
console.log('Model II growth, decay, age, harvest order, terrain, spread and foothills passed')

const distant=new Garden([0])
// The wrapped route to column 130 is shorter than the route to column 30.
for(const i of [130,30,75*150+75])distant.plant(i)
const team=distant.teams.get(0)
for(let round=1;round<=3;round++){
  distant.reduceAroundSources(1)
  assert.equal(team.radius,null)
  assert.equal(team.workers[0],150-round*6)
  assert.equal(distant.count,3)
}
distant.reduceAroundSources(1)
assert.deepEqual([...distant.hits],[130])
assert.equal(team.radius,20)
assert.deepEqual([...team.history],[0,0,0,1])
for(let i=0;i<40;i++)distant.reduceAroundSources(2)
assert.equal(team.total,1)
assert.equal(distant.count,2)
assert.equal(team.radius,null)
const teams=new Garden([0,60])
for(const i of [4,5,66,69])teams.plant(i)
teams.reduceAroundSources(2)
assert.equal(teams.teams.get(0).radius,5)
assert.equal(teams.teams.get(60).radius,6)
assert.equal(teams.teams.get(60).total,1)
teams.reduceAroundSources(2)
assert.equal(teams.teams.get(60).radius,9)
assert.equal(teams.teams.get(60).total,2)
for(const start of [0,151,22499]){
  const distances=new Map([[start,0]])
  for(const [i,d] of distances){
    assert.equal(hexDistance(start,i),d)
    for(const j of neighbors[i])if(!distances.has(j))distances.set(j,d+1)
  }
}
console.log('Mobile teams, six-step limit, wrapped distances, harvest history and radii passed')

function corridor(){
  const land=new Uint8Array(size)
  land[0]=1
  return new Garden([0],{land,birth:[1,1,1,1]})
}
for(const cost of [1,2,3]){
  const travel=corridor()
  travel.habitat.land.fill(cost,1,8)
  travel.plant(7)
  travel.reduceAroundSources(1)
  assert.equal(travel.teams.get(0).workers[0],6/cost)
  assert.equal(travel.reduced,0)
}
const mixed=corridor()
mixed.habitat.land.set([3,2,2,1],1)
mixed.plant(4)
mixed.reduceAroundSources(1)
assert.equal(mixed.teams.get(0).workers[0],2)
mixed.reduceAroundSources(1)
assert.equal(mixed.reduced,1)
const choice=corridor()
choice.habitat.land.fill(3,1,4)
choice.habitat.land.fill(1,145,150)
choice.plant(3)
choice.plant(145)
choice.reduceAroundSources(1)
assert.deepEqual([...choice.hits],[145])
const blocked=corridor()
blocked.habitat.land[4]=1
blocked.plant(4)
blocked.plant(3) // water biomass is inaccessible even when growth is enabled
blocked.reduceAroundSources(1)
assert.equal(blocked.reduced,0)
assert.equal(blocked.teams.get(0).workers[0],0)
// The only land bridge between these two boundary sites goes out to radius 21.
const bridge=corridor()
bridge.habitat.land.fill(1,1,22)
for(const i of [170,321,320,470,619])bridge.habitat.land[i]=1
assert.equal(hexDistance(0,619),21)
bridge.habitat.land[618]=1
bridge.plant(618)
assert.equal(hexDistance(0,618),20)
for(let t=0;t<6;t++)bridge.reduceAroundSources(1)
assert.equal(bridge.teams.get(0).workers[0],0)
console.log('Terrain costs, route choice, water barriers and home radius passed')
