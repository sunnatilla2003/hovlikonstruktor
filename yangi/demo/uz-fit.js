'use strict';
const fitForm=document.querySelector('#fitForm'), output=document.querySelector('#matches'), fitted=document.querySelector('#fitLinks');
function fitDemos(){
 const w=+fitForm.elements.width.value,d=+fitForm.elements.depth.value;
 fitted.replaceChildren();
 if(!w||!d){output.textContent='O‘lchamlarni kiriting.';return;}
 if(!fitForm.checkValidity()){output.textContent='En 6–150 m, chuqurlik 8–200 m oralig‘ida bo‘lsin.';return;}
 const models=window.HOVLI_DEMOS.filter(x=>x.scene.W<=w&&x.scene.D<=d);
 output.textContent=models.length?models.length+' ta namuna o‘lcham bo‘yicha mos. Yakuniy moslik joyida tekshiriladi.':'Mos namuna topilmadi. Individual loyiha uchun bog‘laning.';
 for(const m of models){const a=document.createElement('a');a.className='btn soft';a.href='?uy='+encodeURIComponent(m.id)+'#catalog';a.textContent=m.name;fitted.append(a);}
}
fitForm.addEventListener('submit',e=>{e.preventDefault();fitDemos();});
fitForm.addEventListener('input',fitDemos);
for(const b of fitForm.querySelectorAll('[data-size]'))b.addEventListener('click',()=>{const [w,d]=b.dataset.size.split(',');fitForm.elements.width.value=w;fitForm.elements.depth.value=d;fitDemos();});
