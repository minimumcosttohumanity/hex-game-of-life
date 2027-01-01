// Model III. A seed's expiry is shared by every descendant, even if the
// original hex has been harvested. A seed gets X full turns after birth.
class SeedGarden extends Garden {
  constructor(points=[],habitat=null){
    super(points,habitat)
    this.parents=Array(size).fill(null)
    this.active=new Map()
    this.nextId=1
  }
  register(i,born,lifetime){
    const seed={id:this.nextId++,origin:i,born,expires:born+lifetime}
    this.active.set(i,seed)
    this.parents[i]=seed
  }
  seedGate(turn,rules){
    const radius=rules.radius??28
    const rate=densityTarget(turn,rules)/2500
    const local=this.measure(radius)
    return i=>this.isLand(i) && local[i]<rate*this.localLand[i]
  }
  seedChance(i,rules){
    const h=this.habitat
    return (rules.seeds??.45)/100/(h && !h.foothill[i]?1+h.preference:1)
  }
  spreadMultiplier(){return 1}
  growthChance(i){return this.fertility(i)}
  reservedForPulse(i){return this.exempt.has(i)}
  decayChance(i,rules){
    const h=this.habitat
    return (h?h.decay[h.land[i]]:.1)*(rules.decayScale??100)/100
  }
  plant(i,rules={}){
    const {lifetime=14}=rules
    if(i<0 || this.cells[i] || this.active.has(i) || this.reservedForPulse(i) || !this.fertility(i))return false
    if(!this.seedGate(this.tick,rules)(i))return false
    super.plant(i)
    this.register(i,this.tick,lifetime)
    return true
  }
  step(rules={}){
    const {lifetime=14,spread=12,reductions=2,includeProtected=false}=rules
    const turn=this.tick+1,allowed=this.seedGate(turn,rules)
    const next=this.cells.slice()
    // Only this generation's existing patch cells can grow and spread.
    // Reserve each new hex for one parent, including at patch boundaries.
    for(let i=0;i<size;i++){
      if(this.reservedForPulse(i) || (!this.cells[i] && !this.active.has(i)))continue
      const seed=this.parents[i]
      if(seed && turn<=seed.expires){
        const rate=this.fertility(i)
        if(next[i]<7 && Math.random()<this.growthChance(i,rules))next[i]++
        if(rate && Math.random()<spread/100){
          const open=neighbors[i].filter(j=>!this.cells[j] && !next[j] &&
            !this.active.has(j) && !this.reservedForPulse(j) && this.fertility(j))
          if(open.length){
            const j=open[Math.floor(Math.random()*open.length)]
            const multiplier=this.spreadMultiplier(seed,j,rules)
            if(multiplier===1 || Math.random()<multiplier){
              next[j]=1
              this.parents[j]=seed
            }
          }
        }
      }else if(!this.protected.has(i)){
        const loss=this.decayChance(i,rules)
        if(Math.random()<loss)next[i]--
      }
    }
    // The model-specific gate applies only to independent seeds.
    for(let i=0;i<size;i++){
      if(!allowed(i) || this.cells[i] || next[i] || this.reservedForPulse(i) ||
         this.active.has(i) || !this.fertility(i))continue
      if(Math.random()<this.seedChance(i,rules)){
        this.register(i,turn,lifetime)
        next[i]=1
      }
    }
    this.finishRound(next,reductions,includeProtected,rules.harvestRadius,rules)
    for(const [i,seed] of this.active)if(seed.expires<=turn)this.active.delete(i)
    for(let i=0;i<size;i++)if(!this.cells[i] && !this.active.has(i))this.parents[i]=null
  }
}
