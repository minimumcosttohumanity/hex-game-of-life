// Model I measures biomass units, while Models II and III count occupied sites.
const spawnDefaults=[0,.05,.05,.05]
class EmergentGarden extends SeedGarden {
  constructor(points=[],habitat=null){
    super([],habitat)
    for(const i of points)this.toggleSource(i)
  }
  toggleSource(i){
    const removing=this.sources.has(i)
    super.toggleSource(i)
    if(removing){
      // All descendants share this record, so removing the source
      // ends their active phase without deleting their biomass.
      this.active.get(i).expires=this.tick
      this.active.delete(i)
      if(!this.cells[i])this.parents[i]=null
    }else if(this.sources.has(i)){
      this.register(i,this.tick,Infinity)
    }
  }
  moveSource(from,to){
    // The former patch loses its permanent seed. The hall establishes
    // a new permanent origin without transporting the old biomass.
    if(!super.moveSource(from,to))return false
    this.active.get(from).expires=this.tick
    this.active.delete(from)
    if(!this.cells[from])this.parents[from]=null
    this.register(to,this.tick,Infinity)
    return true
  }
  // The core is excluded from density counts, but follows normal patch rules.
  reservedForPulse(){return false}
  pulseSources(next){
    if(!this.depositRing)for(const i of this.sources.keys())next[i]=Math.min(7,next[i]+1)
    // Include fresh deposits and spread, even inside the protected rings.
    for(let i=0;i<size;i++){
      if(next[i] && this.parents[i]?.expires===Infinity && Math.random()<this.decayChance(i,this.roundRules))next[i]--
    }
    // Guaranteed deposits follow decay and precede harvesting.
    if(this.depositRing)for(const center of this.sources.keys()){
      for(const i of [center,...neighbors[center]]){
        if(!this.isLand(i))continue
        if(!next[i] && !this.active.has(i))this.parents[i]=this.active.get(center)
        next[i]=Math.min(7,next[i]+1)
      }
    }
  }
  seedGate(){return ()=>true}
  densityWeight(i){return this.cells[i]}
  densityRatio(i){
    return this.localLand[i]?this.local[i]/(this.localLand[i]*this.targetRate):0
  }
  spreadMultiplier(seed,destination,rules){
    const p=(rules.distanceFactor??100)/100
    return p**hexDistance(seed.origin,destination)
  }
  fertility(i){
    return this.isLand(i)?1:0
  }
  seedChance(i,rules){
    if(!this.isLand(i))return 0
    const type=this.habitat?.land[i]??1
    const base=(rules['spawn'+type]??spawnDefaults[type])/100
    return base*(1-Math.min(1,this.densityRatio(i)))
  }
  growthChance(i,rules){
    if(this.sources.has(i) && !this.cells[i])return 0
    return this.fertility(i)*(rules.biomassGrowth??10)/100
  }
  decayChance(i,rules){
    const base=(rules.expiredDecay??10)/100
    return Math.min(1,base*Math.max(0,this.densityRatio(i)-1))
  }
  step(rules={}){
    this.depositRing=rules.depositRing
    // All rolls use the same pre-growth snapshot, including permanent patches.
    const radius=rules.radius??28
    this.targetRate=(rules.biomassTarget??50)/2500
    this.measure(radius)
    this.roundRules=rules
    super.step(rules)
  }
}
