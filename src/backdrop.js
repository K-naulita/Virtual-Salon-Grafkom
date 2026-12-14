// Latar 360°: foto panorama (format equirectangular, rasio 2:1) dipasang pada kubah yang punya
// lantai datar (GroundedSkybox), sehingga lantai di foto terlihat sejajar dengan lantai 3D.
// Selain latar, dibuat kursi salon dan bidang lantai transparan yang hanya menampilkan bayangan.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { GroundedSkybox } from 'three/addons/objects/GroundedSkybox.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Panorama salon pastel 4096x2048, berpusat di kursi. Dengan rotY = Math.PI, cermin ada di depan wajah avatar
// (arah +z, di belakang kamera default) dan dinding rak + tanaman ada di belakang avatar.
// height = tinggi "kamera" panorama (m); rotY = putar panorama (radian): 0 = cermin di belakang avatar.
const PANORAMA = { file: 'assets/bg/salon-pastel.jpg', height: 1.3, rotY: Math.PI };

export class Backdrop {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.pickables = [];
    this.buildChair();
    this.buildShadowCatcher();
  }

  async load() {
    let tex;
    if (/\.hdr$/i.test(PANORAMA.file)) {
      tex = await new HDRLoader().loadAsync(PANORAMA.file);         // HDR: rentang cahaya tinggi
    } else {
      tex = await new THREE.TextureLoader().loadAsync(PANORAMA.file); // JPG/PNG biasa
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.anisotropy = 8;
    tex.mapping = THREE.EquirectangularReflectionMapping;
    // kubah panorama dengan lantai datar; height = tinggi kamera saat panorama dipotret
    const sky = new GroundedSkybox(tex, PANORAMA.height, 14, 96);
    sky.position.y = PANORAMA.height - 0.001;
    sky.rotation.y = PANORAMA.rotY;
    this.group.add(sky);
    // panorama yang sama menjadi sumber cahaya & pantulan (image-based lighting)
    this.scene.environment = tex;
    this.scene.environmentRotation.y = PANORAMA.rotY;
  }

  buildShadowCatcher() {
    const m = new THREE.Mesh(new THREE.CircleGeometry(2.2, 64), new THREE.ShadowMaterial({ opacity: 0.32 }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.002; m.receiveShadow = true;
    this.group.add(m);
  }

  buildChair() {
    const chair = new THREE.Group();
    const chrome = new THREE.MeshStandardMaterial({ color: '#d9b4b0', metalness: 1, roughness: 0.22 });
    const leather = new THREE.MeshPhysicalMaterial({ color: '#9a5a6c', roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.35, sheen: 0.3, sheenColor: new THREE.Color('#ffccd8') });
    const add = (geo, mat, x, y, z) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); chair.add(o); return o; };
    add(new THREE.CylinderGeometry(0.32, 0.34, 0.04, 48), chrome, 0, 0.02, 0);
    add(new THREE.CylinderGeometry(0.05, 0.07, 0.42, 24), chrome, 0, 0.25, 0);
    add(new RoundedBoxGeometry(0.56, 0.12, 0.52, 4, 0.05), leather, 0, 0.52, -0.02);
    add(new RoundedBoxGeometry(0.5, 0.62, 0.1, 4, 0.05), leather, 0, 0.9, -0.26).rotation.x = -0.1;
    for (const s of [-1, 1]) {
      add(new RoundedBoxGeometry(0.08, 0.07, 0.46, 3, 0.03), leather, s * 0.33, 0.72, 0);
      add(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 12), chrome, s * 0.33, 0.62, 0.15);
    }
    const foot = add(new THREE.TorusGeometry(0.16, 0.012, 10, 32, Math.PI), chrome, 0, 0.2, 0.18);
    foot.rotation.x = -Math.PI / 2;
    chair.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.userData.pick = 'chair'; } });
    this.group.add(chair);
    this.chair = chair;
    this.pickables.push(...chair.children);
  }
}
