'use strict';
const nav=document.querySelector('#demos'), motion=document.querySelector('#motion');
const active=window.HOVLI_DEMOS.find(d=>d.id===new URLSearchParams(location.search).get('uy'))||window.HOVLI_DEMOS[0];
const size=d=>d.scene.W+' × '+d.scene.D+' m';
for(const [i,d] of window.HOVLI_DEMOS.entries()){
 const a=document.createElement('a'),index=document.createElement('span'),label=document.createElement('span'),dims=document.createElement('small');
 index.className='number';index.setAttribute('aria-hidden','true');index.textContent=String(i+1).padStart(2,'0');
 dims.textContent=size(d);label.append(d.name,dims);a.append(index,label);
 a.href='?uy='+encodeURIComponent(d.id)+'#catalog';if(d===active)a.setAttribute('aria-current','page');nav.append(a);
}
document.querySelector('#model-size').textContent='Namuna maydoni · '+size(active);
document.querySelector('#model').textContent=active.name;
const canvas=document.createElement('canvas');canvas.setAttribute('aria-label',active.name+' tashqi ko‘rinishi');document.querySelector('#view').append(canvas);
HovliCinema.mount(canvas,motion,active.scene,active.style,!matchMedia('(prefers-reduced-motion: reduce)').matches);
