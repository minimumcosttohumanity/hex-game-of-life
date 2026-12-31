// Model I shares patch ancestry and harvesting with Model III. Its
// evolution never measures density, even when seeds are planted by hand.
const spawnDefaults=[0,.06,.03,.01]
class EmergentGarden extends SeedGarden {
  seedGate(){return ()=>true}
  fertility(i){
    return this.habitat?.land[i]===0 && !this.waterEnabled?0:1
  }
  seedChance(i,rules){
    const type=this.habitat?.land[i]??1
    return (rules['spawn'+type]??spawnDefaults[type])/100
  }
  growthChance(i,rules){return this.fertility(i)*(rules.biomassGrowth??10)/100}
  decayChance(i,rules){return (rules.expiredDecay??10)/100}
  step(rules={}){
    this.waterEnabled=rules.spawn0>0
    super.step(rules)
  }
}
