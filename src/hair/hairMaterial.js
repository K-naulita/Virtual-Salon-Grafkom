// Shader rambut untuk MESH PADAT (dibangun di atas MeshStandardMaterial lewat onBeforeCompile).
// Geometri rambut hanya berupa gumpalan halus; kesan "helai" dibuat di sini:
//  - warna akar -> ujung (gradasi/ombre) + variasi warna antar-gumpalan,
//  - serat halus memanjang searah gumpalan (tekstur serat, kontras rendah),
//  - kilau anisotropik Kajiya-Kay dua lobus (Scheuermann 2004) mengikuti arah sisir
//    (atribut aTangent) -> pita kilau melintang khas rambut,
// Mesh tertutup & buram (opaque): tidak perlu alpha/transparansi -> rapi dan ringan.
import * as THREE from 'three';
import { strandTexture } from '../textures.js';

// Uniform bersama untuk semua bagian rambut (warna, kilau, dst.).
export function createHairUniforms() {
  return {
    uRoot: { value: new THREE.Color('#1c1613') },
    uTip: { value: new THREE.Color('#b67c3e') },   // warna ujung (gradasi)
    uOmbre: { value: 0 },                          // 0 = tanpa gradasi, 1 = gradasi
    uShine: { value: 0.8 },
    uStrandTex: { value: strandTexture() },
    uTone: { value: 1.0 },                         // kekuatan variasi warna (0 = seragam)
    uSpec1: { value: new THREE.Color(1, 0.97, 0.92) },
    // penyesuaian khusus mode cermin (diisi oleh faceCam.js)
    uMirror: { value: 0 },
    uLift: { value: 0 },                           // naikkan garis rambut ke dahi pengguna (m)
    uHeadPos: { value: new THREE.Vector3() },
  };
}

// Material rambut (dipakai bersama oleh semua bagian/mesh rambut satu gaya).
export function createHairMaterial(shared = createHairUniforms()) {
  const uniforms = { ...shared };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0, envMapIntensity: 0.35 });
  mat.userData.uniforms = uniforms;

  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec3 aTangent; attribute vec3 aHair; attribute float aAO; attribute vec3 aShellN;
varying vec3 vHairT; varying vec3 vHair; varying float vAO; varying vec3 vShellN;
uniform float uMirror; uniform float uLift; uniform vec3 uHeadPos; varying vec3 vFit;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
vFit = vec3( 0.0 );
if ( uMirror > 0.5 ) {
  vec3 h = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz - uHeadPos;
  vFit = h;                                             // posisi asli, dipakai untuk memotong rambut dalam
  h.x *= 1.0 - 0.16 * smoothstep( -0.03, -0.20, h.y );  // rambut panjang jatuh lebih rapat, tidak mengembang
  h.y += uLift * smoothstep( -0.03, 0.05, h.y );        // dahi & puncak kepala mengikuti pengguna
  mvPosition = viewMatrix * vec4( uHeadPos + h, 1.0 );
  gl_Position = projectionMatrix * mvPosition;
}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vHairT = normalize( ( modelViewMatrix * vec4( aTangent, 0.0 ) ).xyz );
vShellN = normalize( normalMatrix * aShellN );
vHair = aHair; vAO = aAO;`);

    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
uniform vec3 uRoot; uniform vec3 uTip; uniform float uOmbre; uniform vec3 uSpec1;
uniform float uShine; uniform float uTone; uniform sampler2D uStrandTex;
varying vec3 vHairT; varying vec3 vHair; varying float vAO; varying vec3 vShellN;
uniform float uMirror; varying vec3 vFit;
float hairFiber;   // nilai serat di piksel ini (dipakai warna & kilau)
float strandSpec( vec3 T, vec3 H, float e ) {
  float d = dot( T, H );
  float s = sqrt( max( 0.0, 1.0 - d * d ) );
  return smoothstep( -1.0, 0.0, d ) * pow( s, e );
}
vec3 hairKajiyaKay( vec3 L, vec3 lightCol, vec3 Ngeo, vec3 V, vec3 albedo ) {
  // Kilau dihitung dengan normal "cangkang" (permukaan rambut secara keseluruhan), bukan normal
  // tiap gumpalan -> pita kilau menyambung mulus melintasi gumpalan, tidak bertambal-tambal.
  vec3 N = normalize( mix( Ngeo, normalize( vShellN ), 0.85 ) );
  vec3 T = normalize( vHairT - N * dot( vHairT, N ) );
  vec3 T1 = normalize( T + N * 0.08 );     // lobus 1: putih, sempit
  vec3 T2 = normalize( T - N * 0.12 );     // lobus 2: berwarna, lebar
  vec3 H = normalize( L + V );
  float s1 = strandSpec( T1, H, 40.0 );
  float s2 = strandSpec( T2, H, 10.0 );
  float wrap = clamp( dot( N, L ) * 0.6 + 0.4, 0.0, 1.0 );
  // serat hanya sedikit mengubah KEKUATAN kilau (bukan posisinya) -> garis-garis halus di pita kilau
  float fib = 0.75 + 0.5 * hairFiber;
  return lightCol * wrap * ( s1 * uSpec1 * 0.12 + s2 * albedo * 0.35 ) * fib * uShine;
}`)
      // v16: normal diperhalus ke arah "cangkang" rambut -> gumpalan tidak tampak sebagai potongan terpisah
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
{
  vec3 shellN = normalize( vShellN );
  if ( ! gl_FrontFacing ) shellN = - shellN;
  normal = normalize( mix( normal, shellN, 0.9 ) );
  nonPerturbedNormal = normal;
}`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
{
  // mode cermin: lapisan belakang di balik rahang/leher tampak seperti lempengan datar -> dibuang
  if ( uMirror > 0.5 && vFit.z < -0.004 && vFit.y < -0.02 && abs( vFit.x ) < 0.085 ) discard;
  float t = vHair.x, rnd = vHair.y, around = vHair.z;
  // serat memanjang searah gumpalan (koordinat melingkar x panjang)
  vec4 sm = texture( uStrandTex, vec2( around * 1.5 + rnd * 7.0, t * 0.9 + rnd * 3.0 ) );
  vec4 sm2 = texture( uStrandTex, vec2( around * 4.0 + rnd * 3.0, t * 2.3 ) );
  hairFiber = sm.r * 0.6 + sm2.r * 0.4;
  vec3 col = mix( uRoot, uTip, uOmbre * smoothstep( 0.35, 0.85, t ) );
  col *= 1.0 + uTone * ( 0.02 * ( fract( rnd * 13.37 ) - 0.5 ) + 0.22 * ( hairFiber - 0.78 ) );
  diffuseColor.rgb = col * vAO;
}`)
      .replace('#include <lights_fragment_begin>', 'vec3 hairSpec = vec3( 0.0 );\n' + injectKK(THREE.ShaderChunk.lights_fragment_begin))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
reflectedLight.directSpecular += hairSpec * sqrt( vAO );`);
  };
  mat.customProgramCacheKey = () => 'salon-hair-mesh-v4';
  return { material: mat, uniforms };
}

// Sisipkan perhitungan Kajiya-Kay di dalam loop lampu arah (setelah bayangan dihitung)
function injectKK(chunk) {
  const anchor = 'getDirectionalLightInfo( directionalLight, directLight );';
  const i = chunk.indexOf(anchor);
  if (i < 0) return chunk;
  const callIdx = chunk.indexOf('RE_Direct( directLight', i);
  const end = chunk.indexOf(';', callIdx) + 1;
  return chunk.slice(0, end) +
    '\n\t\thairSpec += hairKajiyaKay( directLight.direction, directLight.color, geometryNormal, geometryViewDir, diffuseColor.rgb );' +
    chunk.slice(end);
}
