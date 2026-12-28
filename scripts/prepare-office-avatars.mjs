// Source: Quaternius Universal Base Characters [Standard], CC0 1.0.
// Inputs are the selected original glTF, BIN and PNG files described in docs/3D-ASSETS.md.
// This tool emits self-contained GLBs; no texture or decoder CDN is needed at runtime.
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { Color, Matrix4, Object3D, Quaternion, Vector3 } from "three";

const input = path.resolve(process.argv[2] ?? ".local/assets/selected");
const output = path.resolve("apps/dashboard/public/models/employees");
await fs.mkdir(output, { recursive: true });
const license = await fs.readFile(
  path.join(input, "License_Standard.txt"),
  "utf8",
);
if (!license.includes("CC0 1.0"))
  throw new Error("The source license must explicitly grant CC0 1.0.");
await fs.writeFile(path.join(output, "LICENSE-Quaternius.txt"), license);

const variants = [
  {
    id: "nix",
    gender: "Male",
    hair: "Hair_SimpleParted",
    shirt: "#586e60",
    pants: "#324a48",
    hairColor: "#745742",
    light: true,
  },
  {
    id: "researcher",
    gender: "Male",
    hair: "Hair_Buzzed",
    shirt: "#688f87",
    pants: "#394a4c",
    hairColor: "#292b28",
    light: false,
  },
  {
    id: "sales",
    gender: "Male",
    hair: "Hair_SimpleParted",
    shirt: "#7f9ebd",
    pants: "#404958",
    hairColor: "#4b352b",
    light: false,
    beard: true,
  },
  {
    id: "creator",
    gender: "Female",
    hair: "Hair_Buns",
    shirt: "#a691b1",
    pants: "#414959",
    hairColor: "#4a3331",
    light: false,
  },
  {
    id: "analyst",
    gender: "Female",
    hair: "Hair_Long",
    shirt: "#929d78",
    pants: "#4b4e44",
    hairColor: "#815d43",
    light: true,
  },
];

function accessorValues(gltf, binary, index) {
  const a = gltf.accessors[index];
  const v = gltf.bufferViews[a.bufferView];
  const dimensions = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type];
  const width = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }[a.componentType];
  if (!width || !dimensions) throw new Error("Unsupported accessor format.");
  const read = {
    5121: "readUInt8",
    5123: "readUInt16LE",
    5125: "readUInt32LE",
    5126: "readFloatLE",
  }[a.componentType];
  return Array.from({ length: a.count * dimensions }, (_, i) =>
    binary[read](
      (v.byteOffset ?? 0) +
        (a.byteOffset ?? 0) +
        Math.floor(i / dimensions) * (v.byteStride ?? dimensions * width) +
        (i % dimensions) * width,
    ),
  );
}

const reports = [];
for (const variant of variants) {
  const gltf = JSON.parse(
    await fs.readFile(
      path.join(input, `Superhero_${variant.gender}_FullBody.gltf`),
      "utf8",
    ),
  );
  const original = await fs.readFile(path.join(input, gltf.buffers[0].uri));
  const chunks = [original];
  let binaryLength = original.length;
  function append(bytes) {
    const padding = (4 - (binaryLength % 4)) % 4;
    if (padding) {
      chunks.push(Buffer.alloc(padding));
      binaryLength += padding;
    }
    const index = gltf.bufferViews.length;
    gltf.bufferViews.push({
      buffer: 0,
      byteOffset: binaryLength,
      byteLength: bytes.length,
    });
    chunks.push(bytes);
    binaryLength += bytes.length;
    return index;
  }
  function indices(values) {
    const buffer = Buffer.alloc(values.length * 2);
    values.forEach((value, i) => buffer.writeUInt16LE(value, i * 2));
    const index = gltf.accessors.length;
    gltf.accessors.push({
      bufferView: append(buffer),
      componentType: 5123,
      count: values.length,
      type: "SCALAR",
    });
    return index;
  }
  function floatAccessor(values, type) {
    const buffer = Buffer.alloc(values.length * 4);
    values.forEach((value, i) => buffer.writeFloatLE(value, i * 4));
    const bounds =
      type === "VEC3"
        ? {
            min: [0, 1, 2].map((axis) =>
              Math.min(...values.filter((_, i) => i % 3 === axis)),
            ),
            max: [0, 1, 2].map((axis) =>
              Math.max(...values.filter((_, i) => i % 3 === axis)),
            ),
          }
        : {};
    const index = gltf.accessors.length;
    gltf.accessors.push({
      bufferView: append(buffer),
      componentType: 5126,
      count: values.length / { VEC3: 3, VEC4: 4 }[type],
      type,
      ...bounds,
    });
    return index;
  }
  function material(name, color, roughness = 0.83) {
    const index = gltf.materials.length;
    gltf.materials.push({
      name,
      doubleSided: false,
      pbrMetallicRoughness: {
        baseColorFactor: [...new Color(color).toArray(), 1],
        metallicFactor: 0,
        roughnessFactor: roughness,
      },
    });
    return index;
  }

  // Keep the authored face/eyes, rig and detailed body topology. Give torso,
  // sleeves, trousers and footwear distinct fabric materials instead of skin.
  const body = gltf.meshes.at(-1).primitives[0];
  const positions = accessorValues(gltf, original, body.attributes.POSITION);
  const sourceIndices = accessorValues(gltf, original, body.indices);
  const region = (x, y) =>
    y < 0.14
      ? 3
      : y < 0.96
        ? 2
        : y > 1.54 || Math.abs(x) > 0.74 || (y > 1.47 && Math.abs(x) < 0.08)
          ? 0
          : 1;
  const groups = [[], [], [], []];
  for (let i = 0; i < sourceIndices.length; i += 3) {
    const triangle = sourceIndices.slice(i, i + 3);
    const x = triangle.reduce((sum, j) => sum + positions[j * 3], 0) / 3;
    const y = triangle.reduce((sum, j) => sum + positions[j * 3 + 1], 0) / 3;
    groups[region(x, y)].push(...triangle);
  }
  const materials = [
    body.material,
    material("Office fabric / shirt", variant.shirt),
    material("Office fabric / trousers", variant.pants),
    material(
      "Leather / shoes",
      variant.id === "nix" ? "#6b5140" : "#dbd9ce",
      0.6,
    ),
  ];
  const attributes = { ...body.attributes };
  delete attributes.COLOR_0;
  delete attributes.COLOR_1;
  delete attributes.TEXCOORD_1;
  gltf.meshes.at(-1).primitives = groups
    .map((values, i) => ({
      attributes,
      indices: indices(values),
      material: materials[i],
    }))
    .filter((primitive) => gltf.accessors[primitive.indices].count > 0);
  delete gltf.materials[0].normalTexture;
  gltf.materials[0].pbrMetallicRoughness.baseColorFactor = [
    ...new Color(variant.hairColor).toArray(),
    1,
  ];
  delete gltf.materials[body.material].pbrMetallicRoughness
    .metallicRoughnessTexture;
  gltf.materials[body.material].pbrMetallicRoughness.roughnessFactor = 0.64;
  for (const mesh of gltf.meshes)
    for (const primitive of mesh.primitives) {
      delete primitive.attributes.COLOR_0;
      delete primitive.attributes.COLOR_1;
      delete primitive.attributes.TEXCOORD_1;
    }

  const objects = gltf.nodes.map((node) => {
    const object = new Object3D();
    if (node.translation) object.position.fromArray(node.translation);
    if (node.rotation) object.quaternion.fromArray(node.rotation);
    if (node.scale) object.scale.fromArray(node.scale);
    if (node.matrix) {
      object.matrix.fromArray(node.matrix);
      object.matrix.decompose(object.position, object.quaternion, object.scale);
    }
    return object;
  });
  gltf.nodes.forEach((node, i) =>
    node.children?.forEach((child) => objects[i].add(objects[child])),
  );
  const root = new Object3D();
  gltf.scenes[gltf.scene ?? 0].nodes.forEach((index) =>
    root.add(objects[index]),
  );
  root.updateMatrixWorld(true);
  const headIndex = gltf.nodes.findIndex((node) => node.name === "Head");
  async function addHair(name) {
    const hair = JSON.parse(
      await fs.readFile(path.join(input, `${name}.gltf`), "utf8"),
    );
    const data = await fs.readFile(path.join(input, hair.buffers[0].uri));
    const bufferStart = append(data);
    const baseOffset = gltf.bufferViews[bufferStart].byteOffset;
    const viewOffset = gltf.bufferViews.length;
    for (const view of hair.bufferViews)
      gltf.bufferViews.push({
        ...view,
        buffer: 0,
        byteOffset: baseOffset + (view.byteOffset ?? 0),
      });
    const accessorOffset = gltf.accessors.length;
    for (const accessor of hair.accessors)
      gltf.accessors.push({
        ...accessor,
        bufferView: accessor.bufferView + viewOffset,
      });
    const textureIndex =
      variant.gender === "Female"
        ? material("Temporary hair", variant.hairColor)
        : 0;
    if (variant.gender === "Female")
      gltf.materials[textureIndex] = structuredClone(gltf.materials[0]);
    const hairMesh = gltf.meshes.length;
    gltf.meshes.push({
      name,
      primitives: hair.meshes[0].primitives.map((primitive) => ({
        attributes: Object.fromEntries(
          Object.entries(primitive.attributes).map(([key, value]) => [
            key,
            value + accessorOffset,
          ]),
        ),
        indices: primitive.indices + accessorOffset,
        material: textureIndex,
      })),
    });
    const node = hair.nodes.find((node) => node.mesh !== undefined);
    const matrix = new Matrix4().compose(
      new Vector3().fromArray(node.translation ?? [0, 0, 0]),
      new Quaternion().fromArray(node.rotation ?? [0, 0, 0, 1]),
      new Vector3().fromArray(node.scale ?? [1, 1, 1]),
    );
    matrix.premultiply(objects[headIndex].matrixWorld.clone().invert());
    const index = gltf.nodes.length;
    gltf.nodes.push({ name, mesh: hairMesh, matrix: matrix.toArray() });
    gltf.nodes[headIndex].children = [
      ...(gltf.nodes[headIndex].children ?? []),
      index,
    ];
  }
  await addHair(variant.hair);
  if (variant.beard) await addHair("Hair_Beard");

  // Small tailored collar and placket, bound to the torso's existing skeleton.
  const collar = material("Cotton collar", "#e9e4d7");
  const triangles = [
    -0.075, 1.5, 0.085, -0.045, 1.405, 0.115, -0.16, 1.46, 0.105, 0.075, 1.5,
    0.085, 0.16, 1.46, 0.105, 0.045, 1.405, 0.115,
  ];
  const joint = gltf.skins[0].joints.findIndex(
    (index) => gltf.nodes[index].name === "spine_03",
  );
  const jointBuffer = Buffer.alloc(6 * 4 * 2);
  for (let i = 0; i < 6; i++) jointBuffer.writeUInt16LE(joint, i * 8);
  const jointAccessor = gltf.accessors.length;
  gltf.accessors.push({
    bufferView: append(jointBuffer),
    componentType: 5123,
    count: 6,
    type: "VEC4",
  });
  const meshIndex = gltf.meshes.length;
  gltf.meshes.push({
    name: "Tailored cotton collar",
    primitives: [
      {
        attributes: {
          POSITION: floatAccessor(triangles, "VEC3"),
          JOINTS_0: jointAccessor,
          WEIGHTS_0: floatAccessor(
            Array.from({ length: 24 }, (_, i) => (i % 4 === 0 ? 1 : 0)),
            "VEC4",
          ),
        },
        material: collar,
      },
    ],
  });
  const collarNode = gltf.nodes.length;
  gltf.nodes.push({ name: "Office collar", mesh: meshIndex, skin: 0 });
  gltf.scenes[gltf.scene ?? 0].nodes.push(collarNode);

  // Relax the original T-pose. A neutral static pose does not imply a live
  // employee status. Procedural motion is applied only for known states later.
  for (const side of ["l", "r"])
    for (const name of [`upperarm_${side}`, `lowerarm_${side}`]) {
      const index = gltf.nodes.findIndex((node) => node.name === name);
      const object = objects[index];
      const child = object.children.find(
        (child) => child.position.length() > 0.05,
      );
      if (!child) continue;
      root.updateMatrixWorld(true);
      const origin = object.getWorldPosition(new Vector3());
      const direction = child
        .getWorldPosition(new Vector3())
        .sub(origin)
        .normalize();
      const target = new Vector3(
        (side === "l" ? 1 : -1) * 0.09,
        -0.98,
        -0.09,
      ).normalize();
      const rotation = new Quaternion()
        .setFromUnitVectors(direction, target)
        .multiply(object.getWorldQuaternion(new Quaternion()));
      const parent =
        object.parent?.getWorldQuaternion(new Quaternion()) ?? new Quaternion();
      object.quaternion.copy(parent.invert().multiply(rotation));
      gltf.nodes[index].rotation = object.quaternion.toArray();
    }

  const used = new Set();
  function slots(material) {
    return [
      material.pbrMetallicRoughness?.baseColorTexture,
      material.pbrMetallicRoughness?.metallicRoughnessTexture,
      material.normalTexture,
      material.occlusionTexture,
      material.emissiveTexture,
    ].filter(Boolean);
  }
  gltf.materials.forEach((material) =>
    slots(material).forEach((slot) => used.add(slot.index)),
  );
  const textures = [],
    images = [],
    remap = new Map();
  for (const index of used) {
    const texture = gltf.textures[index];
    const image = gltf.images[texture.source];
    let filename = image.uri.replace("_png.png", ".png");
    if (
      filename.includes(`T_Superhero_${variant.gender}`) &&
      !filename.includes("Normal")
    )
      filename =
        variant.gender === "Male"
          ? variant.light
            ? "T_Superhero_Male_Ligh.png"
            : "T_Superhero_Male_Dark.png"
          : variant.light
            ? "T_Superhero_Female_Light_BaseColor.png"
            : "T_Superhero_Female_Dark_BaseColor.png";
    const bytes = await sharp(path.join(input, filename))
      .resize({
        width: 512,
        height: 512,
        fit: "inside",
        withoutEnlargement: true,
      })
      .png({ compressionLevel: 9 })
      .toBuffer();
    const source = images.length;
    images.push({
      bufferView: append(bytes),
      mimeType: "image/png",
      name: filename,
    });
    remap.set(index, textures.length);
    textures.push({ ...texture, source });
  }
  gltf.materials.forEach((material) =>
    slots(material).forEach((slot) => {
      slot.index = remap.get(slot.index);
    }),
  );
  gltf.images = images;
  gltf.textures = textures;
  const scene = gltf.scenes[gltf.scene ?? 0];
  const wrapper = gltf.nodes.length;
  gltf.nodes.push({
    name: `${variant.id} / office proportions`,
    children: [...scene.nodes],
    scale: variant.gender === "Male" ? [0.86, 0.96, 0.94] : [0.96, 0.96, 0.96],
  });
  scene.nodes = [wrapper];
  delete gltf.animations;
  gltf.asset.extras = {
    creator: "Quaternius",
    license: "CC0-1.0",
    source: "Universal Base Characters [Standard]",
    modifications:
      "512px textures, office material regions, collar, hairstyles, neutral pose and proportion adjustment for Nix.",
  };
  const binary = Buffer.concat(chunks);
  gltf.buffers = [{ byteLength: binary.length }];
  const json = Buffer.from(JSON.stringify(gltf));
  const jsonPadding = Buffer.alloc((4 - (json.length % 4)) % 4, 0x20);
  const binaryPadding = Buffer.alloc((4 - (binary.length % 4)) % 4);
  const header = Buffer.alloc(12),
    j = Buffer.alloc(8),
    b = Buffer.alloc(8);
  header.writeUInt32LE(0x46546c67);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(
    12 +
      8 +
      json.length +
      jsonPadding.length +
      8 +
      binary.length +
      binaryPadding.length,
    8,
  );
  j.writeUInt32LE(json.length + jsonPadding.length);
  j.writeUInt32LE(0x4e4f534a, 4);
  b.writeUInt32LE(binary.length + binaryPadding.length);
  b.writeUInt32LE(0x004e4942, 4);
  const bytes = Buffer.concat([
    header,
    j,
    json,
    jsonPadding,
    b,
    binary,
    binaryPadding,
  ]);
  await fs.writeFile(path.join(output, `${variant.id}.glb`), bytes);
  reports.push({
    file: `${variant.id}.glb`,
    bytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    source: `Superhero_${variant.gender}_FullBody.gltf`,
    hair: variant.hair,
  });
}
await fs.writeFile(
  path.join(output, "manifest.json"),
  JSON.stringify(
    {
      license: "CC0-1.0",
      creator: "Quaternius",
      source: "https://quaternius.com/packs/universalbasecharacters.html",
      models: reports,
    },
    null,
    2,
  ) + "\n",
);
console.log(reports.map(({ file, bytes }) => ({ file, bytes })));
