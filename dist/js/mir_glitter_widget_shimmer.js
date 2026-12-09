/* Mir Supreme — first-screen glitter overlay, natural specular glints (no stars). Native Canvas, no dependencies.
   Parent should have position:relative and match the 16:9 background composition. */
(function () {
  'use strict';
  window.mountMirGlitter = function (host) {
    if (!host) throw new Error('Glitter host not found');
    const W=1920,H=1080, N=37;
    const canvas=document.createElement('canvas');
    canvas.setAttribute('aria-hidden','true');
    Object.assign(canvas.style,{position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none',display:'block'});
    host.appendChild(canvas);
    const ctx=canvas.getContext('2d');
    const rand=(a,b)=>a+Math.random()*(b-a), clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let sx=1,sy=1,raf=0,last=0,dead=false;
    function resize(){
      const r=host.getBoundingClientRect(), dpr=Math.min(devicePixelRatio||1,2);
      canvas.width=Math.max(1,Math.round(r.width*dpr)); canvas.height=Math.max(1,Math.round(r.height*dpr));
      sx=canvas.width/W; sy=canvas.height/H;
    }
    const ro=new ResizeObserver(resize); ro.observe(host); resize();
    function particle(initial){
      const y=initial?rand(-50,860):rand(-150,-20);
      const large=Math.random()<.18;
      const size=large?rand(3.1,5.7):rand(1.0,3.0);
      const sides=[3,4,4,5,6][Math.floor(Math.random()*5)];
      return {y,base:rand(-1,1),size,sides,phase:rand(0,Math.PI*2),angle:rand(0,Math.PI*2),spin:rand(-1.9,1.9),flip:rand(.9,2.8),speed:rand(27,66),sway:rand(6,25),drift:rand(-13,12),alpha:rand(.13,.48),flash:rand(0,Math.PI*2),rate:rand(2.4,5.0),t:rand(0,30),warm:Math.random()<.22,vertices:Array.from({length:sides},()=>rand(.74,1.15))};
    }
    const particles=Array.from({length:N},()=>particle(true));
    function render(dt){
      ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);ctx.setTransform(sx,0,0,sy,0,0);
      for(let i=0;i<particles.length;i++){
        let p=particles[i]; p.y+=p.speed*dt; p.t+=dt; p.angle+=p.spin*dt;
        if(p.y>875){p=particles[i]=particle(false);}
        // The beam widens gently toward the tabletop, remaining in one fixed position.
        const depth=clamp(p.y/820,0,1), center=1195-10*depth, width=102+125*depth;
        const x=center+p.base*width+Math.sin(p.phase+p.t*.75)*p.sway+Math.sin(p.t*.17+p.phase)*p.drift;
        const falloff=clamp(p.y/55,0,1)*clamp((870-p.y)/155,0,1);
        const turn=Math.cos(p.t*p.flip+p.phase), face=Math.max(.10,Math.abs(turn));
        const glint=Math.pow(Math.max(0,Math.sin(p.t*p.rate+p.flash)),10) * (.72+.28*face);
        const alpha=clamp((p.alpha*(.26+.74*face)+glint*.92)*falloff,0,1);
        if(alpha<.007)continue;
        // A brief soft specular halo, never a permanent glow.
        if(glint>.42 && falloff>.1){
          const strength=(glint-.42)/.58*falloff;
          const radius=p.size*1.65+1.4;
          const halo=ctx.createRadialGradient(x,p.y,0,x,p.y,radius);
          halo.addColorStop(0,`rgba(255,251,240,${strength*.23})`);
          halo.addColorStop(.28,`rgba(247,247,244,${strength*.08})`);
          halo.addColorStop(1,'rgba(247,247,244,0)');
          ctx.fillStyle=halo;ctx.fillRect(x-radius,p.y-radius,radius*2,radius*2);
        }
        ctx.save();ctx.translate(x,p.y);ctx.rotate(p.angle);ctx.scale(face,1);
        const baseTone=p.warm?[220,205,191]:[229,231,231];
        const tone=baseTone.map(v=>Math.round(v+(255-v)*glint));
        ctx.fillStyle=`rgba(${tone.join(',')},${alpha})`;
        ctx.beginPath();
        for(let j=0;j<p.sides;j++){const a=j*2*Math.PI/p.sides;const r=p.size*p.vertices[j];const xx=Math.cos(a)*r,yy=Math.sin(a)*r; j===0?ctx.moveTo(xx,yy):ctx.lineTo(xx,yy);}
        ctx.closePath();ctx.fill();ctx.restore();

      }
    }
    function frame(t){if(dead)return;const dt=last?Math.min((t-last)/1000,.05):0;last=t;render(reduced.matches?0:dt);raf=requestAnimationFrame(frame);}
    raf=requestAnimationFrame(frame);
    return {canvas,destroy(){dead=true;cancelAnimationFrame(raf);ro.disconnect();canvas.remove();}};
  };
})();
