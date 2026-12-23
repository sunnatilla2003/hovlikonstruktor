/* three.js r147 examples/js/objects/Sky.js (MIT) */
( function () {

	/**
 * Based on "A Practical Analytic Model for Daylight"
 * aka The Preetham Model, the de facto standard analytic skydome model
 * https://www.researchgate.net/publication/220720443_A_Practical_Analytic_Model_for_Daylight
 *
 * First implemented by Simon Wallner
 * http://simonwallner.at/project/atmospheric-scattering/
 *
 * Improved by Martin Upitis
 * http://blenderartists.org/forum/showthread.php?245954-preethams-sky-impementation-HDR
 *
 * Three.js integration by zz85 http://twitter.com/blurspline
*/

	class Sky extends THREE.Mesh {

		constructor() {

			const shader = Sky.SkyShader;
			const material = new THREE.ShaderMaterial( {
				name: 'SkyShader',
				fragmentShader: shader.fragmentShader,
				vertexShader: shader.vertexShader,
				uniforms: THREE.UniformsUtils.clone( shader.uniforms ),
				side: THREE.BackSide,
				depthWrite: false
			} );
			super( new THREE.BoxGeometry( 1, 1, 1 ), material );
			this.isSky = true;

		}

	}
	Sky.SkyShader = {
		uniforms: {
			'turbidity': {
				value: 2
			},
			'rayleigh': {
				value: 1
			},
			'mieCoefficient': {
				value: 0.005
			},
			'mieDirectionalG': {
				value: 0.8
			},
			'sunPosition': {
				value: new THREE.Vector3()
			},
			'up': {
				value: new THREE.Vector3( 0, 1, 0 )
			}
		},
		vertexShader: /* glsl */`
		uniform vec3 sunPosition;
		uniform float rayleigh;
		uniform float turbidity;
		uniform float mieCoefficient;
		uniform vec3 up;

		varying vec3 vWorldPosition;
		varying vec3 vSunDirection;
		varying float vSunfade;
		varying vec3 vBetaR;
		varying vec3 vBetaM;
		varying float vSunE;

		// constants for atmospheric scattering
		const float e = 2.71828182845904523536028747135266249775724709369995957;
		const float pi = 3.141592653589793238462643383279502884197169;

		// wavelength of used primaries, according to preetham
		const vec3 lambda = vec3( 680E-9, 550E-9, 450E-9 );
		// this pre-calcuation replaces older TotalRayleigh(vec3 lambda) function:
		// (8.0 * pow(pi, 3.0) * pow(pow(n, 2.0) - 1.0, 2.0) * (6.0 + 3.0 * pn)) / (3.0 * N * pow(lambda, vec3(4.0)) * (6.0 - 7.0 * pn))
		const vec3 totalRayleigh = vec3( 5.804542996261093E-6, 1.3562911419845635E-5, 3.0265902468824876E-5 );

		// mie stuff
		// K coefficient for the primaries
		const float v = 4.0;
		const vec3 K = vec3( 0.686, 0.678, 0.666 );
		// MieConst = pi * pow( ( 2.0 * pi ) / lambda, vec3( v - 2.0 ) ) * K
		const vec3 MieConst = vec3( 1.8399918514433978E14, 2.7798023919660528E14, 4.0790479543861094E14 );

		// earth shadow hack
		// cutoffAngle = pi / 1.95;
		const float cutoffAngle = 1.6110731556870734;
		const float steepness = 1.5;
		const float EE = 1000.0;

		float sunIntensity( float zenithAngleCos ) {
			zenithAngleCos = clamp( zenithAngleCos, -1.0, 1.0 );
			return EE * max( 0.0, 1.0 - pow( e, -( ( cutoffAngle - acos( zenithAngleCos ) ) / steepness ) ) );
		}

		vec3 totalMie( float T ) {
			float c = ( 0.2 * T ) * 10E-18;
			return 0.434 * c * MieConst;
		}

		void main() {

			vec4 worldPosition = modelMatrix * vec4( position, 1.0 );
			vWorldPosition = worldPosition.xyz;

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
			gl_Position.z = gl_Position.w; // set z to camera.far

			vSunDirection = normalize( sunPosition );

			vSunE = sunIntensity( dot( vSunDirection, up ) );

			vSunfade = 1.0 - clamp( 1.0 - exp( ( sunPosition.y / 450000.0 ) ), 0.0, 1.0 );

			float rayleighCoefficient = rayleigh - ( 1.0 * ( 1.0 - vSunfade ) );

			// extinction (absorbtion + out scattering)
			// rayleigh coefficients
			vBetaR = totalRayleigh * rayleighCoefficient;

			// mie coefficients
			vBetaM = totalMie( turbidity ) * mieCoefficient;

		}`,
		fragmentShader: /* glsl */`
		varying vec3 vWorldPosition;
		varying vec3 vSunDirection;
		varying float vSunfade;
		varying vec3 vBetaR;
		varying vec3 vBetaM;
		varying float vSunE;

		uniform float mieDirectionalG;
		uniform vec3 up;

		const vec3 cameraPos = vec3( 0.0, 0.0, 0.0 );

		// constants for atmospheric scattering
		const float pi = 3.141592653589793238462643383279502884197169;

		const float n = 1.0003; // refractive index of air
		const float N = 2.545E25; // number of molecules per unit volume for air at 288.15K and 1013mb (sea level -45 celsius)

		// optical length at zenith for molecules
		const float rayleighZenithLength = 8.4E3;
		const float mieZenithLength = 1.25E3;
		// 66 arc seconds -> degrees, and the cosine of that
		const float sunAngularDiameterCos = 0.999956676946448443553574619906976478926848692873900859324;

		// 3.0 / ( 16.0 * pi )
		const float THREE_OVER_SIXTEENPI = 0.05968310365946075;
		// 1.0 / ( 4.0 * pi )
		const float ONE_OVER_FOURPI = 0.07957747154594767;

		float rayleighPhase( float cosTheta ) {
			return THREE_OVER_SIXTEENPI * ( 1.0 + pow( cosTheta, 2.0 ) );
		}

		float hgPhase( float cosTheta, float g ) {
			float g2 = pow( g, 2.0 );
			float inverse = 1.0 / pow( 1.0 - 2.0 * g * cosTheta + g2, 1.5 );
			return ONE_OVER_FOURPI * ( ( 1.0 - g2 ) * inverse );
		}

		void main() {

			vec3 direction = normalize( vWorldPosition - cameraPos );

			// optical length
			// cutoff angle at 90 to avoid singularity in next formula.
			float zenithAngle = acos( max( 0.0, dot( up, direction ) ) );
			float inverse = 1.0 / ( cos( zenithAngle ) + 0.15 * pow( 93.885 - ( ( zenithAngle * 180.0 ) / pi ), -1.253 ) );
			float sR = rayleighZenithLength * inverse;
			float sM = mieZenithLength * inverse;

			// combined extinction factor
			vec3 Fex = exp( -( vBetaR * sR + vBetaM * sM ) );

			// in scattering
			float cosTheta = dot( direction, vSunDirection );

			float rPhase = rayleighPhase( cosTheta * 0.5 + 0.5 );
			vec3 betaRTheta = vBetaR * rPhase;

			float mPhase = hgPhase( cosTheta, mieDirectionalG );
			vec3 betaMTheta = vBetaM * mPhase;

			vec3 Lin = pow( vSunE * ( ( betaRTheta + betaMTheta ) / ( vBetaR + vBetaM ) ) * ( 1.0 - Fex ), vec3( 1.5 ) );
			Lin *= mix( vec3( 1.0 ), pow( vSunE * ( ( betaRTheta + betaMTheta ) / ( vBetaR + vBetaM ) ) * Fex, vec3( 1.0 / 2.0 ) ), clamp( pow( 1.0 - dot( up, vSunDirection ), 5.0 ), 0.0, 1.0 ) );

			// nightsky
			float theta = acos( direction.y ); // elevation --> y-axis, [-pi/2, pi/2]
			float phi = atan( direction.z, direction.x ); // azimuth --> x-axis [-pi/2, pi/2]
			vec2 uv = vec2( phi, theta ) / vec2( 2.0 * pi, pi ) + vec2( 0.5, 0.0 );
			vec3 L0 = vec3( 0.1 ) * Fex;

			// composition + solar disc
			float sundisk = smoothstep( sunAngularDiameterCos, sunAngularDiameterCos + 0.00002, cosTheta );
			L0 += ( vSunE * 19000.0 * Fex ) * sundisk;

			vec3 texColor = ( Lin + L0 ) * 0.04 + vec3( 0.0, 0.0003, 0.00075 );

			vec3 retColor = pow( texColor, vec3( 1.0 / ( 1.2 + ( 1.2 * vSunfade ) ) ) );

			gl_FragColor = vec4( retColor, 1.0 );

			#include <tonemapping_fragment>
			#include <encodings_fragment>

		}`
	};

	THREE.Sky = Sky;

} )();


/* =====================================================================
   env.js — 3D sahna atrofi: osmon, tog'lar, bulutlar, qo'shni uylar,
   ko'cha hayoti (mashina, odamlar, chiroq ustunlari) va kun vaqti.
   Bog'liqliklar: THREE. Global: window.HovliEnv
   ===================================================================== */
(function () {
  'use strict';

  function mat(color, opts) {
    var o = { color: color, roughness: 0.85 };
    if (opts) Object.keys(opts).forEach(function (k) { o[k] = opts[k]; });
    return new THREE.MeshStandardMaterial(o);
  }
  // Atrof uchun umumiy materiallar (bir marta yaratiladi)
  var E = null;
  function materials() {
    if (E) return E;
    var rural=window.HovliRural;
    E = {
      hill: mat(0x8fa56b, { flatShading: true, roughness: 1 }),
      hillFar: mat(0xa9b7a4, { flatShading: true, roughness: 1 }),
      snow: mat(0xf3f5f7, { flatShading: true, roughness: 1 }),
      cloud: mat(0xffffff, { roughness: 1, emissive: 0xffffff, emissiveIntensity: 0.15 }),
      wallA: mat(0xd8c3a0), wallB: mat(0xb9714f), wallC: mat(0xe7dcc8), wallD: mat(0xc9a46a),
      roofA: mat(0x7a1f22, { roughness: 0.6 }), roofB: mat(0x8aa3b8, { roughness: 0.8 }), roofC: mat(0x2f6b3a, { roughness: 0.6 }),
      fence: mat(0xa89c88, { roughness: 1 }),
      win: mat(0x6f9fc0, { roughness: 0.2, metalness: 0.4, emissive: 0x000000 }),
      carBody: [mat(0xf2f2f2, { roughness: 0.3, metalness: 0.5 }), mat(0x1f3e73, { roughness: 0.3, metalness: 0.5 }), mat(0x8a1c1c, { roughness: 0.3, metalness: 0.5 })],
      carGlass: mat(0x253540, { roughness: 0.1, metalness: 0.6 }),
      tyre: mat(0x1b1b1b, { roughness: 0.9 }),
      lamp: mat(0x3a3f44, { roughness: 0.5, metalness: 0.6 }),
      bulb: mat(0xfff3d0, { emissive: 0x000000, roughness: 0.3 }),
      skin: mat(0xd6a77a), shirt: [mat(0x2d6cb5), mat(0xb23a48), mat(0x3f8f5a), mat(0xe0b03a)], pants: mat(0x33384a),
      trunk: mat(0x6b4a2b), leaf: mat(0x4f8a3a, { flatShading: true }), leafB: mat(0x3d7a32, { flatShading: true }),
      bird: mat(0x2b2b2b),
      wallE: mat(0xe9d28c), roofD: mat(0x5b3a24, { roughness: 0.6 }), fenceB: mat(0xc9b28a, { roughness: 1 }),
      gateA: mat(0x2c4a3e, { roughness: 0.5, metalness: 0.5 }), gateB: mat(0x6b3f1f, { roughness: 0.7 }), gateC: mat(0x1f2f4a, { roughness: 0.5, metalness: 0.5 }),
      plinth: mat(0x9aa0a3), door: mat(0x7a4a24, { roughness: 0.7 }), chimney: mat(0x8a5a40),
      vine: mat(0x5d9a3c, { flatShading: true }), wood: mat(0x9a6a3a), textile: mat(0xb23a48), tandir: mat(0xc9a27a),
      bed: mat(0x6b4f35, { roughness: 1 }), leafC: mat(0x6aa84a, { flatShading: true }), paver: mat(0xb9b2a6),
      asphalt: mat(0x55585c, { roughness: 0.95 }), sidewalk: mat(0xc4c0b8), mark: mat(0xf2f2f2),
      smoke: mat(0xdedede, { transparent: true, opacity: 0.55, roughness: 1, depthWrite: false }),
      dopp: mat(0x1a1a1a), cowM: mat(0x7a5236), cowSpot: mat(0xf0ece4),
      atlas: [mat(0xc2185b, { roughness: 0.5 }), mat(0x6a1b9a, { roughness: 0.5 }), mat(0x00838f, { roughness: 0.5 }), mat(0xe65100, { roughness: 0.5 })],
      romol: [mat(0xf5f5f5), mat(0xfbc02d), mat(0xd81b60), mat(0x1e88e5)],
      chapan: mat(0x253a6e, { roughness: 0.7 }), beard: mat(0xe8e8e8), hair: mat(0x2a1d14),
      cowB: mat(0x2b2522), cowR: mat(0xa0522d), udder: mat(0xe8a5a0), horn: mat(0xe6dcc5),
      wool: mat(0xefe6d2, { flatShading: true, roughness: 1 }), woolDark: mat(0x8a7560, { flatShading: true, roughness: 1 }), sheepFace: mat(0x3a2e28),
      henW: mat(0xf5f2ea), henB: mat(0xa0522d), comb: mat(0xd32f2f), beak: mat(0xf2b134),
      dog: mat(0xc49a6c), dogDark: mat(0x5a3d26), donkey: mat(0x8b8580),
      melon: mat(0xe6c35c, { roughness: 0.6 }), wmelon: mat(0x2f6b2f, { roughness: 0.5 }),
      carCols: [mat(0xf4f4f4, { roughness: 0.25, metalness: 0.4 }), mat(0xc0c4c8, { roughness: 0.25, metalness: 0.6 }), mat(0xf4f4f4, { roughness: 0.25, metalness: 0.4 }), mat(0x1c1c1c, { roughness: 0.25, metalness: 0.5 }), mat(0x7a1c24, { roughness: 0.25, metalness: 0.5 }), mat(0x1f3e73, { roughness: 0.25, metalness: 0.5 })],
      bumper: mat(0x2a2a2a, { roughness: 0.6 }), hub: mat(0xb8bcc0, { metalness: 0.7, roughness: 0.3 }), tail: mat(0xb71c1c, { emissive: 0x000000 })
    };
    if(rural){
      E.asphalt=rural.material('asphalt',0xddd2c6,3.2,.010);
      E.fence=rural.material('clay',0xb5a48c,3.6,.033);
      E.fenceB=rural.material('clay',0xc5b59d,3.6,.025);
      E.loysuvoq=[0xfbf8ee,0xeeeeea,0xfff6e4,0xf6f4e8,0xebe8df].map(function(t){return rural.material('clay',t,3.1,.032);});
      E.roofB=rural.material('roof',0x9d9994,3.5,.026);
      E.roofC=rural.material('roof',0xa6a395,3.5,.019);
      E.leaf.flatShading=false; E.leafB.flatShading=false;
      E.leaf.color.setHex(0x668340); E.leafB.color.setHex(0x435b32); E.leafC.color.setHex(0x94b85a);
      E.mark.color.setHex(0xdedbd5);
    }
    return E;
  }

  function bx(w, h, d, m, x, y, z, cast) {
    var geo = new THREE.BoxGeometry(w,h,d);
    if(m.userData.ruralPeriod && window.HovliRural) HovliRural.boxUV(geo,m.userData.ruralPeriod);
    var o = new THREE.Mesh(geo,m);
    o.position.set(x, y, z);
    o.castShadow = !!cast; o.receiveShadow = true;
    return o;
  }

  /* ---------------- Osmon (gradient gumbaz) ---------------- */
  var skyMat = null;
  function buildSky() {
    if (skyMat) skyMat.dispose();
    skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(0x5d9fd6) }, bottom: { value: new THREE.Color(0xdcecf3) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(vP.y * 1.6 + 0.05, 0.0, 1.0); gl_FragColor = vec4(mix(bottom, top, pow(h, 0.75)), 1.0); }'
    });
    var sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 12), skyMat);
    sky.name = 'sky';
    sky.renderOrder = -1;
    return sky;
  }

  /* ---------------- Tog'lar va tepaliklar ---------------- */
  function buildHills(R) {
    var e = materials(), g = new THREE.Group();
    var seed = 7;
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    for (var i=0;i<30;i++) {
      var a=i/30*Math.PI*2+rnd()*.10, far=i%2===0;
      var r=R*(far?2.35:1.75)+rnd()*42,h=(far?24:16)+rnd()*(far?26:15),rad=far?130:94;
      var land=new THREE.SphereGeometry(1,24,13,0,Math.PI*2,0,Math.PI/2), p=land.attributes.position;
      var phase=rnd()*6.28;
      for(var j=0;j<p.count;j++){
        var y0=p.getY(j);
        var wobble=1+Math.sin(p.getX(j)*6+phase)*.14+Math.cos(p.getZ(j)*8-phase)*.12;
        p.setXYZ(j,p.getX(j)*rad,y0*h*wobble,p.getZ(j)*rad*.66);
      }
      var no=land.attributes.normal;
      for(var k=0;k<p.count;k++){
        var norm=new THREE.Vector3(p.getX(k)/(rad*rad),p.getY(k)/(h*h),p.getZ(k)/(rad*rad*.44)).normalize();
        no.setXYZ(k,norm.x,norm.y,norm.z);
      }
      var m=new THREE.Mesh(land,far?e.hillFar:e.hill);m.position.set(Math.cos(a)*r,-1,Math.sin(a)*r);m.rotation.y=a;
      g.add(m);
    }
    return g;
  }

  /* ---------------- Bulutlar va qushlar ---------------- */
  function buildClouds(R) {
    var e = materials(), g = new THREE.Group();
    g.name = 'clouds';
    var geo = new THREE.IcosahedronGeometry(1, 1);
    for (var i = 0; i < 9; i++) {
      var c = new THREE.Group();
      var n = 4 + (i % 3);
      for (var k = 0; k < n; k++) {
        var p = new THREE.Mesh(geo, e.cloud);
        var s = 5 + ((i * 7 + k * 3) % 5);
        p.scale.set(s * 1.4, s * 0.8, s);
        p.position.set(k * 6 - n * 3, (k % 2) * 2, ((k * 5) % 3) * 3);
        c.add(p);
      }
      var a = i / 9 * Math.PI * 2;
      c.position.set(Math.cos(a) * R * (0.5 + (i % 3) * 0.25), 70 + (i % 4) * 12, Math.sin(a) * R * (0.5 + (i % 2) * 0.3));
      c.userData.speed = 1.2 + (i % 3) * 0.6;
      g.add(c);
    }
    return g;
  }
  // Yengil, uslublashtirilgan qarg‘alar. Tana +X tomonga qaraydi.
  function buildBirds(L) {
    var e = materials(), g = new THREE.Group();
    g.name = 'birds';
    var f = new THREE.MeshBasicMaterial({ color: 0x20252b, side: THREE.DoubleSide });
    function feather(points) {
      var shape = new THREE.Shape();
      points.forEach(function (p, i) { if (i) shape.lineTo(p[0], p[1]); else shape.moveTo(p[0], p[1]); });
      shape.closePath();
      var geo = new THREE.ShapeGeometry(shape);
      geo.rotateX(-Math.PI / 2);
      return geo;
    }
    var wing = feather([[0.24,0],[0.35,0.38],[0.08,1.04],[-0.12,0.95],[-0.22,1.04],[-0.27,0.86],[-0.38,0.89],[-0.34,0.48],[-0.18,0]]);
    var tail = feather([[-0.28,-0.09],[-0.66,-0.27],[-0.73,0],[-0.66,0.27],[-0.28,0.09]]);
    for (var i = 0; i < 4; i++) {
      var b = new THREE.Group(); b.name = 'Qarg‘a';
      var wl = new THREE.Group(), wr = new THREE.Group();
      wl.add(new THREE.Mesh(wing, f));
      var mirror = new THREE.Mesh(wing, f); mirror.scale.z = -1; wr.add(mirror);
      var body = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 5), e.bird);
      body.scale.set(0.40, 0.17, 0.16);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 5), e.bird);
      head.position.set(0.29,0.09,0);
      var beak = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.20, 4), f);
      beak.rotation.z = -Math.PI/2; beak.position.set(0.46, 0.06, 0);
      b.add(wl, wr, body, head, beak, new THREE.Mesh(tail, f));
      b.userData = { wl: wl, wr: wr, phase: i * 0.19, r: 20 + i * 1.6, h: 12.5 + i * 0.7, z: L.D / 2 - 2 };
      g.add(b);
    }
    return g;
  }

  /* ---------------- Qo'shni uylar ---------------- */
  function neighborHouse(e, x, z, w, d, facing, idx) {
    var g = new THREE.Group();
    var walls = [e.wallA, e.wallB, e.wallC, e.wallD][idx % 4];
    var roofM = [e.roofA, e.roofB, e.roofC][idx % 3];
    var H = 3.2;
    g.add(bx(w, H, d, walls, 0, H / 2, 0, true));
    var roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.74, 2.2, 4, 1), roofM);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
    roof.position.y = H + 1.1;
    roof.castShadow = true;
    g.add(roof);
    // derazalar (fasad tomonda)
    var nW = Math.max(2, Math.floor(w / 3));
    for (var i = 0; i < nW; i++) {
      var wx = -w / 2 + (w / (nW + 1)) * (i + 1);
      g.add(bx(1.1, 1.3, 0.08, e.win, wx, 1.7, d / 2 + 0.03));
    }
    g.position.set(x, 0, z);
    g.rotation.y = facing;
    return g;
  }
  function neighborFence(e, x0, z0, x1, z1) {
    var len = Math.hypot(x1 - x0, z1 - z0);
    var m = bx(len, 2.0, 0.25, e.fence, (x0 + x1) / 2, 1.0, (z0 + z1) / 2, false);
    m.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    return m;
  }
  function tree(e, x, z, s, alt) {
    var g = new THREE.Group();
    var t = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * s, 0.18 * s, 1.8 * s, 6), e.trunk);
    t.position.y = 0.9 * s; g.add(t);
    var f = new THREE.Mesh(new THREE.IcosahedronGeometry(1.3 * s, 0), alt ? e.leafB : e.leaf);
    f.position.y = 2.6 * s; f.castShadow = true; g.add(f);
    g.position.set(x, 0, z);
    return g;
  }
  function buildNeighbors(L) {
    var e = materials(), g = new THREE.Group();
    g.name = 'neighbors';
    var W = L.W, D = L.D, zs = D / 2;
    // chap va o'ng qo'shnilar (bir xil chuqurlikdagi hovlilar)
    [-1, 1].forEach(function (side, si) {
      var nw = 18;
      var cx = side * (W / 2 + nw / 2);
      g.add(neighborFence(e, side * (W / 2 + nw), zs, side * (W / 2 + nw), -D / 2));
      g.add(neighborFence(e, side * (W / 2), -D / 2, side * (W / 2 + nw), -D / 2));
      g.add(neighborFence(e, side * (W / 2 + 0.3), zs, side * (W / 2 + nw * 0.62), zs));
      g.add(neighborHouse(e, cx, zs - 4.5 - 4, 13, 7.5, 0, si * 2 + 1));
      g.add(tree(e, cx + side * 3, -D / 4, 1.1, si));
      g.add(tree(e, cx - side * 4, -D / 2 + 4, 0.95, !si));
      // keyingi qator
      g.add(neighborHouse(e, side * (W / 2 + nw + 10), zs - 8, 12, 8, 0, si + 2));
    });
    // ko'chaning narigi tomoni
    var zf = zs + 12.5;
    var span = W + 70;
    for (var x = -span / 2 + 8, i = 0; x < span / 2; x += 17, i++) {
      g.add(neighborHouse(e, x, zf + 6.5, 12, 7, Math.PI, i));
      g.add(neighborFence(e, x - 8.5, zf, x + 8.5, zf));
      if (i % 2 === 0) g.add(tree(e, x + 7, zf + 1.5, 0.9, i % 3 === 0));
    }
    // orqa tomondagi qo'shnilar
    for (var xb = -W / 2 - 10, j = 0; xb < W / 2 + 12; xb += 16, j++) {
      g.add(neighborHouse(e, xb, -D / 2 - 9, 11, 7, Math.PI, j + 1));
    }
    return g;
  }

  /* ---------------- Ko'cha hayoti ---------------- */
  function car(e, x, z, rotY, ci) {
    var c2 = localCar(e, ci % 3 === 1 ? 'Damas' : 'Gentra', ci);
    c2.position.set(x, 0, z); c2.rotation.y = rotY;
    return c2;
  }
  function carOld(e, x, z, rotY, ci) {
    var g = new THREE.Group();
    var body = e.carBody[ci % e.carBody.length];
    g.add(bx(4.2, 0.75, 1.8, body, 0, 0.65, 0, true));
    g.add(bx(2.3, 0.6, 1.62, e.carGlass, -0.2, 1.3, 0, true));
    g.add(bx(2.2, 0.08, 1.66, body, -0.2, 1.62, 0, false));
    [[-1.35, 0.9], [1.35, 0.9], [-1.35, -0.9], [1.35, -0.9]].forEach(function (p) {
      var w = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 12), e.tyre);
      w.rotation.x = Math.PI / 2;
      w.position.set(p[0], 0.36, p[1]);
      g.add(w);
    });
    // faralar
    g.add(bx(0.06, 0.16, 0.4, e.bulb, 2.11, 0.75, 0.6), bx(0.06, 0.16, 0.4, e.bulb, 2.11, 0.75, -0.6));
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    return g;
  }
  function person(e, x, z, rotY, si) {
    var hm = human(e, { i: si, female: si % 2 === 1, elder: si % 4 === 2 });
    hm.position.set(x, 0, z); hm.rotation.y = rotY;
    return hm;
  }
  function personOld(e, x, z, rotY, si) {
    var g = new THREE.Group();
    var legs = bx(0.34, 0.85, 0.22, e.pants, 0, 0.43, 0, true);
    var body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.72, 8), e.shirt[si % e.shirt.length]);
    body.position.y = 1.22; body.castShadow = true;
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), e.skin);
    head.position.y = 1.73; head.castShadow = true;
    g.add(legs, body, head);
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    return g;
  }
  function lampPost(e, x, z) {
    var g = new THREE.Group();
    var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 6, 8), e.lamp);
    pole.position.y = 3; g.add(pole);
    g.add(bx(1.2, 0.08, 0.12, e.lamp, -0.55, 5.95, 0));
    var bulb = bx(0.5, 0.12, 0.28, e.bulb, -1.05, 5.86, 0);
    g.add(bulb);
    g.position.set(x, 0, z);
    return g;
  }
  function buildStreetLife(L) {
    var e = materials(), g = new THREE.Group();
    g.name = 'streetLife';
    var W = L.W, D = L.D, z = D / 2 + 0.1;
    var gate = L.gate;
    // ko'chadagi mashinalar
    var cars = [];
    var c1 = car(e, -W / 2 - 3, z + 4.0, 0, 0); g.add(c1); cars.push(c1);
    var moving = car(e, 10, z + 7.3, Math.PI, 1); moving.userData.moving = true; g.add(moving); cars.push(moving);
    // darvoza oldida odamlar
    g.add(person(e, gate.x + 1.6, z + 1.0, -0.6, 0));
    g.add(person(e, gate.x + 2.3, z + 1.3, -2.4, 1));
    g.add(person(e, -W / 2 + 3, z + 10.2, 1.4, 2));
    // hovli ichida
    var h = L.items.house;
    if (h) {
      var px = h.rot ? h.ax1 + 1.2 : h.x - h.w * 0.2;
      var pz = h.rot ? h.z - 1 : h.ayvonZ0 - 1.3;
      g.add(person(e, px, pz, 0.3, 3));
    }
    // chiroq ustunlari
    var lamps = [];
    for (var lx = -W / 2 - 8; lx < W / 2 + 12; lx += 14) {
      if (Math.abs(lx - gate.x) < 2.5 || (gate.kalitkaX != null && Math.abs(lx - gate.kalitkaX) < 2)) continue;
      var lp = lampPost(e, lx, z + 2.0);
      g.add(lp); lamps.push(lp);
    }
    g.userData = { moving: moving, span: W + 60, z: z + 7.3 };
    return g;
  }

  /* ---------------- Kun vaqti ---------------- */
  var TIMES = [
    { key: 'kun', icon: '☀️', name: 'Kunduz', top: 0x739db3, bottom: 0xe5dbc8, sun: 0xffe1b8, sunI: 1.05, hemi: 0.58, amb: 0.12, fog: 0xdad3c0, el: 0.64, az: 0.42, night: 0 },
    { key: 'kech', icon: '🌇', name: 'Kechqurun', top: 0x667c9e, bottom: 0xf5c895, sun: 0xffca8e, sunI: 0.95, hemi: 0.47, amb: 0.11, fog: 0xd6baa5, el: 0.29, az: -0.9, night: 0.35 },
    { key: 'tun', icon: '🌙', name: 'Tun', top: 0x0b1530, bottom: 0x22345a, sun: 0x9fb4ff, sunI: 0.22, hemi: 0.16, amb: 0.08, fog: 0x1d2b4a, el: 0.9, az: 2.2, night: 1 },
    { key: 'tong', icon: '🌅', name: 'Tong', top: 0x6aa7d8, bottom: 0xf9d9b8, sun: 0xffd9a8, sunI: 0.8, hemi: 0.5, amb: 0.1, fog: 0xf0dcc8, el: 0.35, az: 2.4, night: 0.15 }
  ];

  /**
   * Kun vaqtini qo'llaydi.
   * ctx: { scene, sun, hemi, amb, M (uy materiallari), env (build natijasi), S (hovli o'lchami) }
   */
  function applyTime(ctx, idx) {
    var t = TIMES[idx % TIMES.length];
    if (skyMat) { skyMat.uniforms.top.value.setHex(t.top); skyMat.uniforms.bottom.value.setHex(t.bottom); }
    if (ctx.scene.fog) ctx.scene.fog.color.setHex(t.fog);
    ctx.scene.background = new THREE.Color(t.bottom);
    ctx.sun.color.setHex(t.sun); ctx.sun.intensity = t.sunI;
    ctx.hemi.intensity = t.hemi;
    if (ctx.amb) ctx.amb.intensity = t.amb;
    var S = ctx.S || 30;
    var r = S * 1.4 + 30;
    ctx.sun.position.set(Math.cos(t.az) * r * Math.cos(t.el * 0.9), Math.sin(t.el) * r + 8, Math.sin(t.az) * r * Math.cos(t.el * 0.9) + S * 0.3);
    // tungi chiroqlar: derazalar, chiroq ustunlari, mashina faralari
    var e = materials();
    var glow = t.night;
    e.bulb.emissive.setHex(glow > 0.3 ? 0xffd68a : 0x000000);
    e.bulb.emissiveIntensity = glow > 0.3 ? 1.6 : 0;
    e.win.emissive.setHex(glow > 0.3 ? 0xffc46b : 0x000000);
    e.tail.emissive.setHex(glow > 0.3 ? 0xff2020 : 0x000000); e.tail.emissiveIntensity = glow;
    e.win.emissiveIntensity = glow * 0.8;
    e.cloud.color.setHex(glow > 0.6 ? 0x5a6680 : (glow > 0.2 ? 0xffd2b0 : 0xffffff));
    e.cloud.emissiveIntensity = glow > 0.6 ? 0.02 : 0.15;
    if (ctx.M && ctx.M.glass) {
      ctx.M.glass.emissive.setHex(glow > 0.3 ? 0xffc46b : 0x000000);
      ctx.M.glass.emissiveIntensity = glow * 0.9;
    }
    var localLights = ctx.env && (ctx.env.lights || (ctx.env.userData && ctx.env.userData.lights));
    if (localLights) localLights.forEach(function (l) { l.visible = glow > 0.3; l.intensity = glow * (l.userData.nightPower || 1.4); });
    return t;
  }

  /* ==================================================================
     JONLI MAVJUDOTLAR (Blender uslubidagi low-poly): odamlar, sigir, qo'y,
     tovuq, it, eshak arava, mashinalar. Hammasi harakatlanadi.
  ================================================================== */
  var GC = {};
  function G(key, fn) { return GC[key] || (GC[key] = fn()); }
  function M2(geo, m, x, y, z, cast) {
    var o = new THREE.Mesh(geo, m);
    o.position.set(x || 0, y || 0, z || 0);
    o.castShadow = cast !== false; o.receiveShadow = false;
    return o;
  }
  function sphereG(key, r, sx, sy, sz, ws, hs) {
    return G(key, function () { var s = new THREE.SphereGeometry(r, ws || 12, hs || 9); s.scale(sx, sy, sz); return s; });
  }
  function limb(geo, m, x, y, z, len) {
    var p = new THREE.Group();
    p.position.set(x, y, z);
    p.add(M2(geo, m, 0, -len / 2, 0));
    return p;
  }

  /* ---- Odamlar ---- */
  /* ---- Odam yuzi: ko'z, qorachiq, qosh, burun, lab, quloq, mo'ylov ---- */
  var FACE_M = null;
  function faceMats(e) {
    if (FACE_M) return FACE_M;
    FACE_M = {
      skins: [0xd6a77a, 0xc8936a, 0xe0b48c, 0xb98560].map(function (c) { return mat(c, { roughness: 0.65 }); }),
      white: mat(0xf7f3ee, { roughness: 0.3 }),
      iris: mat(0x3b2716, { roughness: 0.25 }),
      brow: mat(0x24170e, { roughness: 0.9 }),
      lip: mat(0xa4554a, { roughness: 0.5 }),
      blush: mat(0xd88f7a, { roughness: 0.7 })
    };
    return FACE_M;
  }
  function makeFace(e, fm, skin, o, i) {
    var f = new THREE.Group(); f.position.set(0, 1.75, 0);
    var eyeG = G('eyeW', function () { var g = new THREE.SphereGeometry(0.024, 10, 8); g.scale(1.15, 0.8, 0.6); return g; });
    var irisG = G('iris', function () { return new THREE.SphereGeometry(0.0135, 8, 6); });
    [-1, 1].forEach(function (sd) {
      var ex = sd * 0.047, ey = 0.025, ez = 0.118;
      f.add(M2(eyeG, fm.white, ex, ey, ez, false));
      f.add(M2(irisG, fm.iris, ex, ey, ez + 0.011, false));
      var br = M2(G('brow', function () { return new THREE.BoxGeometry(0.05, 0.009, 0.012); }), o.elder ? e.beard : fm.brow, ex, ey + 0.032, ez + 0.006, false);
      br.rotation.z = sd * -0.12; f.add(br);
      f.add(M2(G('hfEar', function () { var g = new THREE.SphereGeometry(0.026, 8, 6); g.scale(0.35, 1, 0.75); return g; }), skin, sd * 0.128, 0.005, -0.005, false));
      if (o.female) f.add(M2(G('cheek', function () { var g = new THREE.SphereGeometry(0.02, 8, 6); g.scale(1, 0.7, 0.3); return g; }), fm.blush, sd * 0.07, -0.025, 0.105, false));
    });
    var nose = M2(G('nose', function () { var g = new THREE.ConeGeometry(0.018, 0.05, 8); g.rotateX(Math.PI / 2 + 0.35); return g; }), skin, 0, -0.008, 0.138, false);
    f.add(nose);
    f.add(M2(G('lips', function () { var g = new THREE.SphereGeometry(0.026, 10, 6); g.scale(1, 0.32, 0.45); return g; }), fm.lip, 0, -0.06, 0.118, false));
    if (!o.female && !o.kid && !o.elder && i % 2 === 0) {
      f.add(M2(G('mustache', function () { var g = new THREE.SphereGeometry(0.03, 10, 6); g.scale(1.25, 0.3, 0.45); return g; }), fm.brow, 0, -0.04, 0.124, false));
    }
    return f;
  }

  /* ==== Tabiiy 3D odam (v2): silliq tana, kiyim turlari, yuz; har odam 5 ta draw call ==== */
  var HM = null;
  function humMat() {
    if (!HM) HM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 });
    return HM;
  }
  var _hc = new THREE.Color(), _hm = new THREE.Matrix4(), _hq = new THREE.Quaternion(), _he = new THREE.Euler(), _hv = new THREE.Vector3(), _hs = new THREE.Vector3();
  function P(list, geo, color, x, y, z, rx, ry, rz, sx, sy, sz) {
    _he.set(rx || 0, ry || 0, rz || 0); _hq.setFromEuler(_he);
    _hv.set(x || 0, y || 0, z || 0); _hs.set(sx || 1, sy || sx || 1, sz || sx || 1);
    list.push([geo, color, _hm.compose(_hv, _hq, _hs).clone()]);
  }
  function mergeParts(list) {
    var n = 0, i;
    var gs = list.map(function (p) { var g = p[0].index ? p[0].toNonIndexed() : p[0]; n += g.attributes.position.count; return g; });
    var pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), o = 0;
    var v = new THREE.Vector3(), nn = new THREE.Vector3(), nm = new THREE.Matrix3();
    list.forEach(function (p, k) {
      var g = gs[k], P_ = g.attributes.position, N_ = g.attributes.normal, m = p[2];
      nm.getNormalMatrix(m); _hc.setHex(p[1]);
      for (i = 0; i < P_.count; i++) {
        v.fromBufferAttribute(P_, i).applyMatrix4(m); nn.fromBufferAttribute(N_, i).applyMatrix3(nm).normalize();
        pos[o] = v.x; pos[o + 1] = v.y; pos[o + 2] = v.z; nor[o] = nn.x; nor[o + 1] = nn.y; nor[o + 2] = nn.z;
        col[o] = _hc.r; col[o + 1] = _hc.g; col[o + 2] = _hc.b; o += 3;
      }
    });
    var out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.computeBoundingSphere();
    return out;
  }
  // umumiy geometriyalar (bir marta)
  var HG = null;
  function hg() {
    if (HG) return HG;
    function lathe(pts, seg, ps, pl) { return new THREE.LatheGeometry(pts.map(function (p) { return new THREE.Vector2(p[0], p[1]); }), seg || 12, ps || 0, pl || Math.PI * 2); }
    HG = {
      head: new THREE.SphereGeometry(1, 14, 10), sph: new THREE.SphereGeometry(1, 9, 6), sphLo: new THREE.SphereGeometry(1, 6, 4),
      cap: function (r, l) { var k = r + '_' + l; return HG['c' + k] || (HG['c' + k] = new THREE.CapsuleGeometry(r, l, 2, 7)); },
      torsoM: lathe([[0.001, 0.9], [0.15, 0.91], [0.158, 1.0], [0.15, 1.1], [0.165, 1.24], [0.19, 1.37], [0.175, 1.44], [0.09, 1.49], [0.001, 1.5]]),
      torsoF: lathe([[0.001, 0.9], [0.16, 0.91], [0.165, 0.98], [0.125, 1.1], [0.15, 1.24], [0.16, 1.33], [0.16, 1.41], [0.085, 1.47], [0.001, 1.48]]),
      jacket: lathe([[0.168, 0.82], [0.168, 1.0], [0.16, 1.1], [0.176, 1.24], [0.2, 1.37], [0.185, 1.45], [0.1, 1.5]], 12, 0.42, Math.PI * 2 - 0.84),
      coat: lathe([[0.25, 0.32], [0.215, 0.7], [0.18, 1.0], [0.17, 1.1], [0.182, 1.24], [0.205, 1.37], [0.19, 1.45], [0.1, 1.5]], 12, 0.36, Math.PI * 2 - 0.72),
      chapan: lathe([[0.3, 0.3], [0.25, 0.7], [0.2, 1.0], [0.18, 1.1], [0.19, 1.24], [0.21, 1.37], [0.19, 1.45], [0.1, 1.5]], 12, 0.2, Math.PI * 2 - 0.4),
      dress: lathe([[0.34, 0.3], [0.27, 0.6], [0.19, 0.9], [0.13, 1.08]], 12),
      hips: lathe([[0.001, 0.8], [0.155, 0.82], [0.16, 0.92], [0.15, 1.0], [0.001, 1.0]]),
      cyl: new THREE.CylinderGeometry(1, 1, 1, 16), torus: function (a) { return HG['t' + a] || (HG['t' + a] = new THREE.TorusGeometry(1, 0.2, 3, 8, a)); },
      box: new THREE.BoxGeometry(1, 1, 1)
    };
    return HG;
  }
  var SKINS = [0xe2b48f, 0xd29d76, 0xeac3a1, 0xc08560];
  var HAIRC = [0x1d140e, 0x3a2516, 0x5a3a22, 0x15110e];
  function outfit(o, i) {
    var r = i % 4;
    if (o.kid) return { top: [0xf2c14e, 0x4fa3e0, 0xe86a5c, 0x6cc070][r], bottom: 0x2f4a78, long: false, hair: 'short', shoe: 0xffffff };
    if (o.elder) return { chapan: [0x253a6e, 0x2d5a3c, 0x5b2a2a, 0x3a3a52][r], top: 0xf1eee6, bottom: 0x2b2b2b, long: true, hair: 'none', hat: 'doppi', beard: true, shoe: 0x1b1b1b };
    if (o.female) return [
      { top: 0xf1f1ef, bottom: 0x5a2be0, long: false, hair: 'wavy', shoe: 0xf5f5f5, earring: true },
      { top: 0xffffff, sleeve: 0xf2c230, bottom: 0x5b8fd6, long: false, hair: 'long', hairC: 0x4a2c1a, shoe: 0x6a6f80 },
      { top: 0x9d98c6, bottom: 0x5d5d62, long: false, hair: 'bob', hairC: 0x8a5a36, belt: 0x6b4a2e, shoe: 0x5a3a24 },
      { top: 0xffffff, jacket: 0x4f6aa8, bottom: 0x3a2620, long: true, hair: 'long', hairC: 0x5a3a22, shoe: 0x2a1d18 },
      { dress: [0xc2185b, 0x6a1b9a, 0x00838f, 0xe65100][(i >> 2) % 4], top: 0xc2185b, long: true, hair: 'romol', romol: [0xf5f5f5, 0xfbc02d, 0xd81b60, 0x1e88e5][(i >> 1) % 4], shoe: 0x2a1d18 }
    ][i % 5];
    return [
      { top: 0xffffff, jacket: 0x1f2f5e, bottom: 0x334a63, long: true, hair: 'short', shoe: 0x1a1a1a },
      { top: 0xffffff, jacket: 0x1c2333, bottom: 0x1c2333, long: true, hair: 'bald', belt: 0x111111, shoe: 0x111111 },
      { top: 0xf5f5f5, coat: 0x6e4a33, bottom: 0x1d1d1f, long: true, hair: 'short', hat: 'fedora', tie: 0x151515, shoe: 0x0f0f0f },
      { top: [0x3f8f5a, 0x2d6cb5, 0xb23a48][(i >> 2) % 3], bottom: 0x3a3f4a, long: true, hair: 'short', hat: i % 8 === 3 ? 'doppi' : null, mustache: true, shoe: 0x2a1d18 }
    ][r];
  }
  function human(e, o) {
    o = o || {};
    // ko'rinish turlari cheklangan: bir xil turdagi odamlar bitta geometriyani ulashadi
    var s = o.kid ? 0.62 : 1, i = (o.i || 0) % (o.female && !o.kid && !o.elder ? 20 : 8), G_ = hg(), mat = humMat();
    var look = 'odam_' + (o.kid ? 'k' : '') + (o.elder ? 'e' : '') + (o.female ? 'f' : '') + i + '_';
    var merged = function (part, list) { return G(look + part, function () { return mergeParts(list); }); };
    var F = outfit(o, i), skin = SKINS[i % SKINS.length], hairC = F.hairC || HAIRC[i % HAIRC.length];
    if (o.elder) hairC = 0xdedad2;
    var g = new THREE.Group(), g2 = new THREE.Group(); g2.scale.set(s, s, s); g.add(g2);
    var B = [], S = G_.sph, SL = G_.sphLo;
    // --- tana ---
    if (F.dress) {
      P(B, G_.dress, F.dress, 0, 0, 0, 0, 0, 0, 1, 1, 0.8);
      P(B, G_.torsoF, F.dress, 0, 0, 0, 0, 0, 0, 1, 1, 0.72);
    } else {
      P(B, G_.hips, F.bottom, 0, 0, 0, 0, 0, 0, 1, 1, 0.72);
      P(B, o.female ? G_.torsoF : G_.torsoM, F.top, 0, 0, 0, 0, 0, 0, 1, 1, 0.68);
    }
    if (F.belt) P(B, G_.torus(Math.PI * 2), F.belt, 0, 0.93, 0, Math.PI / 2, 0, 0, 0.158, 0.158, 0.12);
    var outer = F.jacket ? G_.jacket : (F.coat ? G_.coat : (F.chapan ? G_.chapan : null));
    var outerC = F.jacket || F.coat || F.chapan;
    if (outer) {
      P(B, outer, outerC, 0, 0, 0, 0, 0, 0, 1, 1, 0.74);
      [-1, 1].forEach(function (sd) {   // yoqa (lapel)
        P(B, G_.box, outerC, sd * 0.07, 1.36, 0.118, 0.25, 0, sd * 0.42, 0.05, 0.2, 0.012);
      });
      if (F.chapan) P(B, G_.torus(Math.PI * 2), e ? 0xb23a48 : 0xb23a48, 0, 1.04, 0, Math.PI / 2, 0, 0, 0.19, 0.19, 0.15);
    }
    if (F.tie) P(B, G_.box, F.tie, 0, 1.3, 0.112, 0, 0, 0, 0.035, 0.2, 0.01);
    if (F.top === 0xffffff || F.top === 0xf5f5f5 || F.top === 0xf1eee6) P(B, G_.box, F.top, 0, 1.455, 0.06, 0.5, 0, 0, 0.12, 0.05, 0.05); // ko'ylak yoqasi
    // bo'yin va bosh
    P(B, G_.cap(0.045, 0.06), skin, 0, 1.52, 0.005);
    var HY = 1.64, HR = 0.118;
    P(B, G_.head, skin, 0, HY, 0, 0, 0, 0, HR, HR * 1.13, HR * 0.98);
    P(B, SL, skin, 0, HY - 0.075, 0.0, 0, 0, 0, 0.078, 0.06, 0.085);           // jag'/iyak
    // yuz
    [-1, 1].forEach(function (sd) {
      var ex = sd * 0.041, ey = HY + 0.012, ez = 0.104;
      P(B, S, 0xfaf8f5, ex, ey, ez, 0, 0, 0, 0.021, 0.018, 0.012);
      P(B, SL, o.elder ? 0x4a3a2a : 0x4b2c17, ex, ey - 0.001, ez + 0.008, 0, 0, 0, 0.0125, 0.0125, 0.006);
      P(B, SL, 0x0c0806, ex, ey - 0.001, ez + 0.012, 0, 0, 0, 0.0065, 0.0065, 0.004);
      P(B, SL, 0xffffff, ex + 0.004, ey + 0.004, ez + 0.0145, 0, 0, 0, 0.0028, 0.0028, 0.002);
      P(B, G_.torus(Math.PI * 0.75), o.elder ? 0xe8e6e0 : (F.hairC || hairC), ex, ey + 0.028, ez - 0.004, 0, 0, Math.PI * 0.125, 0.026, 0.026, 0.03); // qosh
      if (o.female) {
        P(B, G_.torus(Math.PI * 0.8), 0x1a120c, ex, ey + 0.002, ez + 0.004, 0, 0, Math.PI * 0.1, 0.023, 0.02, 0.02);   // kiprik
        P(B, SL, 0xe39a8a, sd * 0.06, HY - 0.025, 0.1, 0, 0, 0, 0.018, 0.012, 0.006);                             // yonoq
      }
      P(B, S, skin, sd * 0.117, HY + 0.005, -0.005, 0, 0, 0, 0.012, 0.028, 0.022);                                   // quloq
      if (F.earring) P(B, G_.torus(Math.PI * 2), 0xd4a537, sd * 0.12, HY - 0.035, 0.0, 0, Math.PI / 2, 0, 0.012, 0.012, 0.02);
    });
    P(B, S, skin, 0, HY - 0.014, 0.112, 0, 0, 0, 0.014, 0.022, 0.02);                                               // burun
    P(B, SL, o.female ? 0xc4566a : 0xa15a50, 0, HY - 0.05, 0.108, 0, 0, 0, 0.024, 0.008, 0.01);                          // lab
    P(B, SL, o.female ? 0xd06a7c : 0xb4685c, 0, HY - 0.06, 0.105, 0, 0, 0, 0.02, 0.008, 0.01);
    if (F.mustache && i % 2 === 0) P(B, SL, hairC, 0, HY - 0.036, 0.113, 0, 0, 0, 0.03, 0.009, 0.012);
    if (F.beard) { P(B, S, 0xe8e6e0, 0, HY - 0.075, 0.05, 0.3, 0, 0, 0.075, 0.075, 0.06); P(B, SL, 0xe8e6e0, 0, HY - 0.036, 0.104, 0, 0, 0, 0.034, 0.01, 0.012); }
    // soch
    var hs = F.hair;
    if (hs === 'short') P(B, G_.head, hairC, 0, HY + 0.034, -0.014, -0.25, 0, 0, HR * 1.09, HR * 0.9, HR * 1.08);
    if (hs === 'bald') { P(B, G_.torus(Math.PI * 1.1), hairC, 0, HY + 0.005, -0.01, Math.PI / 2, 0, Math.PI * 1.05, 0.118, 0.118, 0.15); }
    if (hs === 'wavy' || hs === 'long' || hs === 'bob') {
      P(B, G_.head, hairC, 0, HY + 0.034, -0.014, -0.3, 0, 0, HR * 1.12, HR * 0.92, HR * 1.1);
      if (hs === 'long') { P(B, S, hairC, 0, HY - 0.12, -0.06, 0, 0, 0, 0.13, 0.25, 0.07); [-1, 1].forEach(function (sd) { P(B, G_.cap(0.035, 0.18), hairC, sd * 0.11, HY - 0.08, 0.0, 0, 0, sd * 0.08); }); }
      if (hs === 'bob') { P(B, S, hairC, 0, HY - 0.03, -0.035, 0, 0, 0, 0.14, 0.12, 0.11); }
      if (hs === 'wavy') { for (var k = 0; k < 9; k++) { var a = Math.PI * (0.02 + k * 0.12); P(B, SL, hairC, Math.cos(a) * 0.118, HY - 0.06 + (k % 2) * 0.025, -Math.sin(a) * 0.1 - 0.025, 0, 0, 0, 0.05, 0.055, 0.05); } }
    }
    if (hs === 'romol') {
      P(B, G_.head, F.romol, 0, HY + 0.02, -0.024, -0.15, 0, 0, HR * 1.18, HR * 1.22, HR * 1.12);
      P(B, S, F.romol, 0, HY - 0.12, -0.03, 0, 0, 0, 0.13, 0.1, 0.11);
      P(B, G_.torus(Math.PI * 1.25), F.romol, 0, HY + 0.005, 0.03, 0, 0, Math.PI * -0.125, HR * 1.1, HR * 1.18, 0.12);
    }
    if (F.hat === 'doppi') P(B, new THREE.CylinderGeometry(0.11, 0.122, 0.085, 4), 0x161616, 0, HY + 0.11, -0.005, 0, Math.PI / 4, 0);
    if (F.hat === 'fedora') {
      P(B, G_.cyl, 0x6b5340, 0, HY + 0.125, -0.005, 0, 0, 0, 0.098, 0.1, 0.11);
      P(B, G_.cyl, 0x6b5340, 0, HY + 0.075, -0.005, 0, 0, 0, 0.19, 0.012, 0.19);
      P(B, G_.cyl, 0x151515, 0, HY + 0.09, -0.005, 0, 0, 0, 0.1, 0.025, 0.112);
    }
    var body = new THREE.Mesh(merged('tana', B), mat); body.castShadow = true; body.receiveShadow = true;
    g2.add(body);
    // --- oyoqlar (yurganda tebranadi) ---
    var legs = [-1, 1].map(function (sd) {
      var L = [], legC = F.dress ? skin : F.bottom;
      P(L, G_.cap(0.068, 0.36), F.dress ? legC : F.bottom, 0, -0.22, 0);
      P(L, G_.cap(0.055, 0.34), legC, 0, -0.62, 0);
      if (F.dress) P(L, G_.cap(0.05, 0.3), 0x3a2a20, 0, -0.66, 0, 0, 0, 0, 1.05, 0.9, 1.05);
      P(L, S, F.shoe, 0, -0.88, 0.035, 0, 0, 0, 0.058, 0.045, 0.125);
      var p = new THREE.Group(); p.position.set(sd * 0.085, 0.9, 0);
      var m = new THREE.Mesh(merged('oyoq', L), mat); m.castShadow = true; p.add(m); g2.add(p);
      return p;
    });
    // --- qo'llar ---
    var sleeveC = F.jacket || F.coat || F.chapan || F.sleeve || (F.dress ? F.dress : F.top);
    var arms = [-1, 1].map(function (sd) {
      var A = [];
      P(A, G_.cap(0.047, 0.22), sleeveC, 0, -0.14, 0);
      P(A, G_.cap(0.04, 0.2), F.long ? sleeveC : skin, 0, -0.42, 0.01);
      if (F.long) P(A, G_.cap(0.034, 0.04), skin, 0, -0.545, 0.012);
      P(A, S, skin, 0, -0.6, 0.015, 0, 0, 0, 0.04, 0.055, 0.03);
      P(A, S, skin, sd * -0.025, -0.585, 0.03, 0, 0, 0, 0.014, 0.024, 0.014);   // bosh barmoq
      var p = new THREE.Group(); p.position.set(sd * 0.205, 1.42, 0);
      var m = new THREE.Mesh(merged('qol' + sd, A), mat); m.castShadow = true; p.add(m); g2.add(p);
      p.rotation.z = sd * 0.07;
      return p;
    });
    if (o.stick) arms[1].add(M2(G('stick', function () { return new THREE.CylinderGeometry(0.025, 0.025, 1.7, 5); }), e.trunk, 0.0, -0.4, 0.12, false));
    g.userData = { legs: legs, arms: [arms[0], arms[1]], kind: 'human', s: s };
    return g;
  }

  function walkPose(h, ph, amp) {
    var u = h.userData, sw = Math.sin(ph) * amp;
    u.legs[0].rotation.x = sw; u.legs[1].rotation.x = -sw;
    u.arms[0].rotation.x = -sw * 0.8; u.arms[1].rotation.x = sw * 0.8;
  }

  /* ---- Hayvonlar (oldinga +X) ---- */
  function cowModel(e, v) {
    var g = new THREE.Group();
    var col = [e.cowM, e.cowB, e.cowR][v % 3];
    g.add(M2(sphereG('cowBody', 0.5, 1.75, 0.82, 0.78, 16, 12), col, 0, 1.08, 0));
    if (v % 3 !== 1) {
      g.add(M2(sphereG('spotA', 0.26, 1.2, 0.9, 0.5, 8, 6), e.cowSpot, 0.2, 1.18, 0.27, false));
      g.add(M2(sphereG('spotB', 0.22, 1, 0.8, 0.5, 8, 6), e.cowSpot, -0.45, 1.0, -0.27, false));
    }
    g.add(M2(sphereG('udder', 0.15, 1, 0.8, 1, 8, 6), e.udder, -0.3, 0.7, 0, false));
    var neck = new THREE.Group(); neck.position.set(0.72, 1.25, 0);
    neck.add(M2(sphereG('cowNeck', 0.22, 1.4, 1, 0.9, 10, 8), col, 0.12, -0.02, 0));
    var head = new THREE.Group(); head.position.set(0.38, -0.05, 0); neck.add(head);
    head.add(M2(sphereG('cowHead', 0.2, 1.35, 1.05, 0.9, 12, 9), col, 0, 0, 0));
    head.add(M2(sphereG('muzzle', 0.13, 1, 0.8, 1.15, 10, 8), e.udder, 0.22, -0.08, 0, false));
    var hornG = G('horn', function () { return new THREE.ConeGeometry(0.035, 0.2, 6); });
    [-1, 1].forEach(function (sd) {
      var hn = M2(hornG, e.horn, -0.02, 0.2, sd * 0.13, false); hn.rotation.x = sd * 0.6; head.add(hn);
      var ear = M2(sphereG('ear', 0.08, 0.6, 0.35, 1, 6, 5), col, -0.06, 0.1, sd * 0.22, false); head.add(ear);
      head.add(M2(sphereG('eye', 0.025, 1, 1, 1, 5, 4), e.tyre, 0.1, 0.06, sd * 0.15, false));
    });
    g.add(neck);
    var legG = G('cowLeg', function () { return new THREE.CylinderGeometry(0.085, 0.07, 0.78, 7); });
    var legs = [];
    [[0.5, 0.2], [0.5, -0.2], [-0.5, 0.2], [-0.5, -0.2]].forEach(function (p) {
      var l = limb(legG, col, p[0], 0.8, p[1], 0.78);
      l.add(M2(G('hoof', function () { return new THREE.CylinderGeometry(0.075, 0.08, 0.08, 7); }), e.tyre, 0, -0.76, 0, false));
      g.add(l); legs.push(l);
    });
    var tail = new THREE.Group(); tail.position.set(-0.86, 1.28, 0);
    tail.add(M2(G('tail', function () { return new THREE.CylinderGeometry(0.02, 0.02, 0.7, 4); }), col, 0, -0.35, 0, false));
    tail.add(M2(sphereG('tuft', 0.05, 1, 1.6, 1, 5, 4), e.tyre, 0, -0.72, 0, false));
    tail.rotation.z = -0.2;
    g.add(tail);
    g.userData = { legs: legs, neck: neck, tail: tail, kind: 'cow', speed: 0.7, stride: 4.5 };
    return g;
  }
  function sheepModel(e, v) {
    var g = new THREE.Group();
    var wool = v % 4 === 3 ? e.woolDark : e.wool;
    g.add(M2(G('sheepBody', function () { var s = new THREE.IcosahedronGeometry(0.42, 1); s.scale(1.25, 0.85, 0.85); return s; }), wool, 0, 0.66, 0));
    g.add(M2(G('woolBall', function () { return new THREE.IcosahedronGeometry(0.2, 0); }), wool, 0.18, 0.92, 0.1, false));
    g.add(M2(G('woolBall', function () { return new THREE.IcosahedronGeometry(0.2, 0); }), wool, -0.15, 0.93, -0.08, false));
    g.add(M2(sphereG('fatTail', 0.2, 0.9, 1, 1.2, 8, 6), e.woolDark, -0.52, 0.55, 0, false));   // qurdyuk
    var neck = new THREE.Group(); neck.position.set(0.42, 0.78, 0);
    var head = M2(sphereG('sheepHead', 0.14, 1.45, 1, 0.9, 10, 8), e.sheepFace, 0.12, 0, 0);
    neck.add(head);
    [-1, 1].forEach(function (sd) {
      var ear = M2(sphereG('sEar', 0.07, 0.5, 0.35, 1.3, 6, 4), e.sheepFace, 0.02, 0.02, sd * 0.15, false);
      ear.rotation.x = sd * 0.5; neck.add(ear);
    });
    g.add(neck);
    var legG = G('sheepLeg', function () { return new THREE.CylinderGeometry(0.04, 0.035, 0.48, 5); });
    var legs = [];
    [[0.27, 0.13], [0.27, -0.13], [-0.27, 0.13], [-0.27, -0.13]].forEach(function (p) { var l = limb(legG, e.sheepFace, p[0], 0.48, p[1], 0.48); g.add(l); legs.push(l); });
    g.userData = { legs: legs, neck: neck, kind: 'sheep', speed: 0.8, stride: 7 };
    return g;
  }
  function henModel(e, v) {
    var g = new THREE.Group();
    var m = [e.henW, e.henB, e.henW][v % 3];
    g.add(M2(sphereG('henBody', 0.16, 1.25, 1, 0.95, 10, 8), m, 0, 0.3, 0));
    var tailC = M2(G('henTail', function () { return new THREE.ConeGeometry(0.08, 0.2, 5); }), m, -0.2, 0.42, 0, false); tailC.rotation.z = 0.7; g.add(tailC);
    var neck = new THREE.Group(); neck.position.set(0.14, 0.38, 0);
    neck.add(M2(sphereG('henHead', 0.075, 1, 1, 1, 8, 6), m, 0.03, 0.08, 0, false));
    neck.add(M2(G('comb', function () { return new THREE.BoxGeometry(0.08, 0.06, 0.02); }), e.comb, 0.03, 0.16, 0, false));
    var bk = M2(G('beak', function () { return new THREE.ConeGeometry(0.025, 0.07, 4); }), e.beak, 0.11, 0.07, 0, false); bk.rotation.z = -Math.PI / 2; neck.add(bk);
    g.add(neck);
    var legG = G('henLeg', function () { return new THREE.CylinderGeometry(0.012, 0.012, 0.18, 4); });
    var legs = [limb(legG, e.beak, 0, 0.18, 0.05, 0.18), limb(legG, e.beak, 0, 0.18, -0.05, 0.18)];
    legs.forEach(function (l) { g.add(l); });
    g.userData = { legs: legs, neck: neck, kind: 'hen', speed: 0.6, stride: 14 };
    return g;
  }
  function dogModel(e) {
    var g = new THREE.Group();
    g.add(M2(sphereG('dogBody', 0.22, 1.7, 0.85, 0.8, 10, 8), e.dog, 0, 0.55, 0));
    var neck = new THREE.Group(); neck.position.set(0.36, 0.7, 0);
    neck.add(M2(sphereG('dogHead', 0.13, 1.25, 1, 0.95, 10, 8), e.dog, 0.06, 0.03, 0));
    neck.add(M2(sphereG('dogSnout', 0.07, 1.4, 0.8, 0.9, 8, 6), e.dogDark, 0.2, -0.02, 0, false));
    [-1, 1].forEach(function (sd) { neck.add(M2(sphereG('dogEar', 0.06, 0.6, 1.2, 0.4, 6, 4), e.dogDark, 0.0, 0.13, sd * 0.08, false)); });
    g.add(neck);
    var legG = G('dogLeg', function () { return new THREE.CylinderGeometry(0.045, 0.04, 0.42, 6); });
    var legs = [];
    [[0.22, 0.1], [0.22, -0.1], [-0.22, 0.1], [-0.22, -0.1]].forEach(function (p) { var l = limb(legG, e.dog, p[0], 0.45, p[1], 0.42); g.add(l); legs.push(l); });
    var tail = new THREE.Group(); tail.position.set(-0.36, 0.65, 0);
    var tm = M2(G('dogTail', function () { return new THREE.CylinderGeometry(0.03, 0.015, 0.32, 5); }), e.dog, 0, 0.14, 0, false);
    tail.add(tm); tail.rotation.z = 0.6;
    g.add(tail);
    g.userData = { legs: legs, neck: neck, tail: tail, kind: 'dog', speed: 1.4, stride: 9 };
    return g;
  }
  function donkeyCart(e) {
    var g = new THREE.Group();
    // eshak
    var d = new THREE.Group();
    d.add(M2(sphereG('donkBody', 0.38, 1.6, 0.85, 0.75, 12, 9), e.donkey, 0, 0.92, 0));
    var neck = new THREE.Group(); neck.position.set(0.55, 1.1, 0);
    var nk = M2(sphereG('donkNeck', 0.16, 1.6, 0.9, 0.9, 8, 6), e.donkey, 0.12, 0.12, 0); nk.rotation.z = 0.8; neck.add(nk);
    neck.add(M2(sphereG('donkHead', 0.15, 1.7, 1, 0.9, 10, 8), e.donkey, 0.35, 0.28, 0));
    neck.add(M2(sphereG('donkMuz', 0.09, 1, 0.9, 1.1, 8, 6), e.cowSpot, 0.55, 0.22, 0, false));
    [-1, 1].forEach(function (sd) { var ear = M2(sphereG('donkEar', 0.05, 0.6, 3.2, 0.9, 6, 4), e.donkey, 0.25, 0.55, sd * 0.07, false); ear.rotation.x = sd * 0.25; neck.add(ear); });
    d.add(neck);
    var legG = G('donkLeg', function () { return new THREE.CylinderGeometry(0.06, 0.05, 0.68, 6); });
    var legs = [];
    [[0.36, 0.15], [0.36, -0.15], [-0.36, 0.15], [-0.36, -0.15]].forEach(function (p) { var l = limb(legG, e.donkey, p[0], 0.7, p[1], 0.68); d.add(l); legs.push(l); });
    d.position.x = 1.9;
    g.add(d);
    // arava
    g.add(bx(1.8, 0.12, 1.3, e.wood, -0.2, 0.75, 0, true));
    g.add(bx(1.8, 0.3, 0.06, e.wood, -0.2, 0.95, 0.62, true), bx(1.8, 0.3, 0.06, e.wood, -0.2, 0.95, -0.62, true));
    g.add(bx(1.6, 0.05, 0.05, e.wood, 1.1, 0.8, 0.45, false), bx(1.6, 0.05, 0.05, e.wood, 1.1, 0.8, -0.45, false));
    var wheels = [];
    [-1, 1].forEach(function (sd) {
      var wp = new THREE.Group(); wp.position.set(-0.2, 0.5, sd * 0.75);
      var wm = M2(G('cartWheel', function () { return new THREE.TorusGeometry(0.42, 0.05, 6, 14); }), e.wood, 0, 0, 0);
      wp.add(wm);
      wp.add(bx(0.06, 0.8, 0.04, e.wood, 0, 0, 0, false), bx(0.8, 0.06, 0.04, e.wood, 0, 0, 0, false));
      g.add(wp); wheels.push(wp);
    });
    // yuk: qovun va tarvuz
    for (var i = 0; i < 7; i++) {
      g.add(M2(sphereG(i % 2 ? 'melon' : 'wmelon', i % 2 ? 0.17 : 0.2, i % 2 ? 1.3 : 1, 1, 1, 8, 6), i % 2 ? e.melon : e.wmelon, -0.75 + (i % 4) * 0.32, 0.98 + Math.floor(i / 4) * 0.16, (i % 3 - 1) * 0.35, false));
    }
    // aravakash
    var drv = human(e, { elder: true, i: 1 });
    drv.position.set(0.5, 0.35, 0.2); drv.rotation.y = Math.PI / 2;
    drv.userData.legs.forEach(function (l) { l.rotation.x = -1.4; });
    g.add(drv);
    g.userData = { legs: legs, wheels: wheels, kind: 'cart', speed: 1.7, stride: 6, neck: neck };
    return g;
  }

  /* ---- Mashinalar (oldinga +X) ---- */
  function taper(geo, kx, kz) {
    var p = geo.attributes.position;
    for (var i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * kx); p.setZ(i, p.getZ(i) * kz); }
    p.needsUpdate = true; geo.computeVertexNormals();
    return geo;
  }
  function car2(e, type, ci) {
    var g = new THREE.Group();
    var body = e.carCols[ci % e.carCols.length];
    var L = type === 'hatch' ? 3.7 : (type === 'van' ? 3.6 : (type === 'truck' ? 4.8 : 4.4)), Wd = 1.72;
    var chassisH = type === 'van' ? 1.3 : 0.62;
    g.add(M2(G('carLow' + type, function () { var b = new THREE.BoxGeometry(L, chassisH, Wd); return b; }), body, 0, 0.36 + chassisH / 2, 0));
    if (type === 'van') {
      g.add(M2(G('vanGlass', function () { return new THREE.BoxGeometry(L * 0.98, 0.5, Wd + 0.02); }), e.carGlass, 0, 1.38, 0, false));
      g.add(M2(G('vanTop', function () { return new THREE.BoxGeometry(L, 0.14, Wd); }), body, 0, 1.68, 0));
      var ws = M2(G('vanWs', function () { return new THREE.BoxGeometry(0.06, 0.6, Wd * 0.9); }), e.carGlass, L / 2 + 0.01, 1.32, 0, false); g.add(ws);
    } else if (type === 'truck') {
      g.add(M2(G('truckCab', function () { return taper(new THREE.BoxGeometry(1.5, 0.75, Wd), 0.85, 0.95); }), e.carGlass, 1.35, 1.35, 0));
      g.add(M2(G('truckCabTop', function () { return new THREE.BoxGeometry(1.3, 0.1, Wd * 0.94); }), body, 1.3, 1.76, 0));
      g.add(bx(2.6, 0.5, 0.06, body, -0.9, 1.25, Wd / 2, true), bx(2.6, 0.5, 0.06, body, -0.9, 1.25, -Wd / 2, true), bx(0.06, 0.5, Wd, body, -2.2, 1.25, 0, true));
      for (var k = 0; k < 10; k++) g.add(M2(sphereG('wmelon', 0.2, 1, 1, 1, 8, 6), k % 3 ? e.wmelon : e.melon, -1.9 + (k % 5) * 0.5, 1.2 + Math.floor(k / 5) * 0.2, (k % 2 ? 0.35 : -0.35), false));
    } else {
      var cabL = type === 'hatch' ? 2.3 : 2.3, cabX = type === 'hatch' ? -0.35 : -0.15;
      g.add(M2(G('cab' + type, function () { return taper(new THREE.BoxGeometry(cabL, 0.62, Wd * 0.94), 0.72, 0.9); }), e.carGlass, cabX, 1.28, 0));
      g.add(M2(G('roof' + type, function () { return new THREE.BoxGeometry(cabL * 0.7, 0.07, Wd * 0.84); }), body, cabX, 1.6, 0));
      // eshik chiziqlari
      g.add(bx(0.03, 0.5, Wd + 0.01, e.tyre, cabX + 0.1, 0.75, 0, false));
    }
    // bamperlar, faralar
    g.add(bx(0.12, 0.2, Wd + 0.04, e.bumper, L / 2, 0.45, 0, false), bx(0.12, 0.2, Wd + 0.04, e.bumper, -L / 2, 0.45, 0, false));
    g.add(bx(0.05, 0.14, 0.36, e.bulb, L / 2 + 0.03, 0.72, Wd / 2 - 0.3, false), bx(0.05, 0.14, 0.36, e.bulb, L / 2 + 0.03, 0.72, -Wd / 2 + 0.3, false));
    g.add(bx(0.05, 0.12, 0.3, e.tail, -L / 2 - 0.03, 0.75, Wd / 2 - 0.28, false), bx(0.05, 0.12, 0.3, e.tail, -L / 2 - 0.03, 0.75, -Wd / 2 + 0.28, false));
    var wheels = [];
    var wx = L / 2 - 0.75;
    [[wx, 1], [wx, -1], [-wx, 1], [-wx, -1]].forEach(function (p) {
      var wp = new THREE.Group(); wp.position.set(p[0], 0.34, p[1] * (Wd / 2 - 0.05));
      var t = M2(G('tyre', function () { var c = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14); c.rotateX(Math.PI / 2); return c; }), e.tyre, 0, 0, 0);
      var hub = M2(G('hub', function () { var c = new THREE.CylinderGeometry(0.19, 0.19, 0.26, 8); c.rotateX(Math.PI / 2); return c; }), e.hub, 0, 0, 0, false);
      wp.add(t, hub);
      g.add(wp); wheels.push(wp);
    });
    g.userData = { wheels: wheels, kind: 'car' };
    return g;
  }

  // Mahalliy mashinalar: qisqa, baland Damas va uzunroq Gentra sedani.
  function localCar(e, name, ci) {
    var van = name === 'Damas', g = new THREE.Group(); g.name = name;
    var L = van ? 3.25 : 4.50, W = van ? 1.42 : 1.73, wh = van ? 0.27 : 0.31;
    var B = van ? 1.03 : 1.19, body = van ? e.carCols[0] : e.carCols[ci % e.carCols.length];
    function profile(points, width, m, bevel, z) {
      var sh = new THREE.Shape();
      points.forEach(function (p, i) { if (i) sh.lineTo(p[0], p[1]); else sh.moveTo(p[0],p[1]); });
      sh.closePath();
      var geo = new THREE.ExtrudeGeometry(sh, {depth:width, bevelEnabled:bevel>0, bevelSegments:1, steps:1, bevelThickness:bevel, bevelSize:bevel});
      geo.translate(0,0,z-width/2);
      return M2(geo,m,0,0,0,bevel>0);
    }
    var mid = van ? 1.17 : 0.93;
    g.add(profile([[-L/2+.09,.25],[L/2-.12,.25],[L/2-.06,.62],[L/2-.21,mid-.08],[L/2-.5,mid],[-L/2+.12,mid],[-L/2+.04,.66]],W-.12,body,.045,0));
    var cabin = van ? [[-1.48,1.12],[1.27,1.12],[1.05,1.74],[.72,1.86],[-1.42,1.86]] : [[-1.48,.88],[1.16,.88],[.55,1.35],[.29,1.45],[-.71,1.45],[-1.06,1.32]];
    g.add(profile(cabin,W-.23,body,.045,0));
    [-1,1].forEach(function(side) {
      var glass = van
        ? [[[-1.34,1.22],[-.61,1.22],[-.61,1.77],[-1.31,1.77]],[[-.51,1.22],[.21,1.22],[.21,1.77],[-.51,1.77]],[[.31,1.22],[1.12,1.22],[.95,1.69],[.69,1.77],[.31,1.77]]]
        : [[[-1.28,.98],[-.31,.98],[-.31,1.36],[-.69,1.36],[-.95,1.26]],[[-.22,.98],[.97,.98],[.51,1.31],[.28,1.36],[-.22,1.36]]];
      glass.forEach(function(p){g.add(profile(p,.014,e.carGlass,0,side*(W-.125)/2));});
      (van ? [-.56,.27] : [-.26]).forEach(function(x){
        g.add(bx(.021,mid-.45,.016,e.bumper,x,(mid+.43)/2,side*(W-.035)/2,false));
        g.add(bx(.13,.043,.029,e.hub,x-.09,mid-.12,side*(W-.024)/2,false));
      });
      g.add(bx(van?.045:.07,van?.25:.14,van?.32:.38,e.bulb,L/2-.08,van?.83:.71,side*(W/2-.24),false));
      g.add(bx(.05,van?.26:.14,.20,e.tail,-L/2+.055,van?.80:.72,side*(W/2-.18),false));
      g.add(bx(.17,.10,.14,e.bumper,van?.93:.64,van?1.23:1.03,side*(W/2+.07),false));
    });
    var wind = bx(.04,van?.55:.60,W-.30,e.carGlass,van?1.16:.78,van?1.46:1.16,0,false);
    wind.rotation.z=van?0.37:0.94; g.add(wind);
    g.add(bx(.10,.14,W-.1,e.bumper,L/2-.02,.39,0,false),bx(.10,.14,W-.1,e.bumper,-L/2+.01,.39,0,false));
    g.add(bx(.05,van?.10:.19,van?.54:.65,e.bumper,L/2-.015,van?.64:.59,0,false));
    g.add(bx(.05,.10,.30,e.mark,L/2+.04,.45,0,false));
    var wheels=[];
    [-1,1].forEach(function(xs){[-1,1].forEach(function(zs){
      var wheel=new THREE.Group(); wheel.position.set(xs*B,wh+.04,zs*(W/2-.01));
      var tyre = new THREE.CylinderGeometry(wh,wh,van?.15:.19,14);
      var hub = new THREE.CylinderGeometry(wh*.59,wh*.59,van?.17:.21,8);
      tyre.rotateX(Math.PI/2); hub.rotateX(Math.PI/2);
      wheel.add(M2(tyre,e.tyre,0,0,0),M2(hub,e.hub,0,0,0,false));
      g.add(wheel); wheels.push(wheel);
    });});
    g.userData={ kind:'car', wheels:wheels, wheelRadius:wh };
    return g;
  }

  function naturalCrown(e) {
    var crown=new THREE.Group();
    var geo = new THREE.IcosahedronGeometry(1,2), p=geo.attributes.position;
    for(var i=0;i<p.count;i++){
      var x=p.getX(i),y=p.getY(i),z=p.getZ(i), k=1+.13*Math.sin(14*x+9*y)*Math.cos(12*z-5*y);
      p.setXYZ(i,x*k,y*k,z*k);
    }
    geo.computeVertexNormals();
    for(var j=0;j<13;j++){
      var a=j*2.39996,r=j===0?0:.65+.21*Math.sin(j*1.7), h=.55+j*.27;
      var leaf=new THREE.Mesh(geo,[e.leaf,e.leafB,e.leafC][j%3]);
      leaf.position.set(Math.cos(a)*r,h,Math.sin(a)*r);
      leaf.scale.set(.68-j*.024,.96-j*.025,.73-j*.029);
      leaf.castShadow=j%4===0; crown.add(leaf);
    }
    return crown;
  }
  function buildRoadsideTrees(L) {
    var e=materials(), trees=new THREE.Group(); trees.name='Ko‘cha teraklari';
    [-1,1].forEach(function(side,i){
      var x=side*(L.W/2+4), z=L.D/2+10.6;
      var crown=naturalCrown(e); crown.position.set(x,1.75,z);
      trees.add(M2(new THREE.CylinderGeometry(.10,.17,2.7,9),e.trunk,x,1.35,z));
      crown.userData.phase=1.7*i; trees.add(crown);
    });
    return trees;
  }

  /* ---- Harakat: yaylov/sayr (uy hayvonlari o'z joyida aylanadi) ---- */
  function wanderInit(a, home, R, rnd) {
    a.position.copy(home);
    var u = a.userData;
    u.home = home.clone(); u.R = R; u.mode = 'graze'; u.timer = 1 + rnd() * 4; u.target = home.clone(); u.ph = rnd() * 6; u.rnd = rnd;
    a.rotation.y = rnd() * 6.28;
  }
  function wanderStep(a, dt, time) {
    var u = a.userData;
    u.timer -= dt;
    if (u.timer <= 0) {
      var r = Math.random();
      if (u.mode === 'walk' || r < 0.45) {
        u.mode = r < 0.6 ? 'graze' : 'look';
        u.timer = 2 + Math.random() * 4;
      } else {
        u.mode = 'walk';
        var ang = Math.random() * 6.28, rr = Math.random() * u.R;
        u.target.set(u.home.x + Math.cos(ang) * rr, 0, u.home.z + Math.sin(ang) * rr);
        u.timer = 6;
      }
    }
    var legsAmp = 0;
    if (u.mode === 'walk') {
      var dx = u.target.x - a.position.x, dz = u.target.z - a.position.z, dist = Math.hypot(dx, dz);
      if (dist < 0.15) { u.mode = 'graze'; u.timer = 2 + Math.random() * 3; }
      else {
        var want = Math.atan2(-dz, dx);
        var cur = a.rotation.y, dd = ((want - cur + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        a.rotation.y = cur + Math.max(-2 * dt, Math.min(2 * dt, dd));
        var sp = u.speed * dt * (Math.abs(dd) > 0.8 ? 0.3 : 1);
        a.position.x += Math.cos(a.rotation.y) * sp;
        a.position.z -= Math.sin(a.rotation.y) * sp;
        legsAmp = 0.45;
      }
    }
    var ph = time * u.stride + u.ph;
    if (u.legs) u.legs.forEach(function (l, i) { l.rotation.z = Math.sin(ph + (i === 0 || i === 3 ? 0 : Math.PI)) * legsAmp; });
    if (u.neck) {
      var tgt = u.mode === 'graze' ? (u.kind === 'hen' ? -0.9 * Math.max(0, Math.sin(time * 6 + u.ph)) : -0.85) : (u.mode === 'look' ? 0.15 * Math.sin(time * 0.8 + u.ph) : 0);
      if (u.kind === 'hen' || u.kind === 'sheep' || u.kind === 'dog') u.neck.rotation.z += (tgt - u.neck.rotation.z) * Math.min(1, dt * 5);
      else u.neck.rotation.z += (tgt * 0.8 - u.neck.rotation.z) * Math.min(1, dt * 2);
      if (u.mode === 'look') u.neck.rotation.y = Math.sin(time * 0.6 + u.ph) * 0.4;
    }
    if (u.tail) u.tail.rotation.x = Math.sin(time * (u.kind === 'dog' ? 12 : 1.5) + u.ph) * (u.kind === 'dog' ? 0.6 : 0.25);
  }

  /* ==================================================================
     MAHALLA: atrofdagi qo'shni hovlilar (ko'chalar bo'ylab qatorlar)
     Statik qismlar material bo'yicha birlashtiriladi (telefon uchun tez).
  ================================================================== */
  function mergeStatic(group) {
    group.updateMatrixWorld(true);
    var buckets = [];
    function bucket(m) {
      for (var i = 0; i < buckets.length; i++) if (buckets[i].m === m) return buckets[i];
      var b = { m: m, pos: [], nor: [], uv: [], cast: false };
      buckets.push(b); return b;
    }
    group.traverse(function (o) {
      if (!o.isMesh) return;
      var g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      var b = bucket(o.material);
      var p = g.attributes.position.array, n = g.attributes.normal ? g.attributes.normal.array : null, u = g.attributes.uv ? g.attributes.uv.array : null;
      var cnt = p.length / 3;
      for (var i = 0; i < p.length; i++) b.pos.push(p[i]);
      for (var j = 0; j < cnt * 3; j++) b.nor.push(n ? n[j] : 0);
      for (var k = 0; k < cnt * 2; k++) b.uv.push(u ? u[k] : 0);
      if (o.castShadow) b.cast = true;
      g.dispose();
    });
    var out = new THREE.Group();
    out.name = 'mahallaStatic';
    buckets.forEach(function (b) {
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      geo.computeBoundingSphere();
      var m = new THREE.Mesh(geo, b.m);
      m.castShadow = b.cast; m.receiveShadow = true;
      out.add(m);
    });
    // asl geometriyalarni bo'shatamiz
    group.traverse(function (o) { if (o.isMesh) o.geometry.dispose(); });
    return out;
  }

  function gableGeo(w, h, d) {
    var sh = new THREE.Shape();
    sh.moveTo(-d / 2, 0); sh.lineTo(d / 2, 0); sh.lineTo(0, h); sh.lineTo(-d / 2, 0);
    var g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false });
    g.rotateY(Math.PI / 2); g.translate(-w / 2, 0, 0);
    return g;
  }
  function hipGeo(w, h, d) {
    var g = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1);
    g.rotateY(Math.PI / 4);
    g.scale(w, h, d);
    g.translate(0, h / 2, 0);
    return g;
  }
  function mesh(geo, m, x, y, z, ry, cast) {
    var o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    if (ry) o.rotation.y = ry;
    o.castShadow = cast !== false;
    return o;
  }

  /* Bitta qo'shni hovli: lokal koordinatada ko'cha +Z tomonda (z = dd/2) */
  function neighborPlot(e, w, dd, rnd, opt, dyn) {
    var g = new THREE.Group();
    var walls = (e.loysuvoq || [e.wallA, e.wallB, e.wallC, e.wallD, e.wallE])[Math.floor(rnd() * 5)];
    var roofM = [e.roofB, e.roofB, e.roofC, e.roofB, e.roofD][Math.floor(rnd() * 5)];
    // devorlar (old devor darvoza bilan, chap yon, orqa)
    var fh = 2.0 + rnd() * 0.4, gw = 3.2, gx = w / 2 - 2.2 - gw / 2;
    var fm = rnd() < 0.5 ? e.fence : e.fenceB;
    g.add(bx(gx - gw / 2 + w / 2, fh, 0.25, fm, (-w / 2 + gx - gw / 2) / 2, fh / 2, dd / 2, true));
    g.add(bx(w / 2 - gx - gw / 2, fh, 0.25, fm, (gx + gw / 2 + w / 2) / 2, fh / 2, dd / 2, true));
    g.add(bx(gw, fh - 0.1, 0.08, [e.gateA, e.gateB, e.gateC][Math.floor(rnd() * 3)], gx, (fh - 0.1) / 2, dd / 2 + 0.06, true));
    if (opt.left) g.add(bx(0.22, fh * 0.95, dd, fm, -w / 2, fh * 0.475, 0, true));
    if (opt.right) g.add(bx(0.22, fh * 0.95, dd, fm, w / 2, fh * 0.475, 0, true));
    if (opt.back) g.add(bx(w, fh * 0.95, 0.22, fm, 0, fh * 0.475, -dd / 2, true));
    // uy: ko'cha tomonida, ayvoni hovliga qaragan
    var hw = Math.min(w - 3.5, 9 + rnd() * 8), hd = 5.6 + rnd() * 1.6, H = 3.0 + rnd() * 0.3;
    var setback = 1.5 + rnd() * 3, hx = -w / 2 + 1.2 + hw / 2 + rnd() * Math.max(0, w - hw - 6) * 0.3;
    var hz = dd / 2 - setback - hd / 2;
    g.add(bx(hw + 0.1, 0.5, hd + 0.1, e.plinth, hx, 0.25, hz, false));
    g.add(bx(hw, H, hd, walls, hx, 0.5 + H / 2, hz, true));
    var shape = rnd();
    var ov = 0.5, rh = (hd / 2 + ov) * 0.47;
    var roof = shape < 0.55 ? hipGeo(hw + 2 * ov, rh, hd + 2 * ov) : gableGeo(hw + 2 * ov, rh, hd + 2 * ov);
    g.add(mesh(roof, roofM, hx, 0.5 + H, hz));
    if (shape >= 0.55) {
      // fronton uchburchaklari
      var fr = gableGeo(0.05, rh * 0.92, hd);
      g.add(mesh(fr, walls, hx - hw / 2 + 0.02, 0.5 + H, hz, 0, false));
      g.add(mesh(fr, walls, hx + hw / 2 - 0.02, 0.5 + H, hz, 0, false));
    }
    // qanot (P/G shakl) ba'zan
    var wing = rnd() < 0.35 && hw > 11;
    var ayD = 2.4 + rnd() * 0.6;
    if (wing) {
      var ww = 4.2;
      g.add(bx(ww, H, ayD + 0.1, walls, hx - hw / 2 + ww / 2, 0.5 + H / 2, hz - hd / 2 - ayD / 2, true));
      g.add(mesh(hipGeo(ww + 1, (ww / 2 + 0.5) * 0.47, ayD + hd * 0.6), roofM, hx - hw / 2 + ww / 2, 0.52 + H, hz - hd / 2 - ayD / 2 + hd * 0.2));
    }
    // derazalar: ko'cha va hovli tomonda
    var nW = Math.max(2, Math.floor(hw / 3.2));
    for (var i = 0; i < nW; i++) {
      var wx = hx - hw / 2 + (hw / (nW + 1)) * (i + 1);
      g.add(bx(1.1, 1.35, 0.08, e.win, wx, 2.0, hz + hd / 2 + 0.04, false));
      g.add(bx(1.0, 1.35, 0.08, e.win, wx + 0.9, 2.0, hz - hd / 2 - 0.04, false));
      if (i % 2 === 0) g.add(bx(0.9, 2.1, 0.08, e.door, wx - 0.6, 1.55, hz - hd / 2 - 0.05, false));
    }
    // ayvon: supa, ustunlar, qiya tom
    var ax0 = wing ? hx - hw / 2 + 4.2 : hx - hw / 2, ax1 = hx + hw / 2, aw = ax1 - ax0, az = hz - hd / 2 - ayD / 2;
    g.add(bx(aw, 0.45, ayD, e.plinth, (ax0 + ax1) / 2, 0.22, az, false));
    var nc = Math.max(3, Math.round(aw / 2.6) + 1);
    for (var c = 0; c < nc; c++) g.add(bx(0.2, H, 0.2, e.trunk, ax0 + 0.2 + (aw - 0.4) * c / (nc - 1), 0.45 + H / 2, az - ayD / 2 + 0.2, true));
    var ar = bx(aw + 0.4, 0.08, ayD + 0.6, roofM, (ax0 + ax1) / 2, 0.5 + H + 0.2, az, true);
    ar.rotation.x = -0.12; g.add(ar);
    // mo'ri (tutun chiqadigan)
    var chx = hx + hw * 0.25, chz = hz + 0.5, chy = 0.5 + H + rh * 0.6;
    g.add(bx(0.45, 1.4, 0.45, e.chimney, chx, chy, chz, true));
    // hovli: daraxtlar, ishkom, tandir, so'ri, molxona, tomorqa
    var yz0 = -dd / 2 + 1.5, yz1 = az - ayD / 2 - 1;
    var nt = 2 + Math.floor(rnd() * 4);
    for (var t = 0; t < nt; t++) {
      var tx = -w / 2 + 1.5 + rnd() * (w - 3), tz = yz0 + rnd() * Math.max(1, yz1 - yz0);
      if (rnd() < 0.3) {
        // terak
        g.add(mesh(new THREE.CylinderGeometry(0.12, 0.2, 3, 5), e.trunk, tx, 1.5, tz));
        g.add(mesh(new THREE.ConeGeometry(1.0, 8 + rnd() * 3, 6), e.leafB, tx, 6.5, tz));
      } else {
        var s = 0.8 + rnd() * 0.6;
        g.add(mesh(new THREE.CylinderGeometry(0.12 * s, 0.18 * s, 1.8 * s, 5), e.trunk, tx, 0.9 * s, tz));
        g.add(mesh(new THREE.IcosahedronGeometry(1.4 * s, 0), rnd() < 0.5 ? e.leaf : e.leafC, tx, 2.6 * s, tz));
      }
    }
    if (rnd() < 0.6) {
      var iw = Math.min(6, aw * 0.6), id = 3.5, iz = az - ayD / 2 - id / 2 - 0.6;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (p) { g.add(bx(0.1, 2.5, 0.1, e.trunk, hx + p[0] * iw / 2, 1.25, iz + p[1] * id / 2, false)); });
      g.add(bx(iw + 0.6, 0.25, id + 0.6, e.vine, hx, 2.6, iz, true));
      g.add(bx(2.0, 0.45, 1.6, e.wood, hx, 0.3, iz, true));            // so'ri
      g.add(bx(1.8, 0.06, 1.4, e.textile, hx, 0.56, iz, false));
    }
    if (rnd() < 0.55) g.add(mesh(new THREE.CylinderGeometry(0.45, 0.6, 1.0, 10), e.tandir, -w / 2 + 1.4, 0.5, yz1 - 0.5));
    if (rnd() < 0.5) {
      // molxona / ombor orqada
      var bw = 4 + rnd() * 3, bd = 3.2;
      g.add(bx(bw, 2.4, bd, walls, -w / 2 + 0.4 + bw / 2, 1.2, -dd / 2 + 0.4 + bd / 2, true));
      var br = bx(bw + 0.4, 0.08, bd + 0.5, e.roofB, -w / 2 + 0.4 + bw / 2, 2.5, -dd / 2 + 0.4 + bd / 2, true);
      br.rotation.x = 0.1; g.add(br);
    }
    // tomorqa egatlari
    var gx0 = w / 2 - 1 - Math.min(6, w * 0.35), gz = -dd / 2 + 2.6;
    for (var r = 0; r < 4; r++) g.add(bx(Math.min(6, w * 0.35), 0.18, 0.45, r % 2 ? e.bed : e.leafC, gx0 + Math.min(6, w * 0.35) / 2, 0.09, gz + r * 0.9, false));
    if (rnd() < 0.35) g.add(bx(1.2, 0.05, 4.2, e.paver, gx, 0.03, dd / 2 - 2.2, false));
    // dinamik: tutun, kir yoyilgan arqon, bolalar, sigir, mashina
    var dg = [];
    if (rnd() < 0.45) dg.push({ type: 'smoke', x: chx, y: chy + 0.8, z: chz });
    if (rnd() < 0.4) dg.push({ type: 'laundry', x: hx + rnd() * 2, z: yz1 - 0.8, w: 3.2 });
    if (rnd() < 0.4) dg.push({ type: 'kids', x: hx - 1 + rnd() * 2, z: (yz0 + yz1) / 2, n: 1 + Math.floor(rnd() * 2) });
    if (rnd() < 0.35) dg.push({ type: 'cow', x: -w / 2 + 3, z: -dd / 2 + 6, n: 1 + Math.floor(rnd() * 2) });
    if (rnd() < 0.35) dg.push({ type: 'sheep', x: w / 2 - 4, z: -dd / 2 + 6, n: 2 + Math.floor(rnd() * 4) });
    if (rnd() < 0.5) dg.push({ type: 'hens', x: -w / 2 + 3 + rnd() * 3, z: (yz0 + yz1) / 2, n: 3 + Math.floor(rnd() * 4) });
    if (rnd() < 0.3) dg.push({ type: 'dog', x: gx - 2, z: dd / 2 - 3 });
    if (rnd() < 0.3) dg.push({ type: 'car', x: gx, z: dd / 2 - 3.5 });
    if (rnd() < 0.5) dg.push({ type: 'adult', x: hx - hw / 4, z: az - 0.3 });
    return { g: g, dyn: dg };
  }

  function person2(e, si, scale) {
    var g = new THREE.Group();
    var s = scale || 1;
    var legL = bx(0.15 * s, 0.85 * s, 0.18 * s, e.pants, -0.09 * s, 0.43 * s, 0, true);
    var legR = bx(0.15 * s, 0.85 * s, 0.18 * s, e.pants, 0.09 * s, 0.43 * s, 0, true);
    var body = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * s, 0.24 * s, 0.72 * s, 8), e.shirt[si % e.shirt.length]);
    body.position.y = 1.22 * s; body.castShadow = true;
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.15 * s, 10, 8), e.skin);
    head.position.y = 1.73 * s; head.castShadow = true;
    var cap = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * s, 0.16 * s, 0.1 * s, 8), si % 3 === 0 ? e.dopp : e.pants);
    cap.position.y = 1.86 * s;
    g.add(legL, legR, body, head);
    if (si % 2 === 0) g.add(cap);
    // oyoqlarni bo'g'imdan aylantirish uchun pivot
    legL.geometry.translate(0, -0.43 * s, 0); legL.position.y = 0.86 * s;
    legR.geometry.translate(0, -0.43 * s, 0); legR.position.y = 0.86 * s;
    g.userData.legs = [legL, legR];
    return g;
  }
  function cow(e) {
    var g = new THREE.Group();
    g.add(bx(1.7, 0.8, 0.7, e.cowM, 0, 1.0, 0, true));
    g.add(bx(0.5, 0.45, 0.4, e.cowM, 1.0, 1.25, 0, true));
    [[-0.6, -0.25], [-0.6, 0.25], [0.6, -0.25], [0.6, 0.25]].forEach(function (p) { g.add(bx(0.14, 0.6, 0.14, e.cowM, p[0], 0.3, p[1], false)); });
    g.add(bx(0.4, 0.3, 0.72, e.cowSpot, -0.2, 1.15, 0, false));
    return g;
  }

  function villageCenter(e, z, stat, dyn) {
    function block(w,h,d,m,x,y,localZ,shadow) { return bx(w,h,d,m,x,y,z+localZ,shadow); }
    function add(w,h,d,m,x,y,localZ,shadow) { stat.add(block(w,h,d,m,x,y,localZ,shadow)); }
    function sign(text,x,y,localZ) {
      if (!window.HovliModels) return;
      var label=HovliModels.makeLabel(text,{scale:0.95,fontSize:50,bg:'rgba(27,58,51,0.94)'});
      label.position.set(x,y,z+localZ); dyn.add(label);
    }
    function pole(x,localZ,height,radius) {
      stat.add(mesh(new THREE.CylinderGeometry(radius*.8,radius,height,7),e.lamp,x,height/2,z+localZ));
    }
    function security(x,localZ) {
      pole(x,localZ,4.5,.085);
      add(.58,.064,.065,e.lamp,x-.22,4.27,localZ,false);
      var housing=new THREE.Group();
      housing.position.set(x-.52,4.18,z+localZ);
      housing.rotation.set(-.26,-.43,0);
      housing.add(bx(.34,.24,.70,e.wallC,0,0,0,true),bx(.40,.045,.8,e.wallC,0,.145,.02,false),bx(.23,.17,.026,e.carGlass,0,0,-.36,false));
      stat.add(housing);
    }
    // Shops are arranged along a common pavement, with shaded doors and fruit crates.
    add(32,.12,12,e.paver,-21,.06,6,false);
    [[-27,'Oziq-ovqat',e.wallA,e.roofC],[-15,'Nonvoyxona',e.wallC,e.roofA]].forEach(function(a) {
      var x=a[0], col=a[2], awning=a[3];
      add(10,3.7,7,col,x,1.94,6,true); add(10.55,.28,7.55,e.roofB,x,3.94,6,true);
      add(10.7,.16,2.7,awning,x,2.44,1.26,true); add(10.74,.22,.15,awning,x,2.36,-.05,true);
      add(2.1,2.15,.09,e.carGlass,x+2.3,1.2,2.47,true);
      for(var w=-1;w<=1;w++)add(1.35,1.1,.1,e.win,x-1.7+w*1.47,1.57,2.45,false);
      [-4.8,4.8].forEach(function(dx){add(.11,2.35,.11,e.lamp,x+dx,1.24,.08,true);});
      sign(a[1],x,3.3,2.18);
    });
    [-29.7,-28.2,-26.7].forEach(function(x,i){
      add(1.14,.35,.8,e.wood,x,.29,.54,true);
      for(var j=0;j<3;j++) stat.add(mesh(new THREE.SphereGeometry(.145,6,5),i%2?e.wmelon:e.melon,x-.3+j*.28,.55,z+.53));
    });
    sign('MAHALLA DO‘KONLARI',-21,5.8,4);
    // Two-sided small football pitch; white markings, mesh fence and simple stands.
    var turf=mat(0x467a48), turfAlt=mat(0x518550), sport=mat(0x4381a1);
    add(32,.10,23,e.paver,25,.05,12.7,false);
    for(var stripe=0;stripe<8;stripe++)add(3.5,.04,17,stripe%2?turfAlt:turf,12.75+stripe*3.5,.112,12.4,false);
    [-8.28,8.28].forEach(function(dz){add(27.6,.015,.105,e.mark,25,.144,12.4+dz,false);});
    [-13.75,0,13.75].forEach(function(dx){add(.105,.015,16.6,e.mark,25+dx,.144,12.4,false);});
    var circle=new THREE.Mesh(new THREE.RingGeometry(2.04,2.14,36),e.mark);
    circle.rotation.x=-Math.PI/2; circle.position.set(25,.158,z+12.4); stat.add(circle);
    [-1,1].forEach(function(d){
      var x=25+13.5*d;
      for(var end=-1;end<=1;end+=2)add(.11,1.75,.11,e.mark,x,.995,12.4+end*1.8,true);
      add(.11,.11,3.71,e.mark,x,1.86,12.4,true); add(.08,.075,3.7,e.mark,x+.8*d,.16,12.4,false);
      for(var i=0;i<8;i++) add(.018,1.60,.015,e.mark,x+.78*d,.94,10.7+i*.49,false);
      for(var j=0;j<4;j++) add(.018,.015,3.44,e.mark,x+.78*d,.25+j*.4,12.4,false);
      [3.5,21.6].forEach(function(localZ){ pole(25+d*14.6,localZ,6.2,.085); add(.64,.20,.32,e.bulb,25+d*14.6,6.15,localZ,false);});
    });
    var mask=mat(0x39634f,{transparent:true,opacity:.24,side:THREE.DoubleSide,depthWrite:false});
    [3.75,21.05].forEach(function(localZ){
      [[13,6],[28.7,23.3]].forEach(function(p){add(p[1],2.25,.035,mask,p[0],1.23,localZ,false);});
      for(var x=10;x<=40;x+=3){if(x===16&&localZ<10)continue; pole(x,localZ,2.47,.044);}
    });
    [10.3,39.7].forEach(function(x){add(.035,2.25,17.3,mask,x,1.23,12.4,false); for(var i=0;i<5;i++)pole(x,4.1+i*4.14,2.47,.044);});
    for(var row=0;row<3;row++) add(12,.28,.62,row%2?e.wallC:sport,25,.2+row*.24,22+row*.57,true);
    sign('MINI-STADION',25,5.3,4);
    security(-9,1.1); security(13.5,2.7);
    // Mahalla masjidi: namoz zali, gilamlar va Kaʼbaning ikki ramkali tasviri.
    var mosqueX=54, hallZ=10.2, plaster=e.wallC, green=mat(0x367367), prayerRug=mat(0x386c59), rugTrim=mat(0xc7aa72);
    add(16,.22,18,e.paver,mosqueX,.11,9.4,false);
    add(10.9,.30,10.9,plaster,mosqueX,.3,hallZ,true);
    add(10.9,4.4,.4,plaster,mosqueX,2.65,hallZ+5.2,true);
    [-1,1].forEach(function(dir){add(.4,4.4,10.4,plaster,mosqueX+dir*5.25,2.65,hallZ,true);});
    [-1,1].forEach(function(dir){add(4.44,4.4,.4,plaster,mosqueX+dir*3.2,2.65,hallZ-5.2,true);});
    add(2.05,1.38,.4,plaster,mosqueX,4.16,hallZ-5.2,true);
    add(11.3,.37,11.1,green,mosqueX,4.92,hallZ,true);
    var dome=mesh(new THREE.SphereGeometry(2.25,22,15,0,Math.PI*2,0,Math.PI/2),green,mosqueX,5.08,z+hallZ);
    stat.add(dome);
    stat.add(mesh(new THREE.CylinderGeometry(.54,.68,8.25,12),plaster,mosqueX+6.65,4.22,z+hallZ-.9));
    stat.add(mesh(new THREE.CylinderGeometry(.90,.90,.23,12),green,mosqueX+6.65,7.24,z+hallZ-.9));
    stat.add(mesh(new THREE.ConeGeometry(.65,1.22,12),green,mosqueX+6.65,8.94,z+hallZ-.9));
    add(9.7,.06,9.65,prayerRug,mosqueX,.49,hallZ,false);
    for(var strip=-4;strip<=4;strip+=1.15)add(9.65,.01,.038,rugTrim,mosqueX,.528,hallZ+strip,false);
    [['kaba-kunduz.svg',-2.37],['kaba-oqshom.svg',2.37]].forEach(function(a){
      add(2.7,1.79,.12,rugTrim,mosqueX+a[1],2.9,hallZ+4.96,false);
      var tex=new THREE.TextureLoader().load(a[0]);
      tex.encoding=THREE.sRGBEncoding;
      var art=new THREE.Mesh(new THREE.PlaneGeometry(2.53,1.62),new THREE.MeshBasicMaterial({map:tex}));
      art.rotation.y=Math.PI; art.position.set(mosqueX+a[1],2.9,z+hallZ+4.88); dyn.add(art);
    });
    add(.12,2.88,.09,green,mosqueX-1.08,1.89,hallZ-5.46,false);
    add(.12,2.88,.09,green,mosqueX+1.08,1.89,hallZ-5.46,false);
    sign('MASJID',mosqueX,5.5,hallZ-5.6);
    return [{x:-21,z:z+2.8},{x:25,z:z+12.4},{x:-9.5,z:z+1.2},{x:mosqueX,z:z+hallZ}];
  }

  function buildMahalla(L, demoCenter) {
    var e = materials();
    var seed = 1234 + Math.round(L.W * 7 + L.D * 3);
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    var W = L.W, D = L.D;
    var stat = new THREE.Group(), dyn = new THREE.Group();
    dyn.name = 'mahallaLife';
    var walkers = [], kids = [], smokes = [], laundry = [], cows = [], cars = [], idlers = [], herd = [];
    var EXT = 150;
    var zMain = D / 2 + 0.1;                 // asosiy ko'cha (bizning hovli oldi)
    var zB = zMain + 10.8;                   // ko'chaning narigi tomoni (hovlilar boshlanishi)
    var depthB = 30, depthC = Math.min(32, Math.max(24, D * 0.9)), depthD = 30;
    var zC = -D / 2 - depthC;                // orqa qatorning orqa ko'chasi tomoni
    var zBackSt = zC - 4.6;                  // orqa ko'cha o'qi
    var zD = zC - 9.2;
    var crossX = [-(W / 2 + 72), W / 2 + 72];  // ko'ndalang ko'chalar
    // bir qator hovlilar
    function row(frontZ, dir, depth, xFrom, xTo, side, back) {
      var x = xFrom;
      var step = xTo > xFrom ? 1 : -1;
      var n = 0;
      while (Math.abs(x - xFrom) < Math.abs(xTo - xFrom)) {
        var w = 15 + Math.floor(rnd() * 9);
        var a0 = Math.min(x, x + step * w), a1 = Math.max(x, x + step * w);
        var hit = crossX.filter(function (c) { return a1 > c - 4.5 && a0 < c + 4.5; })[0];
        if (hit !== undefined) { x = hit + step * 4.5; continue; }
        n++;
        var cx = x + step * w / 2;
        if(demoCenter && frontZ===zB && a1>-37 && a0<68){ x+=step*w; continue; }
        var p = neighborPlot(e, w, depth, rnd, { left: !(side && n === 1 && step > 0), right: false, back: back }, dyn);
        p.g.position.set(cx, 0, frontZ - dir * depth / 2);
        if (dir < 0) p.g.rotation.y = Math.PI;
        stat.add(p.g);
        p.dyn.forEach(function (d) {
          var v = new THREE.Vector3(d.x, d.y || 0, d.z).applyEuler(p.g.rotation).add(p.g.position);
          var ry = p.g.rotation.y;
          if (d.type === 'smoke') {
            for (var k = 0; k < 3; k++) {
              var pf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 0), e.smoke);
              pf.userData = { base: v.clone(), ph: k / 3 + rnd() * 0.1 };
              dyn.add(pf); smokes.push(pf);
            }
          } else if (d.type === 'laundry') {
            var lg = new THREE.Group();
            lg.add(bx(0.05, 1.9, 0.05, e.trunk, -d.w / 2, 0.95, 0, false), bx(0.05, 1.9, 0.05, e.trunk, d.w / 2, 0.95, 0, false));
            lg.add(bx(d.w, 0.02, 0.02, e.trunk, 0, 1.85, 0, false));
            var cl = [];
            for (var q = 0; q < 4; q++) {
              var cloth = bx(0.55, 0.7, 0.02, e.shirt[(q + n) % e.shirt.length], -d.w / 2 + 0.5 + q * 0.75, 1.5, 0, false);
              cloth.geometry.translate(0, -0.35, 0); cloth.position.y = 1.85;
              lg.add(cloth); cl.push(cloth);
            }
            lg.position.copy(v); lg.rotation.y = ry;
            lg.userData.cl = cl; lg.userData.ph = rnd() * 6;
            dyn.add(lg); laundry.push(lg);
          } else if (d.type === 'kids') {
            for (var kk = 0; kk < d.n; kk++) {
              var kd = human(e, { kid: true, i: kk + n, female: (kk + n) % 2 === 1 });
              kd.userData.c = v.clone(); kd.userData.r = 1.4 + kk * 0.7; kd.userData.ph = rnd() * 6; kd.userData.sp = 1.6 + rnd();
              dyn.add(kd); kids.push(kd);
            }
          } else if (d.type === 'cow' || d.type === 'sheep' || d.type === 'hens' || d.type === 'dog') {
            if (Math.abs(v.x) > 100) return;          // uzoqdagilar — tezlik uchun
            var cnt = d.n || 1;
            for (var an = 0; an < cnt; an++) {
              var am = d.type === 'cow' ? cowModel(e, an + n) : d.type === 'sheep' ? sheepModel(e, an + n) : d.type === 'hens' ? henModel(e, an + n) : dogModel(e);
              var hv = v.clone(); hv.x += (rnd() - 0.5) * 2; hv.z += (rnd() - 0.5) * 2;
              wanderInit(am, hv, d.type === 'hens' ? 2.2 : (d.type === 'dog' ? 2.5 : 2.6), rnd);
              dyn.add(am); cows.push(am);
            }
          } else if (d.type === 'car') {
            var cr = car(e, v.x, v.z, ry + Math.PI / 2, Math.floor(rnd() * 6));
            dyn.add(cr);
          } else if (d.type === 'adult') {
            var ad = human(e, { i: n + 2, female: n % 2 === 0, elder: n % 5 === 1 }); ad.position.copy(v); ad.rotation.y = ry + (rnd() - 0.5);
            ad.userData.idle = rnd() * 6; idlers.push(ad);
            dyn.add(ad);
          }
        });
        x += step * w;
      }
    }
    row(zMain, 1, D, W / 2, EXT, true, true);              // o'ng qo'shnilar
    row(zMain, 1, D, -W / 2, -EXT, true, true);            // chap qo'shnilar
    row(zB, -1, depthB, -EXT, EXT, false, true);           // ko'cha narigi tomoni
    row(zC, -1, depthC, -EXT, EXT, false, false);          // orqa qator (orqa ko'chaga qaragan)
    row(zD, 1, depthD, -EXT, EXT, false, true);            // orqa ko'chaning narigi tomoni
    var destinations=demoCenter ? villageCenter(e,zB,stat,dyn) : null;
    if(demoCenter){[-32,-13,10,35].forEach(function(x){stat.add(lampPostStatic(e,x,zB-0.9));});}
    // ko'chalar: asosiy ko'cha davomi, orqa ko'cha, ko'ndalang ko'chalar
    var SW = W + 60, zA = zMain + 5.7;
    [-1, 1].forEach(function (sd) {
      var len = EXT + 20 - SW / 2, cx = sd * (SW / 2 + len / 2);
      stat.add(bx(len, 0.04, 7, e.asphalt, cx, 0.02, zA, false));
      stat.add(bx(len, 0.12, 1.6, e.sidewalk, cx, 0.06, zMain + 0.8, false));
      stat.add(bx(len, 0.12, 1.6, e.sidewalk, cx, 0.06, zMain + 10, false));
    });
    stat.add(bx(2 * EXT + 40, 0.04, 6.2, e.asphalt, 0, 0.02, zBackSt, false));
    stat.add(bx(2 * EXT + 40, 0.1, 1.3, e.sidewalk, 0, 0.05, zC - 0.7, false));
    stat.add(bx(2 * EXT + 40, 0.1, 1.3, e.sidewalk, 0, 0.05, zD + 0.7, false));
    for (var mk = -EXT; mk < EXT; mk += 4) stat.add(bx(2, 0.01, 0.15, e.mark, mk, 0.045, zBackSt, false));
    crossX.forEach(function (x) {
      stat.add(bx(7, 0.035, zB + depthB - (zD - depthD), e.asphalt, x, 0.018, (zB + depthB + zD - depthD) / 2, false));
    });
    // ko'cha chiroqlari butun ko'cha bo'ylab
    for (var lx = -EXT; lx <= EXT; lx += 22) {
      if (Math.abs(lx) < SW / 2) continue;
      stat.add(lampPostStatic(e, lx, zMain + 2.0));
    }
    for (var lx2 = -EXT + 10; lx2 <= EXT; lx2 += 26) stat.add(lampPostStatic(e, lx2, zC - 1.2));
    // piyodalar (trotuar bo'ylab yuradi)
    var paths = [{ z: zMain + 0.8, x0: -EXT, x1: EXT }, { z: zMain + 10, x0: -EXT, x1: EXT }, { z: zC - 0.7, x0: -EXT, x1: EXT }, { z: zD + 0.7, x0: -EXT, x1: EXT }];
    var LOWP = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || (navigator.hardwareConcurrency || 8) <= 4;
    for (var pi = 0; pi < (LOWP ? 7 : 12); pi++) {
      var pth = paths[pi % paths.length];
      var wk = human(e, { i: pi, kid: pi % 5 === 4, female: pi % 3 === 1, elder: pi % 7 === 3 });
      wk.userData.path = pth; wk.userData.dir = pi % 2 ? 1 : -1; wk.userData.sp = 0.9 + rnd() * 0.6;
      wk.position.set((pi < 2 ? (pi === 0 ? 5.0 : -4.5) : pth.x0 + rnd() * (pth.x1 - pth.x0)), (pi % paths.length < 2 ? .12 : .10), pth.z + (rnd() - 0.5) * 0.6);
      wk.rotation.y = wk.userData.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      dyn.add(wk); walkers.push(wk);
    }
    // ko'chadagi mashinalar
    [[zA + 1.6, -1, 0], [zA - 1.6, 1, 1], [zA + 1.6, -1, 4], [zBackSt + 1.4, -1, 2], [zBackSt - 1.4, 1, 3]].forEach(function (c, i) {
      var initialX=(rnd()-.5)*2*EXT;
      if(demoCenter && i<2) initialX=(i===0?21:-24);
      var cr = car(e, initialX, c[0], c[1] > 0 ? 0 : Math.PI, c[2]);
      cr.userData.dir = c[1]; cr.userData.sp = 6 + rnd() * 4; cr.userData.span = 2 * EXT;
      dyn.add(cr); cars.push(cr);
    });
    // eshak arava (qovun-tarvuz ortilgan) asosiy ko'chada
    var cart = donkeyCart(e);
    cart.position.set(-30, 0, zA - 1.7);
    cart.userData.dir = 1; cart.userData.sp = 1.7; cart.userData.span = 2 * EXT;
    dyn.add(cart); cars.push(cart);
    // cho'pon podasi orqa ko'cha bo'ylab: cho'pon, it, qo'ylar, sigirlar
    var herdG = { x: 20, dir: -1, sp: 0.75, z: zBackSt };
    var shep = human(e, { elder: true, stick: true, i: 2 });
    shep.userData.off = new THREE.Vector3(5.5, 0, 0.6); herd.push(shep); dyn.add(shep);
    var hd = dogModel(e); hd.userData.off = new THREE.Vector3(4.2, 0, -1.6); herd.push(hd); dyn.add(hd);
    for (var hs = 0; hs < 14; hs++) {
      var an2 = hs < 11 ? sheepModel(e, hs) : cowModel(e, hs);
      an2.userData.off = new THREE.Vector3(-((hs % 5) * 1.1 + Math.floor(hs / 5) * 0.4) + (hs >= 11 ? -3 : 0), 0, ((hs * 7) % 5 - 2) * 0.55);
      an2.userData.ph = rnd() * 6;
      herd.push(an2); dyn.add(an2);
    }
    var merged = mergeStatic(stat);
    // telefonlarda: harakatlanuvchi mayda obyektlar soya tashlamaydi (draw call 2 baravar kam)
    if (LOWP) dyn.traverse(function (o) { if (o.isMesh) o.castShadow = false; });
    var root = new THREE.Group();
    root.name = 'mahalla';
    root.add(merged, dyn);
    root.userData = { walkers: walkers, kids: kids, smokes: smokes, laundry: laundry, cows: cows, cars: cars, idlers: idlers, herd: herd, herdG: herdG, yard: [], destinations: destinations };
    return root;
  }
  function uniqX(a) {
    var s = a.slice().sort(function (p, q) { return p - q; }), o = [];
    s.forEach(function (v) { if (!o.length || v - o[o.length - 1] > 12) o.push(v); });
    return o;
  }
  function lampPostStatic(e, x, z) {
    var g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.07, 0.1, 6, 6), e.lamp, 0, 3, 0));
    g.add(bx(1.2, 0.08, 0.12, e.lamp, -0.55, 5.95, 0));
    g.add(bx(0.5, 0.12, 0.28, e.bulb, -1.05, 5.86, 0));
    g.position.set(x, 0, z);
    return g;
  }

  function animateMahalla(m, dt, time) {
    if (!m) return;
    var u = m.userData;
    u.walkers.forEach(function (w) {
      var d = w.userData, p = d.path;
      w.position.x += d.dir * d.sp * dt;
      if (w.position.x > p.x1) w.position.x = p.x0; else if (w.position.x < p.x0) w.position.x = p.x1;
      var phase=time*d.sp*4.8+(d.path.z+d.sp*17);
      walkPose(w,phase,.44+.06*Math.sin(w.position.z));
      w.position.y=(d.path.z > 0 ? .12 : .10)+Math.abs(Math.sin(phase))*.026;
      w.rotation.z=Math.sin(phase)*.028;
    });
    u.kids.forEach(function (k) {
      var d = k.userData, a = time * d.sp + d.ph;
      k.position.set(d.c.x + Math.cos(a) * d.r, Math.abs(Math.sin(time * 7 + d.ph)) * 0.12, d.c.z + Math.sin(a) * d.r);
      k.rotation.y = -a;
      walkPose(k, time * 11 + d.ph, 0.7);
    });
    u.idlers.forEach(function (p) {
      var t = time + p.userData.idle;
      p.userData.arms[1].rotation.x = Math.max(0, Math.sin(t * 0.7)) * -0.9;   // qo'l silkitish / gaplashish
      p.userData.arms[0].rotation.x = Math.sin(t * 0.5) * 0.15;
    });
    u.yard.forEach(function (a) { wanderStep(a, dt, time); });
    var hg = u.herdG;
    if (hg) {
      hg.x += hg.dir * hg.sp * dt;
      if (hg.x < -150) hg.x = 150;
      u.herd.forEach(function (a) {
        var o = a.userData.off, ph = time * 1.6 + (a.userData.ph || 0);
        a.position.set(hg.x + o.x * -hg.dir * -1 + Math.sin(ph * 0.5) * 0.15, 0, hg.z + o.z + Math.sin(ph * 0.3) * 0.2);
        if (a.userData.kind === 'human') { a.rotation.y = -Math.PI / 2; walkPose(a, time * 4, 0.45); }
        else {
          a.rotation.y = Math.PI;
          var st = a.userData.stride || 6;
          a.userData.legs.forEach(function (l, i) { l.rotation.z = Math.sin(time * st * 0.8 + (a.userData.ph || 0) + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.4; });
          if (a.userData.neck) a.userData.neck.rotation.z = -0.25 + Math.sin(time * 0.9 + (a.userData.ph || 0)) * 0.2;
          if (a.userData.tail) a.userData.tail.rotation.x = Math.sin(time * 10) * 0.5;
        }
      });
    }
    u.smokes.forEach(function (s) {
      var d = s.userData, t = (time * 0.18 + d.ph) % 1;
      s.position.set(d.base.x + t * 1.6, d.base.y + t * 5, d.base.z + Math.sin(t * 6 + d.ph) * 0.3);
      var sc = 0.6 + t * 2.2;
      s.scale.set(sc, sc, sc);
    });
    u.laundry.forEach(function (l) {
      l.userData.cl.forEach(function (c, i) { c.rotation.x = Math.sin(time * 2.2 + l.userData.ph + i * 0.7) * 0.25; });
    });
    u.cows.forEach(function (c) { wanderStep(c, dt, time); });
    u.cars.forEach(function (c) {
      var d = c.userData;
      c.position.x += d.dir * d.sp * dt;
      if (c.position.x > d.span / 2) c.position.x = -d.span / 2; else if (c.position.x < -d.span / 2) c.position.x = d.span / 2;
      if (d.wheels) d.wheels.forEach(function (wp) { wp.rotation.z -= d.sp * dt / (d.kind === 'cart' ? 0.45 : (d.wheelRadius || 0.34)); });
      if (d.kind === 'cart') {
        d.legs.forEach(function (l, i) { l.rotation.z = Math.sin(time * 6 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.4; });
        d.neck.rotation.z = Math.sin(time * 3) * 0.06;
      }
    });
  }

  /* ---------------- Yig'ish ---------------- */
  function build(L, hovli, demoCenter) {
    var root = new THREE.Group();
    root.name = 'environment';
    var S = Math.max(L.W, L.D);
    var R = Math.max(220, S * 4);
    root.add(buildSky());
    root.add(buildHills(R));
    var clouds = buildClouds(R);
    root.add(clouds);
    var birds = buildBirds(L);
    root.add(birds);
    var mahalla = buildMahalla(L, demoCenter);
    root.add(mahalla);
    if (window.HovliRural) root.add(HovliRural.fieldRows(L.W,L.D));
    var life = buildStreetLife(L);
    root.add(life);
    var roadTrees = buildRoadsideTrees(L); root.add(roadTrees);
    // tungi yorug'lik: hovli ichida va ko'chada 2 ta nuqtali chiroq (mobil uchun cheklangan)
    var lights = [];
    var l1 = new THREE.PointLight(0xffc77a, 0, S * 1.2, 2); l1.position.set(0, 4.5, L.D / 2 - 6); l1.visible = false;
    var l2 = new THREE.PointLight(0xffd68a, 0, 26, 2); l2.position.set(L.gate.x, 5.5, L.D / 2 + 2); l2.visible = false;
    var h = L.items.house;
    if (h) {
      if (h.rot) l1.position.set(h.ax1 + 1, 3.2, h.z);
      else l1.position.set(h.x, 3.2, h.ayvonZ0 - 1);
    }
    root.add(l1, l2); lights.push(l1, l2);
    if (demoCenter && mahalla.userData.destinations) {
      [0,1].forEach(function(i){
        var at=mahalla.userData.destinations[i], light=new THREE.PointLight(i?0xe4efff:0xffd99c,0,23,2);
        light.position.set(at.x,5.4,at.z); light.visible=false; light.userData.nightPower=i?38:32;
        root.add(light); lights.push(light);
      });
    }
    // o'z hovlimizdagi hayvonlar (models.js makeAnimal orqali yaratilgan)
    if (hovli) {
      var rr = (function () { var sd = 99; return function () { sd = (sd * 9301 + 49297) % 233280; return sd / 233280; }; })();
      hovli.traverse(function (o) {
        if (o.userData && o.userData.yardAnimal) { wanderInit(o, o.position.clone(), o.userData.yardR || 1.2, rr); mahalla.userData.yard.push(o); }
      });
    }
    root.userData = { clouds: clouds, birds: birds, life: life, lights: lights, R: R, mahalla: mahalla, roadTrees: roadTrees };
    return root;
  }

  /** Jonli animatsiya (bulut, qushlar, harakatlanuvchi mashina). dt — soniya. */
  function animate(env, dt, time) {
    if (!env) return;
    var ud = env.userData;
    ud.clouds.children.forEach(function (c) {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > ud.R) c.position.x = -ud.R;
    });
    ud.birds.children.forEach(function (b, i) {
      var p = b.userData, a = time * 0.34 + p.phase + .82;
      b.position.set(Math.cos(a)*p.r, p.h+Math.sin(a*2)*.52, p.z+Math.sin(a)*p.r*.44);
      b.rotation.y=Math.atan2(-.44*Math.cos(a),-Math.sin(a));
      var flap=Math.sin(time*10+i*.85)*(.45+.30*Math.sin(time*.85+i)**2);
      p.wl.rotation.x=flap; p.wr.rotation.x=-flap;
    });
    ud.roadTrees.children.forEach(function (t) {
      if (!t.isGroup) return;
      t.rotation.z = Math.sin(time*1.05+t.userData.phase)*.043;
      t.rotation.x = Math.sin(time*.77+t.userData.phase)*.026;
    });
    animateMahalla(ud.mahalla, dt, time);
    var lu = ud.life.userData;
    if (lu.moving) {
      lu.moving.position.x -= 4.6 * dt;
      if (lu.moving.userData.wheels) lu.moving.userData.wheels.forEach(function (wp) { wp.rotation.z -= 4.6 * dt / (lu.moving.userData.wheelRadius || 0.34); });
      if (lu.moving.position.x < -lu.span / 2) lu.moving.position.x = lu.span / 2;
    }
  }

    /** models.js uchun: hovlidagi jonli hayvon */
  function makeAnimal(kind, v) {
    var e = materials();
    var a = kind === 'cow' ? cowModel(e, v || 0) : kind === 'sheep' ? sheepModel(e, v || 0) : kind === 'hen' ? henModel(e, v || 0) : dogModel(e);
    a.userData.yardAnimal = true;
    return a;
  }

  window.HovliEnv = { mergeStatic: mergeStatic, makeHuman: function (o) { return human(materials(), o || {}); }, mats: materials, build: build, animate: animate, applyTime: applyTime, TIMES: TIMES, makeAnimal: makeAnimal, makeGentra: function () { return localCar(materials(), 'Gentra', 0); } };
})();
