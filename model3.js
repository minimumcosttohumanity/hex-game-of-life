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
  plant(i,rules={}){
    const {radius=28,lifetime=14}=rules
    if(i<0 || this.cells[i] || this.active.has(i) || this.exempt.has(i) || !this.fertility(i))return false
    const ideal=densityTarget(this.tick,rules)*(1+3*radius*(radius+1))/2500
    if(this.measure(radius)[i]>=ideal)return false
    super.plant(i)
    this.register(i,this.tick,lifetime)
    return true
  }
  step(rules={}){
    const {radius=28,lifetime=14,seeds=.45,spread=12,decayScale=100,
      reductions=2,includeProtected=false}=rules
    const local=this.measure(radius),h=this.habitat,turn=this.tick+1
    const ideal=densityTarget(turn,rules)*(1+3*radius*(radius+1))/2500
    const next=this.cells.slice()
    // Only this generation's existing patch cells can grow and spread.
    // Reserve each new hex for one parent, including at patch boundaries.
    for(let i=0;i<size;i++){
      if(this.exempt.has(i) || (!this.cells[i] && !this.active.has(i)))continue
      const seed=this.parents[i]
      if(seed && turn<=seed.expires){
        const rate=this.fertility(i)
        if(next[i]<7 && Math.random()<rate)next[i]++
        if(rate && Math.random()<spread/100){
          const open=neighbors[i].filter(j=>!this.cells[j] && !next[j] &&
            !this.active.has(j) && !this.exempt.has(j) && this.fertility(j))
          if(open.length){
            const j=open[Math.floor(Math.random()*open.length)]
            next[j]=1
            this.parents[j]=seed
          }
        }
      }else if(!this.protected.has(i)){
        const loss=(h?h.decay[h.land[i]]:.1)*decayScale/100
        if(Math.random()<loss)next[i]--
      }
    }
    // Density controls independent seeds only. Descendants can cross the threshold.
    for(let i=0;i<size;i++){
      if(local[i]>=ideal || this.cells[i] || next[i] || this.exempt.has(i) ||
         this.active.has(i) || !this.fertility(i))continue
      const weight=h && !h.foothill[i]?1/(1+h.preference):1
      if(Math.random()<seeds/100*weight){
        this.register(i,turn,lifetime)
        next[i]=1
      }
    }
    this.finishRound(next,reductions,includeProtected)
    for(const [i,seed] of this.active)if(seed.expires<=turn)this.active.delete(i)
    for(let i=0;i<size;i++)if(!this.cells[i] && !this.active.has(i))this.parents[i]=null
  }
}
