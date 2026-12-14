/* Photo-like surface maps shared by the private village preview. */
(function () {
  'use strict';
  var textures = {};
  function map(name) {
    if (!textures[name]) {
      var t = new THREE.TextureLoader().load('textures/' + name + '.webp');
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.encoding = THREE.sRGBEncoding;
      t.anisotropy = 4;
      textures[name] = t;
    }
    return textures[name];
  }
  function boxUV(geo, period) {
    var uv=geo.attributes.uv, p=geo.attributes.position, n=geo.attributes.normal;
    for(var i=0;i<uv.count;i++){
      var side=Math.abs(n.getX(i))>.5, top=Math.abs(n.getY(i))>.5;
      uv.setXY(i, (side?p.getZ(i):p.getX(i))/period, (top?p.getZ(i):p.getY(i))/period);
    }
    return geo;
  }
  function material(name,tone,period,bump) {
    var base=map(name);
    var m=new THREE.MeshStandardMaterial({color:tone,map:base,roughness:.96});
    if (bump) {m.bumpMap=base; m.bumpScale=bump;}
    m.userData.ruralPeriod=period;
    return m;
  }
  function fieldRows(W,D) {
    var root=new THREE.Group(); root.name='Dala va ekin egatlari';
    var dirt=material('loam',0xcfbb96,2.7,.014);
    var crop1=new THREE.MeshStandardMaterial({color:0x536836,roughness:1});
    var crop2=new THREE.MeshStandardMaterial({color:0x75804b,roughness:1});
    var cf=new THREE.MeshStandardMaterial({color:0x7d754a,roughness:1});
    function plot(x,z,w,d,turn,leafy) {
      var g=new THREE.Group();g.rotation.y=turn;g.position.set(x,.026,z);root.add(g);
      var geo = new THREE.BoxGeometry(w,.034,d);boxUV(geo,2.7);
      var soil=new THREE.Mesh(geo,dirt);soil.receiveShadow=true;g.add(soil);
      var n=Math.floor(w/1.2), rowGeo=new THREE.BoxGeometry(leafy?.40:.60,.17,d-.6);
      var matrix=new THREE.Matrix4();
      var rows=new THREE.InstancedMesh(rowGeo,leafy?crop1:cf,n);rows.receiveShadow=true;
      var rowsB=leafy?new THREE.InstancedMesh(new THREE.BoxGeometry(.20,.075,d-.75),crop2,n):null;
      for(var i=0;i<n;i++){
        var rx=i*1.2-w/2+.8;
        rows.setMatrixAt(i,matrix.makeTranslation(rx,.09,0));
        var shade=new THREE.Color().setHSL(.17+(i%5)*.011,.10+(i%3)*.032,.44+(i%4)*.025);
        rows.setColorAt(i,shade);
        if(rowsB)rowsB.setMatrixAt(i,matrix.makeTranslation(rx+.09,.19,0));
      }
      g.add(rows);if(rowsB)g.add(rowsB);
    }
    var edge=-D/2-Math.min(32,Math.max(24,D*.9))-9.2-30;
    var surroundings=material('loam',0xc5b899,5.4,.008);
    var soilGeo=new THREE.BoxGeometry(294,.018,139);boxUV(soilGeo,5.4);
    var around=new THREE.Mesh(soilGeo,surroundings);around.position.set(0,.010,edge-70);around.receiveShadow=true;root.add(around);
    plot(-49,edge-26,88,46,.045,true);plot(48,edge-24,88,43,-.037,false);
    plot(-46,edge-82,88,55,-.035,false);plot(48,edge-79,88,56,.055,true);
    plot(117,edge-30,42,52,-.08,true);
    return root;
  }
  window.HovliRural={map:map,material:material,boxUV:boxUV,fieldRows:fieldRows};
})();
