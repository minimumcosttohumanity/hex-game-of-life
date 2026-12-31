const assert=require('node:assert/strict')
const vm=require('node:vm'),fs=require('node:fs')
const {EmergentGarden,size}=vm.runInNewContext(['garden.js','model3.js','model1.js']
  .map(f=>fs.readFileSync(__dirname+'/'+f,'utf8')).join('\n')+
  ';densityTarget=()=>{throw Error("unexpected target")};({EmergentGarden,size})')
const habitat={land:new Uint8Array(size).fill(1)}
habitat.land.set([0,1,2,3])
const g=new EmergentGarden([],habitat)
g.measure=()=>{throw Error('Density must never control Model I')}
const rules={lifetime:2,spread:0,biomassGrowth:0,spawn0:0,spawn1:0,spawn2:100,spawn3:0,expiredDecay:100}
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
assert.equal(g.cells[0],1)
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
console.log('Model I terrain seeding, lifetime, spreading, decay and density independence passed')
