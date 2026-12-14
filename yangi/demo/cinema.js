/* Lightweight, animated view for the exact selected catalog layout on phones without WebGL. */
(function () {
  'use strict';
  var facade={red:'#af7659',yellow:'#d3ac72',loy:'#c5a789',white:'#dfdacf',orange:'#c99767',travertine:'#cbb9a3',brown:'#997963'};
  var roof={shifer_kok:'#607680',shifer_kul:'#737a77',bordo:'#804843',green:'#536b60',brown:'#69574b',blue:'#556f80'};
  var tau=Math.PI*2;
  function shade(c,f){
    var n=parseInt(c.slice(1),16);
    return 'rgb('+[n>>16,n>>8&255,n&255].map(v=>Math.min(255,Math.round(v*f))).join(',')+')';
  }
  function mix(a,b,t){return a+(b-a)*t;}
  function mount(canvas,button,L,S,auto){
    var ctx=canvas.getContext('2d');if(!ctx)return;
    var W=L.W,D=L.D,span=Math.max(W,D*.91),items=L.items,h=items.house;
    var nodes=[],trees=[],t=0,last=0,raf=0,playing=false,frame=nodes,shadows=[];
    function face(v,c,y){frame.push({v:v,c:c,layer:y||0});}
    function flat(x,z,w,d,y,c,layer){if(w>0&&d>0)face([[x,y,z],[x+w,y,z],[x+w,y,z+d],[x,y,z+d]],c,layer||-1);}
    function box(x,z,w,d,ht,c,y){
      if(!(w>0&&d>0&&ht>0))return;
      var a=[x,y,z],b=[x+w,y,z],e=[x+w,y,z+d],g=[x,y,z+d],A=[x,y+ht,z],B=[x+w,y+ht,z],E=[x+w,y+ht,z+d],G=[x,y+ht,z+d];
      face([A,B,E,G],shade(c,1.10));face([a,b,B,A],shade(c,.96));face([b,e,E,B],shade(c,.81));face([e,g,G,E],shade(c,.88));face([g,a,A,G],shade(c,1.07));
    }
    function buildRoof(x,z,w,d,y,col,hip,rot){
      var a=[x,y,z],b=[x+w,y,z],e=[x+w,y,z+d],g=[x,y,z+d],rise=Math.max(.75,Math.min(2.15,(rot?w:d)*.20));
      var p=rot?[x+w/2,y+rise,z+(hip?d*.18:0)]:[x+(hip?w*.18:0),y+rise,z+d/2];
      var q=rot?[x+w/2,y+rise,z+d-(hip?d*.18:0)]:[x+w-(hip?w*.18:0),y+rise,z+d/2];
      if(rot){face([a,g,q,p],shade(col,1.14));face([b,e,q,p],shade(col,.87));face([a,b,p],hip?shade(col,.98):'#c6a986');face([g,e,q],hip?shade(col,.97):'#c6a986');}
      else{face([a,b,q,p],shade(col,1.09));face([g,e,q,p],shade(col,.88));face([a,g,p],hip?shade(col,.99):'#c6a986');face([b,e,q],hip?shade(col,.96):'#c6a986');}
    }
    function building(b,height,col,top,y,hip,rot){
      var x=b.x0,z=b.z0,w=b.x1-x,d=b.z1-z;
      if(w<=0||d<=0)return;
      box(x,z,w,d,.28,'#9f8a75',y);box(x,z,w,d,height,col,y+.28);
      buildRoof(x-.16,z-.16,w+.32,d+.32,y+height+.32,top,hip,rot);
      for(var k=1.0;k<w-.5;k+=2.55){
        box(x+k,z-.043,1.02,.059,.98,'#53696b',y+.95);
        box(x+k+.45,z-.08,.073,.055,1.0,'#d7c0a1',y+.95);
        box(x+k-.06,z-.096,1.13,.09,.09,'#d4bda1',y+.91);
        if(height>4)box(x+k,z-.048,1.02,.07,.98,'#607678',y+3.77);
      }
      shadows.push([x+w*.58,z+d*.53,w*.64,d*.69]);
    }
    function tree(x,z,r,height,col){box(x-.07,z-.07,.14,.14,height*.58,'#7b6347',0);trees.push({x:x,z:z,r:r,h:height,c:col,ph:x*.4+z*.32});shadows.push([x+.93,z+.4,r*1.85,r*1.5]);}
    flat(-W*1.08,-D*.78,W*2.16,D*1.72,-.06,'#8e9b69',-4);
    flat(-W*.5,-D*.5,W,D,.0,'#c8b48d',-3);
    flat(-W*1.06,D*.51,W*2.12,5.0,.0,'#847b6d',-2);
    flat(-W*1.06,D*.51+4.75,W*2.12,.24,.012,'#c4ae87');
    for(var i=0;i<24;i++){
      var x=-W*1.06+i*W*.09;
      flat(x,D*.51+2.32,Math.min(.73,W*.048),.055,.013,'#b0a58b');
      if(i%3===0)tree(x,D*.51+6.2,1.22,4.2+(i%5)*.45,'#829f59');
    }
    var fields=items.garden;
    if(fields){(fields.trees||[]).forEach(q=>tree(q[0],q[1],1.2,3.65,'#8caa56'));}
    for(var k=0;k<12;k++){
      flat(W*.57+k*.48,-D*.53,.23,D*.89,.01,k%2?'#859855':'#778950');
      if(k%3===1)tree(-W*.66,-D*.44+k*D*.068,.95,3.85,'#8c9f5c');
    }
    for(var g=0;g<18;g++){
      var gx=-W*.47+(g%6)*W*.16,gz=-D*.44+Math.floor(g/6)*D*.064;
      flat(gx,gz,W*.11,.10,.017,'#a19471');
    }
    box(-W/2,-D/2,W,.18,1.03,'#ad9576',0);
    box(-W/2,-D/2,.18,D,1.13,'#ad9576',0);
    box(W/2-.18,-D/2,.18,D,1.13,'#ad9576',0);
    var gate=L.gate,gl=gate.kalitkaX-gate.kalitkaW/2,gr=gate.x+gate.w/2;
    box(-W/2,D/2-.2,gl+W/2,.2,1.13,'#ba9e77',0);
    box(gr,D/2-.2,W/2-gr,.2,1.13,'#ba9e77',0);
    box(gl,D/2-.17,gr-gl,.09,1.35,'#697368',.03);
    if(h){
      var fac=facade[S.facade]||'#c0a483',rcol=roof[S.roof]||'#767b70';
      var ht=(S.wallHeight||3)*h.floorsCount,main={x0:h.fx0,x1:h.fx1,z0:h.fz0,z1:h.fz1};
      building(main,ht,fac,rcol,0,S.roofShape==='hip',h.rot);
      var verts=h.rooms&&h.rooms.wings||[];
      (Array.isArray(verts)?verts:[]).forEach(function(w){
        if(!(w.x1>w.x0))return;
        if(h.rot){building({x0:h.fx1,x1:h.fx1+1.55,z0:h.z+w.x0,z1:h.z+w.x1},ht,fac,rcol,0,true,h.rot);}
        else{building({x0:h.x+w.x0,x1:h.x+w.x1,z0:h.fz0-1.55,z1:h.fz0},ht,fac,rcol,0,true,false);}
      });
      box(h.ax0,h.az0,h.ax1-h.ax0,h.az1-h.az0,.22,'#bfa58a',.02);
      box(h.ax0,h.az0,h.ax1-h.ax0,h.az1-h.az0,.15,rcol,2.44);
      for(var j=0;j<5;j++){
        var ax=h.rot?h.ax1-.17:mix(h.ax0+.21,h.ax1-.23,j/4);
        var az=h.rot?mix(h.az0+.21,h.az1-.23,j/4):h.az0+.11;
        box(ax,az,.13,.13,2.28,'#87664c',.22);
      }
    }
    ['barn','kitchen','bath','garage','besedka'].forEach(function(k){
      var b=items[k];if(!b)return;
      if(k==='garage'&&b.closed){
        building(b,2.32,'#b49b7a','#727771',0,false,false);
        box(b.x0+.18,b.z1-.044,b.x1-b.x0-.36,.076,2.17,'#626b63',.12);
        for(var i=1;i<8;i++)box(b.x0+.20,b.z1+.034,b.x1-b.x0-.40,.024,.019,'#8f9788',.14+i*.24);
      }else if(k==='garage'||k==='besedka'){
        for(var x of [b.x0+.14,b.x1-.24])for(var z of [b.z0+.15,b.z1-.24])box(x,z,.12,.12,2.22,'#826c51',0);
        buildRoof(b.x0,b.z0,b.x1-b.x0,b.z1-b.z0,2.22,'#7d7967',true,false);
      }else{
        building(b,k==='barn'?2.07:2.32,'#b49b7a','#76756b',0,false,false);
        if(k==='barn'&&b.omborX1>b.omborX0)building({x0:b.omborX0,x1:b.omborX1,z0:b.z0,z1:b.z1},2,'#a99275','#756b5d',0,false,false);
      }
    });
    if(items.pool){var b=items.pool;flat(b.x0,b.z0,b.x1-b.x0,b.z1-b.z0,.13,'#84abb0');}
    function paint(time){
      var rect=canvas.getBoundingClientRect(),cw=rect.width,ch=rect.height;if(!cw||!ch)return;
      var dpr=Math.min(1.6,window.devicePixelRatio||1),pw=Math.round(cw*dpr),ph=Math.round(ch*dpr);
      if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph;}
      ctx.setTransform(dpr,0,0,dpr,0,0);
      var phase=time/15,a=.65-Math.min(1,phase)*1.28,tilt=.58+Math.sin(Math.min(1,phase)*Math.PI)*.23;
      var ca=Math.cos(a),sa=Math.sin(a),st=Math.sin(tilt),ct=Math.cos(tilt),scale=Math.min(cw/(span*1.29),ch/(span*.88));
      function p(c){var x=c[0],y=c[1],z=c[2],u=x*ca-z*sa,v=x*sa+z*ca;return[cw*.5+u*scale,ch*.50+(v*st-y*ct)*scale,v*ct+y*st];}
      var sky=ctx.createLinearGradient(0,0,0,ch);sky.addColorStop(0,'#b1b5aa');sky.addColorStop(1,'#e9c29c');ctx.fillStyle=sky;ctx.fillRect(0,0,cw,ch);
      var extra=[];frame=extra;
      trees.forEach(function(o){
        var sw=Math.sin(time*1.12+o.ph)*.16,top=o.h,cy=top*.61;
        for(var r=0;r<2;r++)for(var n=0;n<7;n++){
          var a=n*tau/7+r*.37,b=a+tau/7,rad=o.r*(r?.73:1),y=cy+r*top*.20;
          var j=.85+Math.sin(o.ph+n*2.42+r)*.16;
          var A=[o.x+Math.cos(a)*rad*j+sw,y,o.z+Math.sin(a)*rad*j],B=[o.x+Math.cos(b)*rad+sw,y,o.z+Math.sin(b)*rad];
          face([A,B,[o.x+sw*1.3,y+top*.25,o.z]],shade(o.c,1+[.04,.12,.2,.01,.16,.06,.22][n]));
          face([B,A,[o.x+sw*.7,y-top*.15,o.z]],shade(o.c,.78+n*.021));
        }
      });
      var road=D*.51;
      function car(f,base,z,van){
        var width=van?3.45:3.97,h=van?1.6:1.27,x=((time*(van?2.1:-2.8)+base)%(W*2.11)+W*2.11)%(W*2.11)-W*1.06;
        for(var side of [0,1.36]) {box(x+.48,z+side,.41,.17,.43,'#3b3934',.025);box(x+width-.9,z+side,.43,.17,.43,'#3b3934',.025);}
        box(x,z+.08,width,1.37,.57,f,.29);box(x+.27,z+.14,van?width-.48:width*.53,1.2,h-.86,'#536561',.86);
        box(x+.25,z+.12,van?width-.44:width*.55,1.23,.095,f,h);
      }
      car('#e2dccb',W*.51,road+.76,true);car('#8b9b9d',W*1.43,road+2.88,false);
      for(var v=0;v<2;v++){var px=-W*.65+(time*.63+v*4)%(W*1.42),pz=road+5.26+v*.39,o=Math.sin(time*7.1+v)*.15;
        box(px-.08,pz-.1,.12,.15,.65,'#59574a',.01);box(px+.06+o,pz+.03,.12,.15,.63,'#585b50',.01);
        box(px-.14,pz-.13,.32,.29,.51,v?'#74856d':'#a06d55',.60);box(px-.073,pz-.046,.20,.19,.23,'#b78665',1.14);
      }
      for(var bird=0;bird<3;bird++){var bx=-W+((time*2.2+W*.22+bird*1.24)%(W*1.9)), bz=-D*.32+bird*2.1, by=6+bird*.34+Math.sin(time*.84+bird)*.5,flap=Math.sin(time*7+bird)*.31;
        face([[bx-.2,by,bz],[bx+.21,by,bz],[bx-.14,by+flap,bz+.56]],'#413e3a');
        face([[bx-.2,by,bz],[bx+.21,by,bz],[bx-.14,by+flap,bz-.56]],'#4b4943');
      }
      frame=nodes;
      var sorted=nodes.concat(extra).map(function(n){var v=n.v.map(p);return{v:v,c:n.c,layer:n.layer,d:v.reduce((a,b)=>a+b[2],0)/v.length};});
      sorted.sort((a,b)=>a.layer-b.layer||a.d-b.d);
      var cast=false;
      for(var g of sorted){
        if(!cast&&g.layer===0){cast=true;for(var s of shadows){
          var q=p([s[0]+1.4,.03,s[1]+1.1]);ctx.save();ctx.translate(q[0],q[1]);ctx.rotate(.13);ctx.scale(Math.max(1,s[2]*scale),Math.max(1,s[3]*scale*.5));
          var gr=ctx.createRadialGradient(0,0,0,0,0,1);gr.addColorStop(0,'rgba(45,39,30,.22)');gr.addColorStop(1,'rgba(45,39,30,0)');ctx.fillStyle=gr;ctx.fillRect(-1,-1,2,2);ctx.restore();
        }}
        ctx.beginPath();g.v.forEach((v,i)=>i?ctx.lineTo(v[0],v[1]):ctx.moveTo(v[0],v[1]));ctx.closePath();ctx.fillStyle=g.c;ctx.fill();
      }
      var vig=ctx.createRadialGradient(cw*.5,ch*.4,Math.min(cw,ch)*.23,cw*.5,ch*.4,Math.max(cw,ch)*.70);
      vig.addColorStop(0,'rgba(28,38,28,0)');vig.addColorStop(1,'rgba(40,47,39,.23)');ctx.fillStyle=vig;ctx.fillRect(0,0,cw,ch);
    }
    function set(on){playing=on;button.textContent=on?'Sayrni to‘xtatish':'Sayrni boshlash';button.setAttribute('aria-pressed',String(on));if(raf)cancelAnimationFrame(raf);raf=0;last=0;if(on&&!document.hidden)raf=requestAnimationFrame(loop);}
    function loop(now){
      if(last&&now-last<41){raf=requestAnimationFrame(loop);return;}
      t+=last?Math.min(.1,(now-last)/1000):0;last=now;if(t>15)t-=15;paint(t);
      if(playing&&!document.hidden)raf=requestAnimationFrame(loop);
    }
    button.addEventListener('click',function(){set(!playing);});
    document.addEventListener('visibilitychange',function(){set(playing);});
    if(window.ResizeObserver)new ResizeObserver(function(){paint(t);}).observe(canvas);
    window.addEventListener('resize',function(){paint(t);});
    paint(0);set(auto);
  }
  window.HovliCinema={mount:mount};
})();
