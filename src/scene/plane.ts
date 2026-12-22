import * as THREE from "three";

/** Warna dipakai apa adanya, tanpa konversi ruang warna. */
const tone = (hex: number) => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);

type Ring = THREE.Vector3[];

/** Menyambung deretan penampang menjadi satu kulit. Semua penampang berisi jumlah titik yang sama. */
function loft(rings: Ring[], uvOf?: (ring: number, point: number) => [number, number]): THREE.BufferGeometry {
  const count = rings[0]!.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  rings.forEach((ring, r) => {
    for (let i = 0; i <= count; i++) {
      const point = ring[i % count]!;
      positions.push(point.x, point.y, point.z);
      const [u, v] = uvOf ? uvOf(r, i) : [i / count, r / (rings.length - 1)];
      uvs.push(u, v);
    }
  });
  const row = count + 1;
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < count; i++) {
      const a = r * row + i;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      index.push(a, b, c, b, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  // Jahitan: titik pertama dan terakhir tiap penampang berimpit, jadi normalnya disamakan.
  const normal = geometry.getAttribute("normal") as THREE.BufferAttribute;
  for (let r = 0; r < rings.length; r++) {
    const a = r * row;
    const b = a + count;
    const x = normal.getX(a) + normal.getX(b);
    const y = normal.getY(a) + normal.getY(b);
    const z = normal.getZ(a) + normal.getZ(b);
    const length = Math.hypot(x, y, z) || 1;
    normal.setXYZ(a, x / length, y / length, z / length);
    normal.setXYZ(b, x / length, y / length, z / length);
  }
  return geometry;
}

/** Penampang sayap: profil simetris dengan tepi depan membulat dan tepi belakang tajam. */
function airfoil(x: number, y: number, leading: number, chord: number, thick: number, twist = 0, points = 22): Ring {
  const ring: Ring = [];
  const half = points / 2;
  for (let i = 0; i < points; i++) {
    const upper = i < half;
    const t = upper ? 1 - i / half : (i - half) / half;
    const c = t * t * (3 - 2 * t) * 0.35 + t * 0.65;
    const yt = 5 * thick * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4);
    const dz = c * chord;
    const dy = (upper ? yt : -yt * 0.8) * chord - Math.sin(twist) * dz;
    ring.push(new THREE.Vector3(x, y + dy, leading + dz));
  }
  return ring;
}

function ellipse(z: number, cy: number, rx: number, ry: number, points = 36): Ring {
  const ring: Ring = [];
  for (let i = 0; i < points; i++) {
    // Mulai dari perut pesawat supaya jahitan tekstur tersembunyi di bawah.
    const a = -Math.PI / 2 + (i / points) * Math.PI * 2;
    ring.push(new THREE.Vector3(Math.cos(a) * rx, cy + Math.sin(a) * ry, z));
  }
  return ring;
}

const LENGTH = 63;
const RADIUS = 2.95;

/** Tekstur badan pesawat: jendela, pintu, kaca kokpit, dan ekor zamrud dengan garis emas. */
function liveryTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 1024;
  const g = canvas.getContext("2d")!;
  // x = sepanjang badan (hidung di kiri), y = keliling (0 = perut, 0.25 = sisi kanan, 0.5 = punggung, 0.75 = sisi kiri).
  g.fillStyle = "#f4f3ef";
  g.fillRect(0, 0, 2048, 1024);
  const belly = g.createLinearGradient(0, 0, 0, 1024);
  belly.addColorStop(0, "#c9cdd0");
  belly.addColorStop(0.16, "#f4f3ef");
  belly.addColorStop(0.84, "#f4f3ef");
  belly.addColorStop(1, "#c9cdd0");
  g.fillStyle = belly;
  g.fillRect(0, 0, 2048, 1024);

  // Ekor: sapuan zamrud yang melengkung naik dari perut ke punggung.
  for (const side of [0, 1]) {
    g.save();
    if (side === 1) {
      g.translate(0, 1024);
      g.scale(1, -1);
    }
    g.fillStyle = "#0f4a39";
    g.beginPath();
    g.moveTo(2048, 0);
    g.lineTo(1500, 0);
    g.bezierCurveTo(1640, 150, 1700, 330, 1790, 512);
    g.lineTo(2048, 512);
    g.closePath();
    g.fill();
    g.strokeStyle = "#d9b36a";
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(1462, 0);
    g.bezierCurveTo(1602, 150, 1662, 330, 1752, 512);
    g.stroke();
    g.restore();
  }

  // Jendela kabin di kedua sisi, sedikit di atas garis tengah.
  const windowRow = (y: number) => {
    g.fillStyle = "#1b2a33";
    for (let x = 300; x < 1560; x += 15) {
      if ((x > 520 && x < 548) || (x > 960 && x < 990) || (x > 1380 && x < 1408)) continue;
      g.beginPath();
      g.roundRect(x, y - 5, 6.5, 10, 3);
      g.fill();
    }
    g.strokeStyle = "rgba(60, 70, 78, 0.55)";
    g.lineWidth = 2;
    for (const x of [262, 532, 973, 1392]) g.strokeRect(x, y - 14, 15, 44 * (y < 512 ? 1 : -1));
  };
  windowRow(256 + 26);
  windowRow(768 - 26);

  // Kaca kokpit di hidung.
  g.fillStyle = "#16242c";
  for (const [y0, dir] of [
    [512, -1],
    [512, 1],
  ] as const) {
    g.beginPath();
    g.moveTo(74, y0 + dir * 4);
    g.lineTo(112, y0 + dir * 4);
    g.lineTo(122, y0 + dir * 118);
    g.lineTo(96, y0 + dir * 150);
    g.lineTo(80, y0 + dir * 100);
    g.closePath();
    g.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = 8;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function glowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d")!;
  const fill = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fill.addColorStop(0, "rgba(255,255,255,1)");
  fill.addColorStop(0.18, "rgba(255,255,255,0.75)");
  fill.addColorStop(0.5, "rgba(255,255,255,0.16)");
  fill.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = fill;
  g.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
}

export type Aircraft = {
  group: THREE.Group;
  /** 0 = roda masuk, 1 = roda turun. */
  setGear: (down: number) => void;
  /** Lampu navigasi dan lampu pendaratan. night 0..1, landing 0..1. */
  setLights: (time: number, night: number, landing: number) => void;
  dispose: () => void;
};

/**
 * Pesawat berbadan lebar bermesin dua, dibentuk dari penampang-penampang. Hidung menghadap -Z,
 * satuannya meter, dan titik pusatnya di tengah badan.
 */
export function buildAircraft(): Aircraft {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const livery = liveryTexture();
  disposables.push(livery);

  const paint = new THREE.MeshStandardMaterial({ map: livery, roughness: 0.42, metalness: 0.08 });
  const white = new THREE.MeshStandardMaterial({ color: tone(0xf2f1ec), roughness: 0.45, metalness: 0.06 });
  const emerald = new THREE.MeshStandardMaterial({ color: tone(0x0f4a39), roughness: 0.4, metalness: 0.12 });
  const metal = new THREE.MeshStandardMaterial({ color: tone(0xb9bfc4), roughness: 0.3, metalness: 0.7 });
  const dark = new THREE.MeshStandardMaterial({ color: tone(0x14181b), roughness: 0.6, metalness: 0.2 });
  const gold = new THREE.MeshStandardMaterial({ color: tone(0xd9b36a), roughness: 0.35, metalness: 0.6 });
  disposables.push(paint, white, emerald, metal, dark, gold);

  // Badan: hidung membulat sedikit menunduk, ekor meruncing dan naik.
  const stations = 46;
  const body: Ring[] = [];
  for (let s = 0; s <= stations; s++) {
    const t = s / stations;
    const z = -LENGTH / 2 + t * LENGTH;
    let r = RADIUS;
    let cy = 0;
    if (t < 0.13) {
      const k = t / 0.13;
      r = RADIUS * Math.pow(Math.sin((k * Math.PI) / 2), 0.62);
      cy = -0.62 * (1 - k) * (1 - k);
    } else if (t > 0.66) {
      const k = (t - 0.66) / 0.34;
      r = RADIUS * (1 - 0.88 * k * k * (3 - 2 * k) * (0.55 + 0.45 * k));
      cy = 1.75 * k * k;
    }
    body.push(ellipse(z, cy, Math.max(0.05, r), Math.max(0.05, r * (t > 0.66 ? 1 + 0.12 * (t - 0.66) : 1))));
  }
  const fuselage = new THREE.Mesh(
    loft(body, (ring, point) => [ring / stations, point / 36]),
    paint,
  );
  group.add(fuselage);
  disposables.push(fuselage.geometry);

  // Sayap utama: menyapu ke belakang, meruncing, dan sedikit terangkat di ujung.
  const span = 30;
  for (const side of [-1, 1]) {
    const rings: Ring[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const x = side * (1.4 + t * (span - 1.4));
      const chord = 11.2 * (1 - t) ** 1.15 + 2.5;
      const leading = -7.2 + t * 17.2;
      const y = -1.35 + t * 2.4 + t * t * 1.1;
      rings.push(airfoil(x, y, leading, chord, 0.118 - 0.03 * t, 0.03 * (1 - t)));
    }
    // Ujung sayap melengkung ke atas.
    for (let i = 1; i <= 5; i++) {
      const t = i / 5;
      const x = side * (span + Math.sin((t * Math.PI) / 2) * 1.5);
      const y = -1.35 + 2.4 + 1.1 + (1 - Math.cos((t * Math.PI) / 2)) * 2.6;
      rings.push(airfoil(x, y, 10 + t * 2.4, 2.5 - 1.5 * t, 0.085));
    }
    if (side === 1) rings.reverse();
    const wing = new THREE.Mesh(loft(rings), white);
    group.add(wing);
    disposables.push(wing.geometry);

    // Mesin di bawah sayap.
    const engine = new THREE.Group();
    const profile = [
      [1.5, -3.3],
      [1.72, -3.0],
      [1.78, -1.8],
      [1.72, 0.2],
      [1.5, 1.7],
      [1.1, 2.8],
      [0.62, 3.2],
    ].map(([r, z]) => new THREE.Vector2(r!, z!));
    const shell = new THREE.Mesh(new THREE.LatheGeometry(profile, 28), white);
    shell.rotation.x = Math.PI / 2;
    const lip = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.11, 10, 28), metal);
    lip.position.z = -3.3;
    const fan = new THREE.Mesh(new THREE.CircleGeometry(1.46, 28), dark);
    fan.position.z = -3.1;
    fan.rotation.y = Math.PI;
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.9, 16), metal);
    spinner.rotation.x = -Math.PI / 2;
    spinner.position.z = -3.3;
    const exhaust = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.5, 16), dark);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.z = 3.6;
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.5, 4.6), white);
    pylon.position.set(0, 1.9, 0.9);
    engine.add(shell, lip, fan, spinner, exhaust, pylon);
    engine.position.set(side * 10.2, -3.35, -4.6);
    group.add(engine);
    for (const part of [shell, lip, fan, spinner, exhaust, pylon]) disposables.push(part.geometry);

    // Sayap ekor.
    const tail: Ring[] = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      tail.push(airfoil(side * (0.5 + t * 9.6), 1.9 + t * 0.9, 21.2 + t * 5.8, 5.6 * (1 - t) + 1.7, 0.095));
    }
    if (side === 1) tail.reverse();
    const stabiliser = new THREE.Mesh(loft(tail), white);
    group.add(stabiliser);
    disposables.push(stabiliser.geometry);
  }

  // Sirip tegak berwarna zamrud dengan lambang bintang.
  const fin: Ring[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const chord = 8.6 * (1 - t) + 3.1;
    const ring = airfoil(0, 0, 17.6 + t * 8.2, chord, 0.09);
    // Profil sayap diputar supaya berdiri tegak.
    fin.push(ring.map((point) => new THREE.Vector3(point.y, 2.2 + t * 10.4, point.z)));
  }
  const finMesh = new THREE.Mesh(loft(fin), emerald);
  group.add(finMesh);
  disposables.push(finMesh.geometry);
  for (const side of [-1, 1]) {
    const star = new THREE.Shape();
    for (let k = 0; k < 16; k++) {
      const r = k % 2 === 0 ? 1.45 : 1.45 * 0.7654;
      const a = (k * Math.PI) / 8;
      if (k === 0) star.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else star.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const hole = new THREE.Path();
    for (let k = 0; k < 16; k++) {
      const r = k % 2 === 0 ? 1.12 : 1.12 * 0.7654;
      const a = (k * Math.PI) / 8;
      if (k === 0) hole.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else hole.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    star.holes.push(hole);
    const emblem = new THREE.Mesh(new THREE.ShapeGeometry(star), gold);
    emblem.position.set(side * 0.37, 8.4, 24.4);
    emblem.rotation.y = (side * Math.PI) / 2;
    const gem = new THREE.Mesh(new THREE.CircleGeometry(0.62, 8), gold);
    gem.position.set(side * 0.37, 8.4, 24.4);
    gem.rotation.y = (side * Math.PI) / 2;
    group.add(emblem, gem);
    disposables.push(emblem.geometry, gem.geometry);
  }

  // Roda pendaratan.
  const gear = new THREE.Group();
  const wheel = new THREE.CylinderGeometry(0.62, 0.62, 0.42, 18);
  const strutShape = new THREE.CylinderGeometry(0.16, 0.16, 1, 10);
  disposables.push(wheel, strutShape);
  const leg = (x: number, z: number, height: number, pairs: number) => {
    const part = new THREE.Group();
    const strut = new THREE.Mesh(strutShape, metal);
    strut.scale.y = height;
    strut.position.y = -height / 2;
    part.add(strut);
    for (let p = 0; p < pairs; p++) {
      for (const side of [-1, 1]) {
        const tyre = new THREE.Mesh(wheel, dark);
        tyre.rotation.z = Math.PI / 2;
        tyre.position.set(side * 0.46, -height, (p - (pairs - 1) / 2) * 1.5);
        part.add(tyre);
      }
    }
    part.position.set(x, -2.2, z);
    gear.add(part);
  };
  leg(0, -24.5, 2.9, 1);
  leg(-5.4, 2.2, 3.0, 2);
  leg(5.4, 2.2, 3.0, 2);
  group.add(gear);

  // Lampu: titik cahaya yang selalu menghadap kamera.
  const glow = glowTexture();
  disposables.push(glow);
  const lamp = (color: number, size: number, x: number, y: number, z: number) => {
    const material = new THREE.SpriteMaterial({ map: glow, color: tone(color), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    const sprite = new THREE.Sprite(material);
    sprite.scale.setScalar(size);
    sprite.position.set(x, y, z);
    group.add(sprite);
    disposables.push(material);
    return sprite;
  };
  const tipY = -1.35 + 2.4 + 1.1 + 2.6;
  const red = lamp(0xff2a22, 2.3, -31.4, tipY, 12.6);
  const green = lamp(0x2bff7a, 2.3, 31.4, tipY, 12.6);
  const strobes = [lamp(0xffffff, 6, -31.5, tipY, 13.2), lamp(0xffffff, 6, 31.5, tipY, 13.2), lamp(0xffffff, 5, 0, 3.4, 31)];
  const beacons = [lamp(0xff3020, 5, 0, 3.4, -4), lamp(0xff3020, 5, 0, -3.3, 2)];
  const landing = [lamp(0xfff2d0, 9, -4.2, -1.6, -8.5), lamp(0xfff2d0, 9, 4.2, -1.6, -8.5), lamp(0xfff2d0, 7, 0, -4.4, -24.5)];

  return {
    group,
    setGear(down) {
      gear.visible = down > 0.01;
      gear.scale.y = Math.max(0.001, down);
      gear.position.y = (1 - down) * 1.1;
    },
    setLights(time, night, landingOn) {
      const steady = 0.35 + 0.65 * night;
      red.material.opacity = steady;
      green.material.opacity = steady;
      const cycle = time % 1.4;
      const strobe = cycle < 0.06 || (cycle > 0.16 && cycle < 0.22) ? 1 : 0;
      for (const item of strobes) item.material.opacity = strobe * (0.5 + 0.5 * night);
      const beat = (time + 0.7) % 1.4 < 0.09 ? 1 : 0;
      for (const item of beacons) item.material.opacity = beat * (0.45 + 0.55 * night);
      for (const item of landing) item.material.opacity = landingOn * (0.55 + 0.45 * night);
    },
    dispose() {
      for (const item of disposables) item.dispose();
    },
  };
}
