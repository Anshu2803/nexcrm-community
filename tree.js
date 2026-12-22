// A rotating 3D point cloud projected onto a transparent canvas. No remote assets.
;(() => {
  const scene=document.querySelector('.scene')
  const tree=scene.querySelector('.tree'), canvas=tree.querySelector('canvas')
  const ctx=canvas.getContext('2d')
  if(!ctx)return
  scene.hidden=false
  const pause=scene.querySelector('#pause'),scatter=scene.querySelector('#scatter')
  const hint=scatter.querySelector('span')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let still=reduced.matches
  const compact=matchMedia('(max-width: 600px)').matches||navigator.hardwareConcurrency<=4
  const cycle={sweep:700,drift:1150,hold:230,return:1150}
  const duration=Object.values(cycle).reduce((a,b)=>a+b)
  const {sin,cos,PI,pow}=Math,turn=2*PI
  let seed=2412
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const between=(lo,hi)=>lo+(hi-lo)*rand()
  const clamp=x=>Math.max(0,Math.min(1,x))
  const ease=x=>x*x*(3-2*x)
  const points=[],sky=[]
  let width,height,scale,originY,frame=0,previous=0,clock=0,age=duration
  let visible=false,paused=false,touchX=0,touchY=310,direction=1

  // Cache the falloff of each light once, instead of blurring thousands of paths per frame.
  function sprite(colors,pearl=false){
    const image=document.createElement('canvas')
    image.width=image.height=64
    const c=image.getContext('2d')
    const g=c.createRadialGradient(pearl?24:32,pearl?22:32,0,32,32,32)
    colors.forEach(([stop,color])=>g.addColorStop(stop,color))
    c.fillStyle=g
    c.fillRect(0,0,64,64)
    return image
  }
  const mint=sprite([[0,'#ecfff9'],[.18,'#90ffda'],[.25,'#45fbcbbb'],[.4,'#21e7b837'],[1,'#19ac8d00']])
  const fir=sprite([[0,'#57dcb0'],[.21,'#20c693'],[.32,'#11a288a8'],[.7,'#04786614'],[1,'#01665700']])
  const gold=sprite([[0,'#fff'],[.14,'#fff7be'],[.23,'#ffce6f'],[.31,'#ffac32a0'],[.5,'#ffa42a42'],[1,'#ff982400']])
  const ice=sprite([[0,'#fff'],[.16,'#fffdf3'],[.21,'#c2fff7'],[.3,'#5fffe371'],[1,'#45e8c800']])
  const bauble=sprite([[0,'#fff'],[.15,'#fff7c8'],[.32,'#ffd77e'],[.68,'#c57423'],[.81,'#ffcb6099'],[1,'#ed8b2500']],true)
  const glow=sprite([[0,'#fff4b8b5'],[.22,'#ffb53f51'],[.58,'#f7951210'],[1,'#f7951200']])
  const haze=sprite([[0,'#04b69152'],[1,'#02705800']])
  function spot(light,x,y,size,opacity){
    ctx.globalAlpha=clamp(opacity)
    ctx.drawImage(light,x-size/2,y-size/2,size,size)
  }
  function point(angle,r,y,light,size,alpha,spark=false){
    points.push({angle,r,y,light,size,alpha,spark,phase:rand()*turn,
      dx:between(70,285),dy:between(-210,49),dz:between(-220,290),spin:between(9,45),delay:rand()})
  }
  // Build drooping boughs on a spiral, with less light towards the trunk.
  const branches=compact?165:265
  for(let i=0;i<branches;i++){
    const t=(i+1)/branches,angle=i*2.39996
    const radius=(8+171*pow(t,.92))*between(.82,1.06)
    for(let j=0;j<19;j++){
      const u=pow(rand(),.56),r=radius*u
      const y=99+335*t+(13+31*t)*u*u+between(-9,10)
      const k=rand()
      point(angle+between(-.18,.18),r,y,k<.055?ice:k<.36?mint:fir,
        between(3,12)*(k<.055?1.45:1),(.4+.6*u)*between(.42,1),k<.007)
    }
  }
  // Two intertwined garlands, with a few larger reflective ornaments.
  for(let i=0;i<2;i++){
    const n=compact?430:690
    for(let j=0;j<n;j++){
      const t=pow((j+1)/n,.78)
      const a=t*turn*4.35+2.2+between(-.028,.028)
      const r=10+177*pow(t,.94)+between(-6,4)+i*4
      const y=102+382*t+sin(t*turn*4.35)*5+i*8+between(-3,3)
      point(a,r,y,gold,between(3,i?8:13),between(.62,1),!i&&j%43===0)
    }
  }
  for(let i=0;i<69;i++){
    const t=pow((i+1)/70,.78)
    point(i*2.4,8+175*t,99+372*t,i%3===0?bauble:gold,
      i%3===0?between(6,12):between(16,30),1,i%6===1)
  }
  for(let i=0;i<105;i++)point(rand()*turn,rand()*18,between(52,91),gold,between(4,12),.7)
  for(let i=0;i<(compact?170:325);i++){
    const a=rand()*turn,r=pow(rand(),.6)
    sky.push({x:cos(a)*r*330,y:sin(a)*r*285+283,
      size:between(2,9),phase:rand()*turn,light:i%3?ice:gold,spark:i%24===0})
  }
  function flare(x,y,size,color,alpha){
    ctx.globalAlpha=clamp(alpha)
    ctx.fillStyle=color
    ctx.beginPath()
    for(let i=0;i<8;i++){
      const r=i%2?.115:i%4?.68:1
      ctx.lineTo(x+sin(i*PI/4)*size*r,y+cos(i*PI/4)*size*r)
    }
    ctx.closePath()
    ctx.fill()
  }
  function star(alpha){
    spot(glow,0,69,168,.9*alpha)
    const colors=['#ffedb4','#ffb943','#fff5c1','#dc8836','#ffd377']
    ctx.globalAlpha=alpha
    // Facets share an apex, so the star stays legible at narrow widths.
    const vertex=i=>{
      const r=i%2?13:30
      ctx.lineTo(sin(i*PI/5)*r,69-cos(i*PI/5)*r)
    }
    for(let i=0;i<10;i++){
      ctx.fillStyle=colors[i%5]
      ctx.beginPath()
      ctx.moveTo(0,69);vertex(i);vertex(i+1);ctx.fill()
    }
    spot(glow,0,69,55,alpha)
    flare(0,39,12,'#fffbd4',alpha*(.8+.2*cos(clock*2)))
  }
  function draw(){
    ctx.setTransform(1,0,0,1,0,0)
    ctx.clearRect(0,0,canvas.width,canvas.height)
    ctx.setTransform(scale,0,0,scale,width/2,originY)
    const rotating=clock*.13
    const broken=age<duration
    const intact=broken?1-ease(clamp(age/1100))+ease(clamp((age-duration+950)/950)):1
    spot(haze,0,336,518,.46+intact*.54)
    for(const p of sky){
      const twinkle=.6+.36*cos(p.phase+clock*1.2)
      const x=p.x+4*sin(clock*.24+p.phase),y=p.y+6*cos(clock*.26+p.phase)
      spot(p.light,x,y,p.size,twinkle*.76)
      if(p.spark)flare(x,y,p.size,'#ffedbd',twinkle*.87)
    }
    ctx.save()
    ctx.translate(0,505)
    ctx.scale(1,.175)
    spot(haze,0,0,532,.85)
    ctx.restore()
    for(let i=0;i<3;i++){
      const radius=167+i*28
      ctx.globalAlpha=.32-.08*i
      ctx.strokeStyle=i===1?'#ffd880':'#6ce9c2'
      ctx.lineWidth=.9
      ctx.beginPath()
      ctx.ellipse(0,501,radius,28+i*6,0,0,turn)
      ctx.stroke()
      for(let j=0;j<5;j++){
        const a=j*turn/5+rotating*(i%2?-2:2)+i
        spot(i===1?gold:mint,radius*cos(a),501+(28+i*6)*sin(a),j===1?17:9,.9)
      }
    }
    // Perspective projection, with a shallow downward view. Additive light needs no depth sorting.
    ctx.globalCompositeOperation='lighter'
    for(const p of points){
      let x=sin(p.angle+rotating)*p.r,z=cos(p.angle+rotating)*p.r,y=p.y
      let alpha=p.alpha*(.72+.28*sin(p.phase+clock*2))*(.62+.38*z/(p.r||1))
      if(broken){
        const distance=Math.hypot(x-touchX,y-touchY)
        const delay=cycle.sweep*clamp(distance/570*.89+p.delay*.11)
        const out=clamp((age-delay)/cycle.drift)
        const back=ease(clamp((age-duration+cycle.return+delay)/(cycle.return+delay)))
        const drift=(1-pow(1-out,2))*(1-back)
        x+=drift*(direction*p.dx+(x-touchX)*.4+p.spin*cos(6*drift+p.phase))
        y+=drift*(p.dy+(y-touchY)*.35+p.spin*sin(8*drift+p.phase))
        z+=drift*p.dz
        alpha*=1-ease(clamp((drift-.07)/.93))*.995
      }
      const perspective=1/(1-z/1800)
      const sx=x*perspective,sy=300+(y-300)*perspective+z*.105
      if(alpha<.01||Math.abs(sx)>325||sy<0||sy>556)continue
      alpha*=clamp((325-Math.abs(sx))/54)*clamp((556-sy)/28)*clamp(sy/22)
      if(p.light===bauble)spot(glow,sx,sy,p.size*3,alpha*.58)
      spot(p.light,sx,sy,p.size*perspective,alpha)
      if(p.spark)flare(sx,sy,p.size*.66,p.light===ice?'#dcfffb':'#fff3be',alpha)
    }
    ctx.globalCompositeOperation='source-over'
    star(intact)
    ctx.globalAlpha=1
  }
  function resize(){
    const ratio=Math.min(devicePixelRatio||1,compact?1.5:2)
    width=canvas.width=Math.round(canvas.clientWidth*ratio)
    height=canvas.height=Math.round(canvas.clientHeight*ratio)
    scale=Math.min(width/605,(height-36*ratio)/555)
    originY=(height-36*ratio-scale*555)/2
    draw()
  }
  function schedule(){
    if(!frame&&visible&&!document.hidden&&!still&&(!paused||age<duration))frame=requestAnimationFrame(tick)
  }
  function tick(now){
    frame=0
    if(!visible||document.hidden||still)return
    const elapsed=now-previous
    if(elapsed>=(compact?32:24)){
      previous=now
      const dt=Math.min(elapsed,80)
      if(!paused)clock+=dt/1000
      if(age<duration){
        age+=dt
        if(age>=duration)tree.dataset.state='ready'
      }
      draw()
    }
    schedule()
  }
  function burst(event,swipe=0){
    if(still||age<duration)return
    const rect=canvas.getBoundingClientRect()
    const tap=event.detail&&event.currentTarget===tree
    touchX=tap?((event.clientX-rect.left)*width/rect.width-width/2)/scale:0
    touchY=tap?((event.clientY-rect.top)*height/rect.height-originY)/scale:310
    direction=swipe|| (touchX>0?-1:1)
    age=0
    tree.dataset.state='scattering'
    schedule()
  }
  let start
  tree.addEventListener('pointerdown',e=>{if(e.isPrimary)start=e.clientX})
  tree.addEventListener('pointercancel',()=>{start=undefined})
  tree.addEventListener('pointerup',e=>{
    const delta=e.clientX-start
    start=undefined
    if(Math.abs(delta)>35)burst(e,Math.sign(delta))
  })
  tree.addEventListener('click',e=>burst(e))
  scatter.addEventListener('click',e=>burst(e))
  pause.addEventListener('click',()=>{
    paused=!paused
    pause.setAttribute('aria-label',paused?'Resume rotation':'Pause rotation')
    pause.querySelector('path').setAttribute('d',paused?'M5 3 14 9 5 15Z':'M6 3v12M12 3v12')
    schedule()
  })
  function preferences(){
    still=reduced.matches
    age=duration
    tree.disabled=still
    scene.querySelector('.caption').hidden=still
    tree.dataset.state=still?'still':'ready'
    hint.textContent=matchMedia('(pointer: fine)').matches?'Click the tree to scatter':'Tap the tree to scatter'
    resize()
    schedule()
  }
  reduced.addEventListener('change',preferences)
  document.addEventListener('visibilitychange',schedule)
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;schedule()}).observe(scene)
  new ResizeObserver(resize).observe(canvas)
  preferences()
})()
