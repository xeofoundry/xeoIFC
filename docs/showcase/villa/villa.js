// xeoIFC showcase: a villa with pool, garden and terrain, modelled from ONE picture (villa.jpg): furnished, on a
// reinforced-concrete structure with footings, with wall and floor build-ups, rooms and building services.
// Run:  xeoifc run villa.js --root . --accept-terms        (writes villa.ifc into the current directory)
// Metres. x = east, y = north (the pool lies south of the house), z = up. Finished ground floor = 0, pool deck = -0.85.

// ------------------------------------------------------------------------------------------------ colours (r, g, b [, alpha])
const WHITE = [0.96, 0.95, 0.92], STONE = [0.76, 0.68, 0.55], TILE = [0.27, 0.28, 0.3], BLACK = [0.1, 0.1, 0.11];
const GLASS = [0.62, 0.78, 0.85, 0.3], SOLAR = [0.1, 0.16, 0.3, 0.75], PAVING = [0.9, 0.84, 0.74], GRAVEL = [0.8, 0.78, 0.73];
const WOOD = [0.62, 0.44, 0.27], FABRIC = [0.93, 0.9, 0.84], CUSHION = [0.98, 0.97, 0.94], LINEN = [0.85, 0.78, 0.68];
const GRASS = [0.36, 0.55, 0.2], LEAF = [0.22, 0.42, 0.16], CYPRESS = [0.13, 0.3, 0.13], LAVENDER = [0.55, 0.45, 0.7];
const BLOSSOM = [0.95, 0.95, 0.9], POT = [0.8, 0.62, 0.42], WATER = [0.2, 0.68, 0.86, 0.8], FLOOR = [0.88, 0.84, 0.78];
const STEEL = [0.75, 0.76, 0.78], WARM = [1.0, 0.85, 0.55], OAK = [0.75, 0.6, 0.42];
const ANTHRACITE = [0.2, 0.21, 0.23], FLOORTILE = [0.62, 0.63, 0.65], MIRROR = [0.78, 0.86, 0.9], ORANGE = [0.9, 0.55, 0.15];
const CONCRETE = [0.72, 0.72, 0.7], INSULATION = [0.96, 0.86, 0.45], COPING = [0.6, 0.61, 0.63], PARQUET = [0.72, 0.56, 0.38], SPACE = [0.45, 0.65, 0.9, 0.25];
const WASTE = [0.52, 0.43, 0.3], RAIN = [0.4, 0.44, 0.5], COLD = [0.2, 0.5, 0.92], HOT = [0.9, 0.22, 0.2], FLOW = [0.96, 0.5, 0.1], RETURN = [0.4, 0.32, 0.72];
const UFH = [0.95, 0.36, 0.22], CONDUIT = [0.95, 0.8, 0.15], POOLPIPE = [0.3, 0.3, 0.33];

// ------------------------------------------------------------------------------------------------ document
const Z1 = 3.3, Z2 = 6.5, H = 2.9;   // first floor, roof (top of the slab), finished floor to slab soffit
const SLAB = 0.3, FIN = 0.1;         // structural slabs, floor build-up on them (insulation, heated screed, finish)
const ZF = -0.9;                     // level of the foundation storey
const doc = await xeo.document.create({
  schema: 'IFC4', units: { length: 'm' }, project: { name: 'Villa from a picture' },
  stableGuids: 'xeoifc-showcase-villa',   // GlobalIds derive from type, name and owner: a re-run keeps them
  scaffold: { site: 'Garden', building: 'Villa', storeys: [{ name: 'Foundations', elevation: ZF },
    { name: 'Ground floor', elevation: 0 }, { name: 'First floor', elevation: Z1 }, { name: 'Roof', elevation: Z2 }] },
});
const SITE = doc.site, [SF, S0, S1, S2] = doc.storeys;
const base = (container) => container === SF ? [0, 0, -ZF] : [0, 0, 0];   // the foundation storey is modelled in world z

// ------------------------------------------------------------------------------------------------ geometry helpers
const r3 = (v) => Math.round(v * 1000) / 1000;
const box = (x0, y0, z0, x1, y1, z1) => ({ kind: 'box', origin: [r3(x0), r3(y0), r3(z0)], size: [r3(x1 - x0), r3(y1 - y0), r3(z1 - z0)] });
const cyl = (cx, cy, z0, radius, height) => ({ kind: 'extrusion', profile: { kind: 'circle', radius, center: [cx, cy] }, height, origin: [0, 0, z0] });
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
// A profile in a vertical plane, pushed through horizontally: prismY takes [x, z] points and runs from y0 to y1, prismX takes [y, z] points and runs from x0 to x1.
const prismY = (points, y0, y1) => ({ type: 'IfcExtrudedAreaSolid', profile: { kind: 'polygon', points }, depth: r3(y1 - y0),
  position: { location: [0, y1, 0], axis: [0, -1, 0], refDirection: [1, 0, 0] } });
const prismX = (points, x0, x1) => ({ type: 'IfcExtrudedAreaSolid', profile: { kind: 'polygon', points }, depth: r3(x1 - x0),
  position: { location: [x0, 0, 0], axis: [1, 0, 0], refDirection: [0, 1, 0] } });
// A rectangle with rectangular holes, extruded upwards (floors around columns).
const plate = ([x0, y0, x1, y1], holes, z0, z1) => holes.length === 0 ? box(x0, y0, z0, x1, y1, z1) : { kind: 'extrusion', height: r3(z1 - z0), origin: [0, 0, z0],
  profile: { type: 'IfcArbitraryProfileDefWithVoids', OuterCurve: { type: 'IfcPolyline', points: rect(x0, y0, x1, y1), closed: true },
    InnerCurves: holes.map((h) => ({ type: 'IfcPolyline', points: rect(...h), closed: true })) } };

// Meshes: a box (optionally tilted about the x axis at a pivot), a lathe (profile = [radius, z] pairs) and a merge.
function boxMesh(x0, y0, z0, x1, y1, z1, tilt = 0, py = y0, pz = z0) {
  const c = Math.cos(tilt), s = Math.sin(tilt), positions = [];
  for (const [x, y, z] of [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]])
    positions.push([r3(x), r3(py + (y - py) * c - (z - pz) * s), r3(pz + (y - py) * s + (z - pz) * c)]);
  return { kind: 'mesh', positions, indices: [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7] };
}
function lathe(profile, sides = 10, cx = 0, cy = 0) {
  const positions = [], indices = [], n = profile.length;
  for (const [radius, z] of profile)
    for (let j = 0; j < sides; j++) positions.push([r3(cx + radius * Math.cos(2 * Math.PI * j / sides)), r3(cy + radius * Math.sin(2 * Math.PI * j / sides)), r3(z)]);
  for (let i = 0; i + 1 < n; i++)
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j, b = i * sides + (j + 1) % sides, c = a + sides, d = b + sides;
      indices.push(a, b, d, a, d, c);
    }
  positions.push([cx, cy, profile[0][1]], [cx, cy, profile[n - 1][1]]);
  for (let j = 0; j < sides; j++)
    indices.push(n * sides, (j + 1) % sides, j, n * sides + 1, (n - 1) * sides + j, (n - 1) * sides + (j + 1) % sides);
  return { kind: 'mesh', positions, indices };
}
function merge(...meshes) {
  const positions = [], indices = [];
  for (const m of meshes) { const o = positions.length; positions.push(...m.positions); indices.push(...m.indices.map((i) => i + o)); }
  return { kind: 'mesh', positions, indices };
}

// One element from several coloured parts: element.add creates it with the first part, geometry.add appends the others.
const styles = new Map();
async function styleOf(color) {
  const key = color.join(' ');
  if (!styles.has(key)) styles.set(key, (await xeo.style.add({ name: 'colour ' + key,
    rendering: { surfaceColour: color.slice(0, 3), transparency: 1 - (color[3] ?? 1) } })).ref);
  return styles.get(key);
}
const addParts = async (ref, parts) => { for (const [item, color] of parts) await xeo.geometry.add({ target: ref, item, style: await styleOf(color) }); };
async function make(type, name, container, at, parts, more = {}) {
  const element = await xeo.element.add({ type, name, container, location: at, geometry: parts[0][0], color: parts[0][1], ...more });
  await addParts(element.ref, parts.slice(1));
  return element;
}
const solid = (type, name, container, item, color, more = {}) => make(type, name, container, base(container), [[item, color]], more);

// ------------------------------------------------------------------------------------------------ materials, types, quantities, systems
const materials = new Map(), types = new Map(), systems = new Map();
async function material(name, layers = null) {
  if (!materials.has(name)) materials.set(name, (await xeo.material.add(layers ? { name, kind: 'layerSet', layers } : { name })).ref);
  return materials.get(name);
}
// A type object carries what its occurrences share (material, load-bearing flag, strength class); the occurrences are assigned at the end.
async function typed(element, cls, name, predefinedType, psets, mat, attributes) {
  if (!types.has(name)) {
    const type = await xeo.type.add({ type: cls, name, predefinedType, ...(psets ? { psets } : {}) });
    if (mat) await xeo.material.assign({ targets: [type.ref], material: mat });
    if (attributes) await xeo.attribute.edit({ ref: type.ref, attributes });
    types.set(name, { ref: type.ref, targets: [] });
  }
  types.get(name).targets.push(element.ref);
  return element;
}
const quantities = (element, name, q) => xeo.qto.add({ name, quantities: q, targets: [element.ref] });
const SYSTEMS = { waste: ['Waste water', 'WASTEWATER'], rain: ['Rainwater', 'RAINWATER'], cold: ['Domestic cold water', 'DOMESTICCOLDWATER'], hot: ['Domestic hot water', 'DOMESTICHOTWATER'],
  heat: ['Heating and cooling', 'HEATING'], vent: ['Ventilation', 'VENTILATION'], power: ['Electrical', 'ELECTRICAL'], light: ['Lighting', 'LIGHTING'], pv: ['Photovoltaics', 'POWERGENERATION'],
  fire: ['Smoke detection', 'FIREPROTECTION'], pool: ['Pool water', 'WATERSUPPLY'] };
const inSystem = (key, element) => { if (!systems.has(key)) systems.set(key, []); systems.get(key).push(element.ref); return element; };

// ------------------------------------------------------------------------------------------------ structure helpers
const RC = 'Concrete C30/37', STEEL355 = 'Steel S355';
const concrete = { Pset_ConcreteElementGeneral: { StrengthClass: 'C30/37' } };
const cm = (v) => Math.round(v * 100);
async function footing(name, container, x0, y0, x1, y1, z0, z1, predefinedType = 'STRIP_FOOTING') {
  const pad = predefinedType === 'PAD_FOOTING', e = await solid('IfcFooting', name, container, box(x0, y0, z0, x1, y1, z1), CONCRETE);
  await quantities(e, 'Qto_FootingBaseQuantities', { Length: { length: r3(Math.max(x1 - x0, y1 - y0)) }, Width: { length: r3(Math.min(x1 - x0, y1 - y0)) }, Height: { length: r3(z1 - z0) },
    NetVolume: { volume: r3((x1 - x0) * (y1 - y0) * (z1 - z0)) } });
  return typed(e, 'IfcFootingType', pad ? `Pad footing ${cm(x1 - x0)} x ${cm(y1 - y0)} x ${cm(z1 - z0)}` : `Strip footing ${cm(Math.min(x1 - x0, y1 - y0))} x ${cm(z1 - z0)}`, predefinedType,
    { Pset_FootingCommon: { LoadBearing: true }, ...concrete }, await material(RC));
}
async function column(name, container, cx, cy, z0, z1, w = 0.3, d = 0.3) {
  const e = await xeo.element.add({ type: 'IfcColumn', name, container, location: [cx, cy, z0], color: WHITE, geometry: { kind: 'column', profile: { kind: 'rectangle', width: w, depth: d }, height: r3(z1 - z0) } });
  await quantities(e, 'Qto_ColumnBaseQuantities', { Length: { length: r3(z1 - z0) }, NetVolume: { volume: r3(w * d * (z1 - z0)) } });
  return typed(e, 'IfcColumnType', `Concrete column ${cm(w)} x ${cm(d)}`, 'COLUMN', { Pset_ColumnCommon: { LoadBearing: true }, ...concrete }, await material(RC));
}
// A downstand beam: its footprint x0..x1, y0..y1 (the longer side is its axis), from its soffit z0 up to the slab at z1; `depth` = structural depth with the slab.
const BEAMS = [];   // footprints and soffits, for the ceiling lights
async function beam(name, container, x0, y0, x1, y1, z0, z1, depth, color = WHITE) {
  const alongX = x1 - x0 > y1 - y0, length = r3(alongX ? x1 - x0 : y1 - y0), width = r3(alongX ? y1 - y0 : x1 - x0), zm = (z0 + z1) / 2;
  BEAMS.push({ container, x0, y0, x1, y1, z0, alongX });
  const e = await xeo.element.add({ type: 'IfcBeam', name, container, color, rotation: alongX ? 0 : 90, location: alongX ? [x0, (y0 + y1) / 2, zm] : [(x0 + x1) / 2, y0, zm],
    geometry: { kind: 'beam', profile: { kind: 'rectangle', width, depth: r3(z1 - z0) }, length } });
  await quantities(e, 'Qto_BeamBaseQuantities', { Length: { length }, NetVolume: { volume: r3(length * width * (z1 - z0)) } });
  return typed(e, 'IfcBeamType', `Concrete beam ${cm(width)} x ${cm(depth)}`, 'BEAM', { Pset_BeamCommon: { LoadBearing: true }, ...concrete }, await material(RC));
}
const area = (outline) => Math.abs(outline.reduce((sum, [x, y], i) => { const [u, v] = outline[(i + 1) % outline.length]; return sum + x * v - u * y; }, 0)) / 2;
// A slab by its outline; kind = a concrete structural slab (FLOOR, ROOF, BASESLAB) or a paving on the ground.
async function slab(name, container, outline, z, thickness, color, predefinedType = 'FLOOR', paving = null) {
  const e = Object.assign(await xeo.element.add({ type: 'IfcSlab', name, container, color, location: [0, 0, z + base(container)[2]], geometry: { kind: 'slab', outline, thickness } }), { container });
  await quantities(e, 'Qto_SlabBaseQuantities', { Depth: { length: thickness }, GrossArea: { area: r3(area(outline)) }, GrossVolume: { volume: r3(area(outline) * thickness) } });
  return paving ? typed(e, 'IfcSlabType', `${paving}, ${cm(thickness)} cm`, 'USERDEFINED', { Pset_SlabCommon: { LoadBearing: false, IsExternal: true } }, await material(paving), { ElementType: 'Paving' })
    : typed(e, 'IfcSlabType', `Concrete slab ${cm(thickness)} cm, ${predefinedType.toLowerCase()}`, predefinedType, { Pset_SlabCommon: { LoadBearing: true }, ...concrete }, await material(RC));
}
// An opening through a slab (stair well, riser): a box in the coordinates of the slab's storey.
async function slabHole(name, host, x0, y0, x1, y1, z0, z1) {
  const o = await xeo.root.create({ type: 'IfcOpeningElement', name, predefinedType: 'OPENING' });
  await xeo.placement.set({ ref: o.ref, location: base(host.container), relativeTo: host.container });
  await xeo.geometry.add({ target: o.ref, item: box(x0, y0, z0 - 0.05, x1, y1, z1 + 0.05) });
  await xeo.root.create({ type: 'IfcRelVoidsElement', name: name + ' void', attributes: { RelatingBuildingElement: host.ref, RelatedOpeningElement: o.ref } });
}

// Walls by their footprint x0..x1, y0..y1 (the longer side is the axis), from z0 to z1 in their storey. Each kind is one wall type with its layers.
const WALLS = {
  EW: { name: 'Exterior wall 30: render, clay block, plaster', predefinedType: 'SOLIDWALL', external: true, bearing: true, layers: [['Lime-cement render', 0.015], ['Thermal clay block', 0.27], ['Gypsum plaster', 0.015]] },
  TW: { name: 'Exterior wall 30: porcelain tile, clay block, plaster', predefinedType: 'SOLIDWALL', external: true, bearing: true, layers: [['Porcelain tile on adhesive', 0.015], ['Thermal clay block', 0.27], ['Gypsum plaster', 0.015]] },
  IW: { name: 'Interior wall 30: plaster, clay block, plaster', predefinedType: 'SOLIDWALL', external: false, bearing: true, layers: [['Gypsum plaster', 0.015], ['Clay block', 0.27], ['Gypsum plaster', 0.015]] },
  RW: { name: 'Concrete wall 20, plastered', predefinedType: 'SHEAR', external: false, bearing: true, layers: [['Gypsum plaster', 0.01], [RC, 0.18], ['Gypsum plaster', 0.01]] },
  PW: { name: 'Partition 10: plasterboard on steel studs', predefinedType: 'PARTITIONING', external: false, bearing: false, layers: [['Plasterboard', 0.0125], ['Mineral wool between studs', 0.075], ['Plasterboard', 0.0125]] },
  SC: { name: 'Shaft casing 5: plasterboard', predefinedType: 'PLUMBINGWALL', external: false, bearing: false, layers: [['Plasterboard', 0.025], ['Steel studs', 0.025]] },
  PA: { name: 'Parapet 30: clay block, rendered', predefinedType: 'PARAPET', external: true, bearing: false, layers: [['Lime-cement render', 0.015], ['Thermal clay block', 0.27], ['Lime-cement render', 0.015]] },
  UP: { name: 'Concrete upstand 12', predefinedType: 'PARAPET', external: true, bearing: false, layers: [[RC, 0.12]] },
  GW: { name: 'Garden wall 40: natural stone', predefinedType: 'SOLIDWALL', external: true, bearing: false, layers: [['Natural stone masonry', 0.4]] },
};
async function wall(name, container, x0, y0, x1, y1, z0, z1, kind = 'EW', color = WHITE) {
  const alongX = x1 - x0 > y1 - y0, t = r3(alongX ? y1 - y0 : x1 - x0), length = r3(alongX ? x1 - x0 : y1 - y0), k = WALLS[kind];
  const e = await xeo.element.add({ type: 'IfcWall', name, container, color, location: [0, 0, z0], geometry: { kind: 'wall', height: r3(z1 - z0), thickness: t,
    start: alongX ? [x0, (y0 + y1) / 2] : [(x0 + x1) / 2, y0], end: alongX ? [x1, (y0 + y1) / 2] : [(x0 + x1) / 2, y1] } });
  await quantities(e, 'Qto_WallBaseQuantities', { Length: { length }, Width: { length: t }, Height: { length: r3(z1 - z0) }, GrossVolume: { volume: r3(length * t * (z1 - z0)) } });
  await typed(e, 'IfcWallType', k.name, k.predefinedType, { Pset_WallCommon: { IsExternal: k.external, LoadBearing: k.bearing } },
    await material(k.name, k.layers.map(([m, thickness]) => ({ material: m, thickness }))));
  return Object.assign(e, { container, alongX, t, x0, y0, x1, y1, z0, z1, kind });
}

// A window or a door in a wall. at = where it starts along the wall (x or y), sill = above the finished floor, out = +1 when the
// outside is north of an east-west wall or west of a north-south wall, -1 for the other side, 0 for an interior wall.
// The fill of opening.add is the pane or the leaf; frame, sill and handle are added to it in the frame of the opening
// (x along the wall, y across it, z up from the sill). A block wall gets a concrete lintel in a pocket above the opening (15 cm bearing on both sides).
async function fillIn(w, cls, name, at, width, height, sill, out, o = {}) {
  const offset = r3(at - (w.alongX ? w.x0 : w.y0)), s = r3(sill - w.z0), glazed = cls === 'IfcWindow' || o.glass, t = w.t / 2;
  const made = await xeo.opening.add({ host: w.ref, offset, width, height, sill: s, name: name + ' opening',
    fill: { type: cls, name, thickness: glazed ? 0.024 : 0.045, color: glazed ? GLASS : o.color ?? OAK } });
  const f = glazed ? 0.035 : t + 0.01, m = glazed ? 0.06 : 0.05, frame = glazed ? ANTHRACITE : o.frame ?? WHITE, parts = [];
  parts.push([box(0, -f, 0, m, f, height), frame], [box(width - m, -f, 0, width, f, height), frame], [box(m, -f, height - m, width - m, f, height), frame]);
  if (glazed) {
    if (cls === 'IfcWindow' || sill > 0) parts.push([box(m, -f, 0, width - m, f, m), frame]);
    for (let i = 1; i < (o.panels ?? 1); i++) parts.push([box(width * i / o.panels - 0.03, -f, m, width * i / o.panels + 0.03, f, height - m), frame]);
  }
  if (cls === 'IfcWindow' && out) parts.push([box(0, Math.min(out * f, out * (t + 0.04)), 0, width, Math.max(out * f, out * (t + 0.04)), 0.03), PAVING],
    [box(0, Math.min(-out * f, -out * (t + 0.02)), 0, width, Math.max(-out * f, -out * (t + 0.02)), 0.025), WHITE]);
  if (cls === 'IfcDoor') for (const side of [-1, 1]) parts.push([box(width - 0.2, Math.min(side * 0.02, side * 0.07), 1.03 - sill, width - 0.07, Math.max(side * 0.02, side * 0.07), 1.05 - sill), STEEL]);
  await addParts(made.fill, parts);
  const size = `${cm(width)} x ${cm(height)}`;
  if (cls === 'IfcWindow') await typed({ ref: made.fill }, 'IfcWindowType', `Aluminium window ${size}`, 'WINDOW', { Pset_WindowCommon: { IsExternal: true } }, await material('Aluminium, double glazing'),
    { PartitioningType: (o.panels ?? 1) === 1 ? 'SINGLE_PANEL' : (o.panels === 2 ? 'DOUBLE_PANEL_VERTICAL' : 'TRIPLE_PANEL_VERTICAL') });
  else await typed({ ref: made.fill }, 'IfcDoorType', `${o.type ?? 'Interior door, oak'} ${size}`, 'DOOR', { Pset_DoorCommon: { IsExternal: out !== 0 } }, await material(glazed ? 'Aluminium, double glazing' : 'Oak'),
    { OperationType: o.operation ?? 'SINGLE_SWING_LEFT' });
  if (['EW', 'TW', 'IW'].includes(w.kind)) {
    const z = r3(w.z0 + s + height), a0 = at - 0.15, a1 = at + width + 0.15;
    await xeo.opening.add({ host: w.ref, offset: r3(offset - 0.15), width: r3(width + 0.3), height: 0.25, sill: r3(s + height), name: name + ' lintel pocket' });
    const lintel = await solid('IfcBeam', name + ' lintel', w.container, w.alongX ? box(a0, w.y0, z, a1, w.y1, z + 0.25) : box(w.x0, a0, z, w.x1, a1, z + 0.25), w.kind === 'TW' ? TILE : WHITE);
    await typed(lintel, 'IfcBeamType', 'Concrete lintel 30 x 25', 'LINTEL', { Pset_BeamCommon: { LoadBearing: true }, ...concrete }, await material(RC));
  }
  return made;
}

// A lift-and-slide front between two points of an axis-parallel line, from the finished floor up: ONE door with a stone
// threshold down to the slab, an outer frame, `panels` sashes on two tracks and their glass.
async function slidingFront(name, container, a, b, panels, height, threshold = true) {
  const alongX = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]), length = r3(alongX ? b[0] - a[0] : b[1] - a[1]);
  const span = (s0, s1, y0, y1, z0, z1) => alongX ? box(a[0] + s0, a[1] + y0, z0, a[0] + s1, a[1] + y1, z1) : box(a[0] - y1, a[1] + s0, z0, a[0] - y0, a[1] + s1, z1);
  const parts = [[span(0, length, -0.08, 0.08, height - 0.06, height), ANTHRACITE], [span(0, length, -0.08, 0.08, 0, 0.03), ANTHRACITE],
    [span(0, 0.05, -0.08, 0.08, 0.03, height - 0.06), ANTHRACITE], [span(length - 0.05, length, -0.08, 0.08, 0.03, height - 0.06), ANTHRACITE]];
  if (threshold) parts.push([span(0, length, -0.15, 0.15, -FIN, 0), PAVING]);
  const clear = length - 0.1, sash = clear / panels;
  for (let i = 0; i < panels; i++) {
    const s0 = 0.05 + i * sash - (i ? 0.035 : 0), s1 = 0.05 + (i + 1) * sash + (i + 1 < panels ? 0.035 : 0), y = i % 2 ? 0.035 : -0.035, z0 = 0.03, z1 = height - 0.06;
    parts.push([span(s0, s0 + 0.07, y - 0.03, y + 0.03, z0, z1), ANTHRACITE], [span(s1 - 0.07, s1, y - 0.03, y + 0.03, z0, z1), ANTHRACITE],
      [span(s0 + 0.07, s1 - 0.07, y - 0.03, y + 0.03, z0, z0 + 0.07), ANTHRACITE], [span(s0 + 0.07, s1 - 0.07, y - 0.03, y + 0.03, z1 - 0.07, z1), ANTHRACITE],
      [span(s0 + 0.07, s1 - 0.07, y - 0.014, y + 0.014, z0 + 0.07, z1 - 0.07), GLASS]);
    if (i === 0) parts.push([span(s1 - 0.05, s1 - 0.02, y - 0.07, y - 0.03, 0.95, 1.25), STEEL]);
  }
  const e = await make('IfcDoor', name, container, [0, 0, 0], parts);
  await xeo.attribute.edit({ ref: e.ref, attributes: { OverallWidth: length, OverallHeight: height } });
  return typed(e, 'IfcDoorType', `Lift-and-slide door, aluminium, ${panels} panels`, 'DOOR', { Pset_DoorCommon: { IsExternal: true } }, await material('Aluminium, double glazing'),
    { OperationType: panels === 4 ? 'DOUBLE_DOOR_SLIDING' : 'SLIDING_TO_LEFT' });
}

// A glass balustrade along an axis-parallel line: shoe profile, panes of about 1.4 m, handrail cap.
async function glassRail(name, container, a, b, external = true, z = 0, height = 1.05) {
  const alongX = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]), length = r3(alongX ? b[0] - a[0] : b[1] - a[1]), n = Math.max(1, Math.round(length / 1.4));
  const span = (s0, s1, half, z0, z1) => alongX ? box(a[0] + s0, a[1] - half, z0, a[0] + s1, a[1] + half, z1) : box(a[0] - half, a[1] + s0, z0, a[0] + half, a[1] + s1, z1);
  const parts = [[span(0, length, 0.03, z, z + 0.1), STEEL], [span(0, length, 0.022, z + height - 0.02, z + height), STEEL]];
  for (let i = 0; i < n; i++) parts.push([span(length * i / n + 0.005, length * (i + 1) / n - 0.005, 0.009, z + 0.1, z + height - 0.02), GLASS]);
  return typed(await make('IfcRailing', name, container, [0, 0, 0], parts), 'IfcRailingType', 'Glass balustrade 1.05, laminated glass in a shoe profile', 'BALUSTRADE',
    { Pset_RailingCommon: { Height: height, IsExternal: external } }, await material('Laminated safety glass'));
}
const covering = (name, container, item, color, predefinedType, mat, more = {}) => solid('IfcCovering', name, container, item, color, { predefinedType, material: mat, ...more });

// ------------------------------------------------------------------------------------------------ furniture library
// Local coordinates: the piece stands on z = 0 with its front towards -y; `at` = position, `rot` = degrees about z.
const put = (type, name, container, at, rot, parts, more = {}) => make(type, name, container, at, parts, { rotation: rot, ...more });
function sofaParts(w, frame, fabric, d = 0.95) {
  const parts = [[box(0, 0, 0.12, w, d, 0.4), fabric], [box(0.03, 0.03, 0, w - 0.03, d - 0.03, 0.12), frame],
    [box(0, d - 0.22, 0.4, w, d, 0.82), fabric], [box(0, 0, 0.4, 0.18, d - 0.22, 0.62), fabric], [box(w - 0.18, 0, 0.4, w, d - 0.22, 0.62), fabric]];
  const n = Math.max(1, Math.round((w - 0.36) / 0.75)), cw = (w - 0.36) / n;
  for (let i = 0; i < n; i++) {
    parts.push([box(0.19 + i * cw, 0.02, 0.4, 0.17 + (i + 1) * cw, d - 0.24, 0.54), CUSHION]);
    parts.push([box(0.22 + i * cw, d - 0.36, 0.54, 0.14 + (i + 1) * cw, d - 0.22, 0.9), CUSHION]);
  }
  return parts;
}
const sofa = (name, c, at, rot, w, frame = LINEN, fabric = FABRIC) => put('IfcFurniture', name, c, at, rot, sofaParts(w, frame, fabric), { predefinedType: 'SOFA' });
function tableParts(w, d, h, top, legs, leg = 0.07) {
  const parts = [[box(0, 0, h - 0.05, w, d, h), top]];
  for (const [x, y] of [[0.06, 0.06], [w - 0.06 - leg, 0.06], [0.06, d - 0.06 - leg], [w - 0.06 - leg, d - 0.06 - leg]]) parts.push([box(x, y, 0, x + leg, y + leg, h - 0.05), legs]);
  return parts;
}
const table = (name, c, at, rot, w, d, h, top = OAK, legs = OAK) => put('IfcFurniture', name, c, at, rot, tableParts(w, d, h, top, legs), { predefinedType: 'TABLE' });
const chair = (name, c, at, rot, frame = OAK, seat = FABRIC) => put('IfcFurniture', name, c, at, rot, [
  [box(0, 0, 0.4, 0.46, 0.46, 0.46), seat], [box(0, 0.42, 0.46, 0.46, 0.46, 0.9), frame],
  ...[[0, 0], [0.42, 0], [0, 0.42], [0.42, 0.42]].map(([x, y]) => [box(x, y, 0, x + 0.04, y + 0.04, 0.4), frame])], { predefinedType: 'CHAIR' });
const bed = (name, c, at, rot, w = 1.8, l = 2.1) => put('IfcFurniture', name, c, at, rot, [
  [box(0, 0, 0.28, w, l, 0.52), CUSHION], [box(-0.04, -0.04, 0, w + 0.04, l, 0.28), OAK], [box(-0.04, l, 0, w + 0.04, l + 0.08, 1.1), LINEN],
  [box(0, 0, 0.52, w, l * 0.6, 0.56), LINEN], [box(0.12, l - 0.55, 0.52, w / 2 - 0.06, l - 0.12, 0.66), WHITE],
  [box(w / 2 + 0.06, l - 0.55, 0.52, w - 0.12, l - 0.12, 0.66), WHITE]], { predefinedType: 'BED' });
const cabinet = (name, c, at, rot, w, d, h, body = OAK, top = null) => put('IfcFurniture', name, c, at, rot,
  top ? [[box(0, 0, 0, w, d, h - 0.04), body], [box(-0.02, -0.02, h - 0.04, w + 0.02, d + 0.02, h), top]] : [[box(0, 0, 0, w, d, h), body]]);
// Fitted units: modules = [width, kind] along +x, fronts towards -y, carcass from z0 to z0 + h.
// Kinds: door, drawers (3 fronts), open (no front: an appliance goes there).
function unitParts(modules, d, z0, h, body, front, handles = true) {
  const w = modules.reduce((sum, m) => sum + m[0], 0), parts = [[box(0, 0.02, z0, w, d, z0 + h), body]];
  if (z0 > 0 && z0 < 0.3) parts.push([box(0, 0.07, 0, w, d, z0), BLACK]);
  let x = 0;
  for (const [mw, kind] of modules) {
    const rows = kind === 'drawers' ? 3 : kind === 'open' ? 0 : 1;
    for (let r = 0; r < rows; r++) {
      const a = z0 + r * h / rows + 0.004, b = z0 + (r + 1) * h / rows - 0.004;
      parts.push([box(x + 0.004, 0, a, x + mw - 0.004, 0.02, b), front]);
      if (handles) parts.push([box(x + 0.08, -0.025, b - 0.06, x + mw - 0.08, 0, b - 0.045), STEEL]);
    }
    x += mw;
  }
  return parts;
}
const applianceFront = (x0, x1, z0, z1, color, vertical = false) => [[box(x0 + 0.004, 0, z0 + 0.004, x1 - 0.004, 0.02, z1 - 0.004), color],
  [vertical ? box(x0 + 0.05, -0.03, z0 + (z1 - z0) * 0.25, x0 + 0.07, 0, z0 + (z1 - z0) * 0.75) : box(x0 + 0.08, -0.03, z1 - 0.08, x1 - 0.08, 0, z1 - 0.06), STEEL]];
const pendant = (name, c, at, ceiling) => make('IfcLightFixture', name, c, at, [
  [lathe([[0.3, 1.75], [0.27, 1.95], [0.12, 2.12], [0.03, 2.15]], 12), WARM], [boxMesh(-0.008, -0.008, 2.15, 0.008, 0.008, ceiling), BLACK]], { predefinedType: 'POINTSOURCE' }).then((e) => inSystem('light', e));
const rug = (name, c, x0, y0, x1, y1, color = LINEN) => solid('IfcFurnishingElement', name, c, box(x0, y0, 0, x1, y1, 0.02), color);
const curtain = (name, c, x0, y0, x1, y1, h = 2.6) => solid('IfcFurnishingElement', name, c, box(x0, y0, 0.03, x1, y1, h), WHITE, { objectType: 'Curtain' });
// Sun lounger (all meshes, so the back rest can be tilted): head towards +y.
const lounger = (name, c, at, rot) => put('IfcFurniture', name, c, at, rot, [
  [merge(boxMesh(0, 0, 0.22, 0.72, 2.0, 0.28), ...[[0.03, 0.05], [0.63, 0.05], [0.03, 1.85], [0.63, 1.85]].map(([x, y]) => boxMesh(x, y, 0, x + 0.06, y + 0.08, 0.22))), WOOD],
  [merge(boxMesh(0.03, 0.03, 0.28, 0.69, 1.3, 0.4), boxMesh(0.03, 1.3, 0.28, 0.69, 2.0, 0.4, 0.55, 1.3, 0.28)), CUSHION]], { objectType: 'Sun lounger' });
// Planter: a lathe-turned pot with a plant (crown = ellipsoid on a stem); h = overall plant height above the pot.
function crown(cx, cy, z, radius, height, sides = 8) {
  const profile = [];
  for (let i = 0; i <= 6; i++) { const t = i / 6; profile.push([Math.max(0.02, radius * Math.sin(Math.PI * t)), z + height * (1 - Math.cos(Math.PI * t)) / 2]); }
  return lathe(profile, sides, cx, cy);
}
const planter = (name, c, at, potR = 0.32, potH = 0.6, h = 1.4, leaf = LEAF) => make('IfcFurnishingElement', name, c, at, [
  [lathe([[potR * 0.6, 0], [potR, potH * 0.55], [potR * 0.85, potH], [potR * 0.7, potH - 0.04]], 12), POT],
  [merge(crown(0, 0, potH + h * 0.35, h * 0.38, h * 0.65), crown(0.15, 0.1, potH + h * 0.2, h * 0.25, h * 0.4)), leaf],
  [lathe([[0.035, potH - 0.05], [0.03, potH + h * 0.5]], 6), WOOD]], { objectType: 'Planter' });
const shrub = (name, at, radius, color = LEAF) => make('IfcGeographicElement', name, SITE, at,
  [[merge(crown(0, 0, -0.05, radius, radius * 1.5), crown(radius * 0.7, radius * 0.3, -0.05, radius * 0.7, radius)), color]], { predefinedType: 'USERDEFINED', objectType: 'VEGETATION' });
const cypress = (name, at, h) => make('IfcGeographicElement', name, SITE, at, [
  [lathe([[0.25, 0.5], [0.62, h * 0.22], [0.66, h * 0.45], [0.45, h * 0.75], [0.2, h * 0.93], [0.03, h]], 9), CYPRESS],
  [lathe([[0.12, -0.3], [0.1, 0.6]], 6), WOOD]], { predefinedType: 'USERDEFINED', objectType: 'VEGETATION' });

// ------------------------------------------------------------------------------------------------ terrain
// A 1 m grid over the plot. Cells under the house, the paving, the drive and the pool are left out; the lawn steps down
// from the house platform (-0.05) to the pool level (-0.9) and rises gently towards the back wall.
const PLOT = { x0: -20, y0: -24, x1: 32, y1: 20 };
const COVERED = [[-10, -7, 14, 0], [14, -3, 22, 0], [-10, 0, 0, 1], [0, 0, 21, 9], [17, -1, 21, 0], [-7, 1, 0, 8], [4, -10, 9, -7], [-2, -20, 16, -10], [22, -3, 24, -1],
  [13, 9, 18, 12], [18, 10, 23, 12], [23, 10, 30, 20]];
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function ground(x, y) {
  const shift = 5 * Math.min(1, Math.max(0, (-4 - x) / 4));   // the upper lawn reaches further south on the west side
  const south = smooth(-7 - shift, -9.5 - shift, y), east = smooth(22, 24.5, x) * (1 - smooth(6, 9.5, y));
  return -0.05 - 0.85 * Math.max(south, east) + 0.03 * Math.max(0, y - 12) + 0.03 * Math.sin(0.31 * x) * Math.cos(0.27 * y);
}
{
  const nx = PLOT.x1 - PLOT.x0, ny = PLOT.y1 - PLOT.y0, positions = [], indices = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) positions.push([PLOT.x0 + i, PLOT.y0 + j, r3(ground(PLOT.x0 + i, PLOT.y0 + j))]);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const cx = PLOT.x0 + i + 0.5, cy = PLOT.y0 + j + 0.5;
    if (COVERED.some(([x0, y0, x1, y1]) => cx > x0 && cx < x1 && cy > y0 && cy < y1)) continue;
    const a = j * (nx + 1) + i;
    indices.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1);
  }
  await solid('IfcGeographicElement', 'Lawn terrain', SITE, { kind: 'mesh', positions, indices }, GRASS, { predefinedType: 'TERRAIN' });
}

// ------------------------------------------------------------------------------------------------ paving, steps, drive
const LIMESTONE = 'Limestone paving';
await slab('Terrace paving', SITE, [[-10, -7], [14, -7], [14, -3], [22, -3], [22, 0], [21, 0], [21, -1], [17, -1], [17, -0.3], [16.2, -0.3], [16.2, 0], [1.6, 0], [1.6, -0.3], [0, -0.3], [0, 1], [-10, 1]], -0.15, 0.15, PAVING, 'FLOOR', LIMESTONE);
const stepsDown = [];
for (let i = 1; i < 5; i++) stepsDown.push(boxMesh(4, -7 - 0.3 * i, -1, 9, -7 - 0.3 * (i - 1), -0.17 * i));
await solid('IfcStairFlight', 'Garden steps', SITE, merge(...stepsDown), PAVING, { material: LIMESTONE });
const stepsEast = [];
for (let i = 1; i < 5; i++) stepsEast.push(boxMesh(22 + 0.3 * (i - 1), -3, -1, 22 + 0.3 * i, -1, -0.17 * i));
await solid('IfcStairFlight', 'Side steps', SITE, merge(...stepsEast, boxMesh(23.2, -3, -1, 24, -1, -0.85)), PAVING, { material: LIMESTONE });
// The entrance side (north, not in the picture): porch and path, a gravel drive with two parking spaces behind the gate. The drive follows the rising lawn.
const entrancePaving = await slab('Entrance paving', SITE, [[13, 9], [18, 9], [18, 10], [23, 10], [23, 12], [13, 12]], -0.17, 0.15, PAVING, 'FLOOR', LIMESTONE);
const driveZ = (y) => r3(-0.03 + 0.03 * Math.max(0, y - 12));
await typed(await solid('IfcSlab', 'Gravel drive and parking', SITE, prismX([[10, -0.18], [19.5, driveZ(19.5) - 0.15], [19.5, driveZ(19.5)], [12, driveZ(12)], [10, driveZ(10)]], 23, 30), GRAVEL),
  'IfcSlabType', 'Gravel on a compacted base, 15 cm', 'USERDEFINED', { Pset_SlabCommon: { LoadBearing: false, IsExternal: true } }, await material('Gravel'), { ElementType: 'Paving' });
await slab('Gate threshold', SITE, rect(24, PLOT.y1 - 0.5, 27, PLOT.y1 + 0.1), driveZ(19.5) - 0.15, 0.15, PAVING, 'FLOOR', LIMESTONE);
for (const [i, x] of [25.3, 27.8].entries()) await solid('IfcBuildingElementProxy', 'Parking space ' + (i + 1), SITE, prismX([[12.6, driveZ(12.6)], [17.6, driveZ(17.6)], [17.6, driveZ(17.6) + 0.012], [12.6, driveZ(12.6) + 0.012]], x - 1.15, x + 1.15), PAVING, { objectType: 'Parking space marking' });

// ------------------------------------------------------------------------------------------------ pool with its plant pit
const POOL = [0, -18, 12, -12], DECK = [-2, -20, 16, -10], zd = -0.85;
await slab('Pool deck west', SITE, rect(DECK[0], DECK[1], POOL[0], DECK[3]), zd - 0.15, 0.15, PAVING, 'FLOOR', LIMESTONE);
await slab('Pool deck east', SITE, rect(POOL[2], DECK[1], DECK[2], DECK[3]), zd - 0.15, 0.15, PAVING, 'FLOOR', LIMESTONE);
await slab('Pool deck south', SITE, rect(POOL[0], DECK[1], POOL[2], POOL[1]), zd - 0.15, 0.15, PAVING, 'FLOOR', LIMESTONE);
await slab('Pool deck north', SITE, rect(POOL[0], POOL[3], POOL[2], DECK[3]), zd - 0.15, 0.15, PAVING, 'FLOOR', LIMESTONE);
await slab('Deck link to the steps', SITE, rect(4, -10, 9, -8.2), zd - 0.15, 0.15, PAVING, 'FLOOR', LIMESTONE);
await make('IfcBuildingElementProxy', 'Pool basin', SITE, [0, 0, 0], [
  [box(POOL[0] - 0.25, POOL[1] - 0.25, zd - 1.75, POOL[2] + 0.25, POOL[3] + 0.25, zd - 1.5), WHITE],
  [box(POOL[0] - 0.25, POOL[1] - 0.25, zd - 1.5, POOL[0], POOL[3] + 0.25, zd - 0.15), WHITE], [box(POOL[2], POOL[1] - 0.25, zd - 1.5, POOL[2] + 0.25, POOL[3] + 0.25, zd - 0.15), WHITE],
  [box(POOL[0], POOL[1] - 0.25, zd - 1.5, POOL[2], POOL[1], zd - 0.15), WHITE], [box(POOL[0], POOL[3], zd - 1.5, POOL[2], POOL[3] + 0.25, zd - 0.15), WHITE],
  ...[1, 2, 3].map((i) => [box(POOL[2] - 2.4, POOL[3] - 0.4 * i, zd - 1.5, POOL[2], POOL[3] - 0.4 * (i - 1), zd - 0.05 - 0.3 * i), WHITE])], { objectType: 'Swimming pool', material: 'Waterproof concrete C30/37' });
await solid('IfcBuildingElementProxy', 'Pool water', SITE, box(POOL[0], POOL[1], zd - 1.5, POOL[2], POOL[3], zd - 0.1), WATER, { objectType: 'Water' });
await make('IfcCovering', 'Pool coping', SITE, [0, 0, 0], [[box(POOL[0] - 0.25, POOL[1] - 0.25, zd, POOL[2] + 0.25, POOL[1] + 0.05, zd + 0.03), FLOOR], [box(POOL[0] - 0.25, POOL[3] - 0.05, zd, POOL[2] + 0.25, POOL[3] + 0.25, zd + 0.03), FLOOR],
  [box(POOL[0] - 0.25, POOL[1] + 0.05, zd, POOL[0] + 0.05, POOL[3] - 0.05, zd + 0.03), FLOOR], [box(POOL[2] - 0.05, POOL[1] + 0.05, zd, POOL[2] + 0.25, POOL[3] - 0.05, zd + 0.03), FLOOR]],
  { predefinedType: 'USERDEFINED', objectType: 'Coping', material: LIMESTONE });
// Plant pit under the west deck: pump and sand filter; suction from two skimmers and the floor drain, return to four inlets in the south wall.
const PIT = [-1.9, -16.2, -0.4, -13.8], zp = zd - 0.55;
await make('IfcDistributionChamberElement', 'Pool plant pit', SITE, [0, 0, 0], [[box(PIT[0], PIT[1], zd - 1.75, PIT[2], PIT[3], zd - 1.6), CONCRETE],
  [box(PIT[0], PIT[1], zd - 1.6, PIT[0] + 0.15, PIT[3], zd - 0.15), CONCRETE], [box(PIT[2] - 0.15, PIT[1], zd - 1.6, PIT[2], PIT[3], zd - 0.15), CONCRETE],
  [box(PIT[0] + 0.15, PIT[1], zd - 1.6, PIT[2] - 0.15, PIT[1] + 0.15, zd - 0.15), CONCRETE], [box(PIT[0] + 0.15, PIT[3] - 0.15, zd - 1.6, PIT[2] - 0.15, PIT[3], zd - 0.15), CONCRETE],
  [box(-1.6, -15.45, zd, -0.7, -14.55, zd + 0.008), STEEL]], { predefinedType: 'USERDEFINED', objectType: 'Pool plant pit', material: RC });
const poolPipe = async (name, path) => inSystem('pool', await solid('IfcPipeSegment', name, SITE, { kind: 'sweep', radius: 0.0315, path }, POOLPIPE, { predefinedType: 'RIGIDSEGMENT', material: 'PVC-U' }));
inSystem('pool', await make('IfcPump', 'Pool pump', SITE, [-1.5, -15.5, zd - 1.6], [[box(0, 0, 0.05, 0.3, 0.55, 0.35), ANTHRACITE], [box(0.03, 0.03, 0, 0.27, 0.52, 0.05), BLACK], [cyl(0.15, 0.62, 0.12, 0.09, 0.2), STEEL]], { predefinedType: 'CIRCULATOR' }));
inSystem('pool', await make('IfcFilter', 'Sand filter', SITE, [-1.15, -14.55, zd - 1.6], [[lathe([[0.18, 0], [0.3, 0.12], [0.3, 0.72], [0.2, 0.86], [0.07, 0.9]], 14), FLOOR], [cyl(0, 0, 0.9, 0.06, 0.1), BLACK]], { predefinedType: 'WATERFILTER' }));
for (const [i, x] of [3, 9].entries()) {
  inSystem('pool', await solid('IfcWasteTerminal', 'Skimmer ' + (i + 1), SITE, box(x - 0.12, POOL[3] - 0.02, zd - 0.24, x + 0.12, POOL[3], zd - 0.1), WHITE, { predefinedType: 'USERDEFINED', objectType: 'Pool skimmer' }));
  await poolPipe('Skimmer pipe ' + (i + 1), [[x, POOL[3] - 0.01, zd - 0.2], [x, -11.55 - 0.1 * i, zd - 0.2], [x, -11.55 - 0.1 * i, zp], [-1.25 + 0.1 * i, -11.55 - 0.1 * i, zp], [-1.25 + 0.1 * i, -14.2, zp], [-1.25 + 0.1 * i, -14.2, zd - 1.1]]);
}
inSystem('pool', await solid('IfcWasteTerminal', 'Pool floor drain', SITE, cyl(6, -15, zd - 1.5, 0.12, 0.01), STEEL, { predefinedType: 'FLOORWASTE' }));
await poolPipe('Floor drain pipe', [[6, -15, zd - 1.5], [6, -15, zd - 1.85], [-1.5, -15, zd - 1.85], [-1.5, -15, zd - 1.4]]);
await poolPipe('Return pipe', [[-0.9, -15.6, zd - 1.2], [-0.9, -15.6, zp], [-0.9, -18.6, zp], [10.5, -18.6, zp], [10.5, POOL[1] + 0.01, zp]]);
for (const [i, x] of [1.5, 4.5, 7.5, 10.5].entries()) {
  if (i < 3) await poolPipe('Inlet branch ' + (i + 1), [[x, -18.6, zp], [x, POOL[1] + 0.01, zp]]);
  inSystem('pool', await solid('IfcFlowTerminal', 'Pool inlet ' + (i + 1), SITE, box(x - 0.06, POOL[1], zp - 0.06, x + 0.06, POOL[1] + 0.02, zp + 0.06), WHITE, { objectType: 'Pool inlet' }));
}
for (const [i, [x, y]] of [[3, POOL[1]], [9, POOL[1]], [3, POOL[3]], [9, POOL[3]]].entries())
  inSystem('light', await solid('IfcLightFixture', 'Underwater light ' + (i + 1), SITE, y === POOL[1] ? box(x - 0.1, y, zd - 0.9, x + 0.1, y + 0.03, zd - 0.7) : box(x - 0.1, y - 0.03, zd - 0.9, x + 0.1, y, zd - 0.7), WARM, { predefinedType: 'POINTSOURCE' }));
{
  const rail = (y) => [{ kind: 'sweep', radius: 0.02, path: [[-0.35, y, zd], [-0.35, y, zd + 0.85], [0.08, y, zd + 0.85], [0.1, y, zd - 1.2]] }, STEEL];
  await make('IfcBuildingElementProxy', 'Pool ladder', SITE, [0, 0, 0], [rail(-16.75), rail(-17.25), ...[0.25, 0.55, 0.85].map((d) => [box(0.06, -17.25, zd - d - 0.02, 0.2, -16.75, zd - d), STEEL])], { objectType: 'Pool ladder', material: 'Stainless steel' });
}

// ------------------------------------------------------------------------------------------------ garden walls, gate, planting
// Each stone wall stands on a strip footing 0.60 x 0.30 (10 cm wider on both faces, 10 cm shorter at the ends, so that footings of walls that meet do not overlap).
// A boundary wall passes its own footing rectangle: flush with the outer face, 20 cm wider on the plot side.
async function stoneWall(name, x0, y0, x1, y1, z0, z1, foot) {
  await wall(name, SITE, x0, y0, x1, y1, z0, z1, 'GW', STONE);
  const alongX = x1 - x0 > y1 - y0;
  const [a, b, c, d] = foot ?? (alongX ? [x0 + 0.1, y0 - 0.1, x1 - 0.1, y1 + 0.1] : [x0 - 0.1, y0 + 0.1, x1 + 0.1, y1 - 0.1]);
  await footing(name + ' footing', SITE, a, b, c, d, z0 - 0.3, z0);
}
await stoneWall('Planter wall west of the steps', -4.5, -8.4, 4, -8, -1.1, -0.05);
await stoneWall('Planter wall return', -4.9, -13.5, -4.5, -8, -1.1, -0.2);
await stoneWall('Planter wall east of the steps', 9, -8.4, 14, -8, -1.1, -0.05);
await stoneWall('Lawn wall stub', -14, -13.4, -10, -13, -1.1, 0.1);
await stoneWall('Side steps cheek south', 22, -3.4, 25.5, -3, -1.1, 0.25);
await stoneWall('Side steps cheek north', 22, -1, 24.5, -0.6, -1.1, 0.1);
// The side walls own the corners; the north walls run between them and the gate posts.
await stoneWall('Boundary wall north-west', PLOT.x0 + 0.4, PLOT.y1 - 0.4, 23.6, PLOT.y1, -0.4, 1.6, [PLOT.x0 + 0.6, PLOT.y1 - 0.6, 24, PLOT.y1]);
await stoneWall('Boundary wall north-east', 27.4, PLOT.y1 - 0.4, PLOT.x1 - 0.4, PLOT.y1, -0.6, 1.6, [27, PLOT.y1 - 0.6, PLOT.x1 - 0.6, PLOT.y1]);
await stoneWall('Boundary wall east', PLOT.x1 - 0.4, 8, PLOT.x1, PLOT.y1, -0.6, 1.5, [PLOT.x1 - 0.6, 8, PLOT.x1, PLOT.y1]);
await stoneWall('Boundary wall east, lower garden', PLOT.x1 - 0.4, PLOT.y0, PLOT.x1, 8, -1.3, 0.4, [PLOT.x1 - 0.6, PLOT.y0, PLOT.x1, 8]);
await stoneWall('Boundary wall west', PLOT.x0, -10, PLOT.x0 + 0.4, PLOT.y1, -0.4, 1.4, [PLOT.x0, -10, PLOT.x0 + 0.6, PLOT.y1]);
await make('IfcDoor', 'Garden gate', SITE, [0, 0, 0], [[box(24.05, PLOT.y1 - 0.25, 0.26, 26.95, PLOT.y1 - 0.17, 2.1), WOOD],
  [box(23.6, PLOT.y1 - 0.5, -0.4, 24, PLOT.y1 + 0.1, 2.3), STONE], [box(27, PLOT.y1 - 0.5, -0.6, 27.4, PLOT.y1 + 0.1, 2.3), STONE]], { predefinedType: 'GATE' });
await solid('IfcGeographicElement', 'Hedge north', SITE, box(PLOT.x0 + 0.5, PLOT.y1 - 1.5, 0, 23, PLOT.y1 - 0.5, 2.1), LEAF, { predefinedType: 'USERDEFINED', objectType: 'VEGETATION' });
await solid('IfcGeographicElement', 'Hedge east', SITE, box(PLOT.x1 - 1.5, 9, 0, PLOT.x1 - 0.5, PLOT.y1 - 0.5, 2.0), LEAF, { predefinedType: 'USERDEFINED', objectType: 'VEGETATION' });
const trees = [[-16, 4, 5.5], [-17, -21, 6.5], [-18, -12, 5], [3, 17, 5], [9, 17.5, 6], [13, 17, 5.5], [16, 16.5, 6.5], [19, 17, 5], [24.5, 8, 5.5],
  [27, 3, 6.5], [28.5, -2, 7], [29, -8, 7.5], [21, 14, 5], [20.2, 17.6, 6], [-5, 16.5, 4.5]];
for (const [i, [x, y, h]] of trees.entries()) await cypress('Cypress ' + (i + 1), [x, y, ground(x, y)], h);
const beds = [[-3.5, -7.6, 0.55, LEAF], [-2.2, -7.5, 0.45, LAVENDER], [-0.8, -7.6, 0.6, LEAF], [0.6, -7.5, 0.5, LAVENDER], [2, -7.6, 0.55, LEAF], [3.2, -7.5, 0.4, BLOSSOM],
  [9.8, -7.6, 0.5, LEAF], [11, -7.5, 0.45, BLOSSOM], [12.3, -7.6, 0.55, LAVENDER], [13.4, -7.5, 0.4, LEAF],
  [-6.5, -11, 0.55, LEAF], [-5.8, -12.3, 0.45, BLOSSOM], [-7.4, -12, 0.5, LAVENDER], [22.8, -4.2, 0.5, LEAF], [24, -4.4, 0.4, BLOSSOM], [23, 0.4, 0.5, LAVENDER],
  [21.8, -3.8, 0.45, BLOSSOM], [14.8, -3.6, 0.5, LEAF], [16, -3.7, 0.45, LAVENDER]];
for (const [i, [x, y, radius, color]] of beds.entries()) await shrub('Shrub ' + (i + 1), [x, y, ground(x, y)], radius, color);

// ------------------------------------------------------------------------------------------------ foundations
// Main block x 0..13, y 0..9; east wing x 13..17 (its roof is a terrace); guest block x 17..21 projects 1 m; kitchen annex x -7..0, y 1..8.
// Strip footings (top at -0.30) under every bearing line, also under the glass fronts; pads 2.0 x 2.0 under the three columns of
// line 2, which carry the long beams, and small ones under the pergola posts. No two footings overlap. The ground slab lies on them, the walls and columns stand on the slab.
const STRIPS = [['north', -0.2, 8.5, 21.2, 9.2], ['south', -0.2, -0.4, 16.8, 0.5], ['guest block front', 16.8, -1.2, 21.2, -0.5], ['annex north', -7.2, 7.5, -0.2, 8.2],
  ['annex south', -7.2, 0.8, -0.2, 1.5], ['west', -0.2, 0.5, 0.5, 5.4], ['west, north part', -0.2, 7.4, 0.5, 8.5], ['party wall', 8.75, 0.5, 9.45, 6.75], ['wing east', 16.8, -0.5, 17.5, 8.5], ['east', 20.5, -0.5, 21.2, 8.5],
  ['annex west', -7.2, 1.5, -6.5, 7.5]];
for (const [name, x0, y0, x1, y1] of STRIPS) await footing('Strip footing ' + name, SF, x0, y0, x1, y1, -0.8, -0.3);
for (const [name, cx, cy] of [['A2', 0.15, 6.4], ['B2', 5.9, 6.4], ['D2', 12.85, 6.4]]) await footing('Pad footing ' + name, SF, cx - 1, cy - 1, cx + 1, cy + 1, -0.9, -0.3, 'PAD_FOOTING');
const groundSlab = await slab('Ground slab', SF, [[0, 0], [17, 0], [17, -1], [21, -1], [21, 9], [0, 9], [0, 8], [-7, 8], [-7, 1], [0, 1]], -0.3, 0.2, CONCRETE, 'BASESLAB');

// ------------------------------------------------------------------------------------------------ ground floor: frame
// Grid: A x=0.15, B x=5.9, D x=12.85; 1 y=0.15, 2 y=6.4, 3 y=8.85. Downstand beams are modelled below the slab only (the slab
// runs through), their name gives the full depth. North-south beams 30 x 80, line 2 30 x 50, edge beams over the glass 30 x 55.
const B = -FIN;   // base of walls and columns: top of the structural slab
for (const [name, cx, cy] of [['A1', 0.15, 0.15], ['A2', 0.15, 6.4], ['A3', 0.15, 8.85], ['B1', 5.9, 0.15], ['B2', 5.9, 6.4], ['B3', 5.9, 8.85], ['D1', 12.85, 0.15], ['D2', 12.85, 6.4], ['D3', 12.85, 8.85]])
  await column('Column ' + name, S0, cx, cy, B, 2.4);
await column('Column annex corner', S0, -6.85, 1.15, B, 2.65);
for (const [name, x] of [['A', 0], ['B', 5.75], ['D', 12.7]]) await beam('Beam ' + name, S0, x, 0, x + 0.3, 9, 2.4, H, 0.8);
await beam('Beam 2 west', S0, 6.05, 6.25, 9, 6.55, 2.7, H, 0.5);
await beam('Beam 2 east', S0, 9.2, 6.25, 12.7, 6.55, 2.7, H, 0.5);
await beam('Beam under the bay front', S0, 6.05, 1.5, 9, 1.8, 2.7, H, 0.5);
for (const [i, [x0, x1]] of [[0.3, 5.75], [6.05, 12.7], [13, 17]].entries()) await beam('Edge beam south ' + (i + 1), S0, x0, 0, x1, 0.3, 2.65, H, 0.55);
await beam('Edge beam annex', S0, -7, 1, 0, 1.3, 2.65, H, 0.55);

// ------------------------------------------------------------------------------------------------ ground floor: walls, windows, doors
// Walls are cut at the columns and butt-jointed at the corners, so no two solids overlap.
const northLiving = await wall('North wall, living room', S0, 0.3, 8.7, 5.75, 9, B, H);
const northStair = await wall('North wall, stair', S0, 6.05, 8.7, 12.7, 9, B, H);
const northHall = await wall('North wall, hall', S0, 13, 8.7, 17, 9, B, H);
const northGuest = await wall('North wall, guest block', S0, 17, 8.7, 21, 9, B, 3.6);
await fillIn(northLiving, 'IfcWindow', 'Living room north window', 3.7, 1.8, 1.3, 1.0, 1, { panels: 2 });
await fillIn(northHall, 'IfcWindow', 'Hall window', 13.35, 0.6, 1.3, 1.0, 1);
await fillIn(northHall, 'IfcDoor', 'Entrance door', 14.3, 1.2, 2.2, 0, 1, { type: 'Entrance door, oak', color: WOOD, frame: ANTHRACITE });
await wall('West wall, front part', S0, 0, 0.3, 0.3, 1.3, B, 2.4);
await wall('West wall, north part', S0, 0, 7.7, 0.3, 8.7, B, 2.4);
const annexNorth = await wall('Annex north wall', S0, -7, 7.7, 0, 8, B, H);
const annexWest = await wall('Annex west wall', S0, -7, 1.3, -6.7, 7.7, B, H);
await fillIn(annexWest, 'IfcWindow', 'Kitchen window', 3.2, 2.6, 1.2, 1.05, 1, { panels: 2 });
// South front: two stone piers (block core, stone facing on the footing), glass fronts between the columns.
const facing = (name, item) => covering(name, S0, item, STONE, 'CLADDING', 'Natural stone masonry');
await wall('Stone pier west, core', S0, 0.3, 0, 1.6, 0.3, B, 2.65);
await facing('Stone pier west, facing outside', box(0, -0.3, -0.3, 1.6, 0, H));
await facing('Stone pier west, facing inside', box(0.3, 0.3, 0, 1.6, 0.45, H));
await slidingFront('Living room sliding doors west', S0, [1.6, 0.15], [5.75, 0.15], 3, 2.65);
await slidingFront('Living room sliding doors east', S0, [6.05, 0.15], [9, 0.15], 2, 2.65);
await wall('Front wall between the rooms', S0, 9, 0, 10, 0.3, B, 2.65);
await slidingFront('Garden room sliding doors', S0, [10, 0.15], [12.7, 0.15], 2, 2.65);
await slidingFront('Wing lounge sliding doors', S0, [13, 0.15], [16.2, 0.15], 2, 2.65);
await wall('Stone pier east, core', S0, 16.2, 0, 17, 0.3, B, 2.65);
await facing('Stone pier east, facing outside', box(16.2, -0.3, -0.3, 17, 0, H));
await facing('Stone pier east, facing inside', box(16.2, 0.3, 0, 17, 0.45, H));
await slidingFront('Kitchen sliding doors', S0, [-6.7, 1.15], [0, 1.15], 5, 2.65);
// Guest block: tiled front, 3.60 m high.
await wall('Guest block front wall west', S0, 17, -1, 18.2, -0.7, B, 3.6, 'TW', TILE);
await wall('Guest block front wall east', S0, 20, -1, 21, -0.7, B, 3.6, 'TW', TILE);
await beam('Guest block front beam', S0, 18.2, -1, 20, -0.7, 2.65, 3.6, 0.95, TILE);
await slidingFront('Guest bedroom sliding doors', S0, [18.2, -0.85], [20, -0.85], 2, 2.65);
await wall('Guest block west cheek', S0, 17, -0.7, 17.3, 0, B, 3.6, 'TW', TILE);
const east = await wall('East wall', S0, 20.7, -0.7, 21, 8.7, B, 3.6);
await fillIn(east, 'IfcWindow', 'Guest bedroom window', 1.4, 1.2, 1.4, 0.9, -1);
await fillIn(east, 'IfcWindow', 'Guest bathroom window', 6.2, 1.0, 1.0, 1.2, -1);
const wingEast = await wall('Wall wing / guest block', S0, 17, 0, 17.3, 8.7, B, H, 'IW');
await fillIn(wingEast, 'IfcDoor', 'Guest bedroom door', 3.3, 0.9, 2.1, 0, 0);
// Inside: the concrete wall between living room and garden room carries the first floor; the others are partitions.
const party = await wall('Wall living room / garden room', S0, 9, 0.3, 9.2, 6.55, B, H, 'RW');
await fillIn(party, 'IfcDoor', 'Door to the garden room', 3.5, 1.0, 2.2, 0, 0);
const stairWall = await wall('Stair wall', S0, 6.2, 7.6, 12.7, 7.7, B, H, 'PW');
await fillIn(stairWall, 'IfcDoor', 'Plant room doors', 10.9, 1.6, 2.0, 0, 0, { type: 'Double door, white', color: WHITE, operation: 'DOUBLE_DOOR_SINGLE_SWING' });
const plantEnd = await wall('Plant room end wall', S0, 12.7, 7.6, 12.8, 8.7, B, 2.4, 'PW');
const hallWall = await wall('Wall hall / wing lounge', S0, 13, 6.4, 17, 6.5, B, H, 'PW');
await fillIn(hallWall, 'IfcDoor', 'Wing lounge door', 15, 0.9, 2.1, 0, 0);
const guestBathWall = await wall('Wall guest bedroom / guest bathroom', S0, 17.3, 5, 20.7, 5.1, B, 3.6, 'PW');
await fillIn(guestBathWall, 'IfcDoor', 'Guest bathroom door', 19.8, 0.8, 2.1, 0, 0);
await make('IfcShadingDevice', 'Entrance canopy', S0, [0, 0, 0], [[box(13.9, 9, 2.5, 15.9, 10.3, 2.56), ANTHRACITE], [box(13.9, 9, 2.44, 13.96, 10.3, 2.5), ANTHRACITE], [box(15.84, 9, 2.44, 15.9, 10.3, 2.5), ANTHRACITE]],
  { predefinedType: 'AWNING', material: STEEL355 });

// ------------------------------------------------------------------------------------------------ stair: concrete flight with a waist slab, oak treads
// 19 risers of 174 mm, 18 goings of 280 mm, 1.0 m wide, between the north wall and the stair wall; the plant room lies under its upper part.
const RISE = Z1 / 19, GOING = 0.28, SX = 6.2, SLOPE = RISE / GOING, soffit = (x) => SLOPE * (x - SX) - 0.26;
{
  const profile = [[SX, B]];
  for (let i = 0; i < 18; i++) profile.push([r3(SX + GOING * i), r3(RISE * (i + 1) - 0.04)], [r3(SX + GOING * (i + 1)), r3(RISE * (i + 1) - 0.04)]);
  profile.push([r3(SX + 18 * GOING), r3(soffit(SX + 18 * GOING))], [r3(SX + (0.26 + B) / SLOPE), B]);
  const flight = await solid('IfcStairFlight', 'Stair flight', S0, prismY(profile.reverse(), 7.7, 8.7), CONCRETE, { predefinedType: 'STRAIGHT', material: RC,
    psets: { Pset_StairFlightCommon: { NumberOfRiser: 19, NumberOfTreads: 18, RiserHeight: r3(RISE), TreadLength: GOING }, ...concrete } });
  const treads = [];
  for (let i = 0; i < 18; i++) treads.push([box(SX + GOING * i - 0.02, 7.7, RISE * (i + 1) - 0.04, SX + GOING * (i + 1), 8.7, RISE * (i + 1)), OAK]);
  const oak = await make('IfcCovering', 'Stair treads', S0, [0, 0, 0], treads, { predefinedType: 'FLOORING', material: 'Oak' });
  const handrail = await solid('IfcRailing', 'Stair handrail', S0, { kind: 'sweep', radius: 0.02, path: [[SX - 0.2, 7.8, 0.95], [SX, 7.8, 0.9 + RISE], [SX + 18 * GOING, 7.8, 0.9 + Z1 - RISE], [SX + 18 * GOING + 0.3, 7.8, 0.9 + Z1]] }, STEEL,
    { predefinedType: 'HANDRAIL', material: 'Stainless steel' });
  const stair = await xeo.root.create({ type: 'IfcStair', name: 'Stair to the first floor', predefinedType: 'STRAIGHT_RUN_STAIR' });
  await xeo.spatial.assign({ targets: [stair.ref], container: S0 });
  await xeo.placement.set({ ref: stair.ref, location: [0, 0, 0], relativeTo: S0 });
  await xeo.aggregate.assign({ parent: stair.ref, children: [flight.ref, oak.ref, handrail.ref] });
  await xeo.spatial.unassign({ targets: [flight.ref, oak.ref, handrail.ref] });
}

// ------------------------------------------------------------------------------------------------ first-floor slab, annex roof, guest block roof
// One slab 30 cm: balcony along the front (0.4 m cantilever), terrace over the wing, openings for the stair and the riser.
const slab1 = await slab('First floor slab with balcony', S1, [[0, -0.4], [17, -0.4], [17, 0], [17.3, 0], [17.3, 8.7], [17, 8.7], [17, 9], [0, 9]], -FIN - SLAB, SLAB, WHITE);
await slabHole('Stair well', slab1, 7.3, 7.7, SX + 18 * GOING, 8.7, -FIN - SLAB, -FIN);
const annexRoof = await slab('Annex roof slab', S0, rect(-7, 1, 0, 8), H, SLAB, WHITE, 'ROOF');
await wall('Guest block wall above the roof terrace', S1, 17, 0, 17.3, 8.7, B, 0.3, 'TW', TILE);
const guestRoof = await slab('Guest block roof slab', S1, rect(17, -1, 21, 9), 0.3, SLAB, WHITE, 'ROOF');

// ------------------------------------------------------------------------------------------------ pergola: steel frame with a solar glass roof
{
  const steel = await material(STEEL355), PX = [-9, -4.85, -0.7], PY = [-5, 0.3], pitch = 8.3 / 6;
  const member = async (cls, name, typeName, location, rotation, geometry) => typed(await xeo.element.add({ type: cls, name, container: S0, location, rotation, color: BLACK, geometry }),
    cls + 'Type', typeName, cls === 'IfcColumn' ? 'COLUMN' : 'BEAM', { [cls === 'IfcColumn' ? 'Pset_ColumnCommon' : 'Pset_BeamCommon']: { LoadBearing: true, IsExternal: true } }, steel);
  const hollow = (w, h, t) => ({ type: 'IfcRectangleHollowProfileDef', ProfileType: 'AREA', XDim: w, YDim: h, WallThickness: t });
  for (const [i, x] of PX.entries()) for (const [j, y] of PY.entries()) {
    await member('IfcColumn', `Pergola post ${i + 1}.${j + 1}`, 'Steel post SHS 140 x 8', [x + 0.07, y + 0.07, 0], 0, { kind: 'column', profile: hollow(0.14, 0.14, 0.008), height: 2.8 });
    await footing(`Pergola pad ${i + 1}.${j + 1}`, SF, x - 0.28, y - 0.28, x + 0.42, y + 0.42, -0.75, -0.15, 'PAD_FOOTING');
  }
  for (const [j, y] of PY.entries()) await member('IfcBeam', 'Pergola beam ' + (j + 1), 'Steel beam RHS 220 x 140 x 8', [-9, y + 0.07, 2.91], 0, { kind: 'beam', profile: hollow(0.14, 0.22, 0.008), length: 8.44 });
  for (let i = 0; i <= 6; i++) await member('IfcBeam', 'Pergola rafter ' + (i + 1), 'Steel rafter RHS 220 x 100 x 6', [r3(-9 + i * pitch + 0.05), -4.86, 2.91], 90, { kind: 'beam', profile: hollow(0.1, 0.22, 0.006), length: 5.16 });
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
    const x = -9 + i * pitch + 0.12, y = -4.95 + j * 1.335;
    inSystem('pv', await solid('IfcPlate', `Solar glass ${i + 1}.${j + 1}`, S0, box(x, y, 3.02, x + pitch - 0.14, y + 1.295, 3.05), SOLAR, { objectType: 'Photovoltaic glass', material: 'Photovoltaic glass' }));
  }
}

// ------------------------------------------------------------------------------------------------ first floor: walls, glass fronts, balustrades
// White frame x 0..13; the glass fronts are set back 2.4 m behind the balcony edge, the roof sails 1.4 m over the balcony.
// Bearing walls stand on the beams and the wall below: west, east and north in block, lines B, C and 2 in concrete.
await wall('First floor west wall', S1, 0, 1, 0.3, 9, B, H);
const north1 = await wall('First floor north wall', S1, 0.3, 8.7, 12.7, 9, B, H);
await fillIn(north1, 'IfcWindow', 'Staircase window', 7.8, 3.2, 2.3, 0.3, 1, { panels: 3 });
const east1 = await wall('First floor east wall', S1, 12.7, 1, 13, 9, B, H);
await fillIn(east1, 'IfcDoor', 'Door to the roof terrace', 2.8, 2.2, 2.3, 0, -1, { glass: true, panels: 2, type: 'Terrace door, glazed', operation: 'DOUBLE_DOOR_SINGLE_SWING' });
const wallB1 = await wall('Wall master bedroom / bathroom and hallway', S1, 5.8, 1.8, 6, 8.7, B, H, 'RW');
await fillIn(wallB1, 'IfcDoor', 'Master bedroom door', 6.55, 0.9, 2.1, 0, 0);
await wall('Wall bathroom / studio', S1, 9, 1.8, 9.2, 6.3, B, H, 'RW');
const hallway1 = await wall('Hallway wall', S1, 6, 6.3, 12.7, 6.5, B, H, 'RW');
await fillIn(hallway1, 'IfcDoor', 'Bathroom door', 6.25, 0.9, 2.1, 0, 0);
await fillIn(hallway1, 'IfcDoor', 'Studio door', 10.4, 0.9, 2.1, 0, 0);
const bay = await wall('Tiled bay front wall', S1, 5.8, 1.5, 9.2, 1.8, B, H, 'TW', TILE);
await fillIn(bay, 'IfcWindow', 'Bathroom window', 6.35, 0.6, 1.3, 1.0, -1);
await covering('Tiled bay cladding west', S1, box(5.78, 1.8, 0, 5.8, 2.27, H), TILE, 'CLADDING', 'Porcelain tile on adhesive');
await covering('Tiled bay cladding east', S1, box(9.2, 1.8, 0, 9.22, 2.27, H), TILE, 'CLADDING', 'Porcelain tile on adhesive');
for (const [i, [x0, x1]] of [[0.3, 5.8], [6, 9], [9.2, 12.7]].entries()) await beam('Roof beam ' + (i + 1), S1, x0, 2.275, x1, 2.525, 2.7, H, 0.5);
await slidingFront('Master bedroom sliding doors', S1, [0.3, 2.4], [5.8, 2.4], 3, 2.7);
await slidingFront('Studio sliding doors', S1, [9.2, 2.4], [12.7, 2.4], 2, 2.7);
await glassRail('Balcony balustrade', S1, [0.05, -0.35], [17, -0.35]);
await glassRail('Balcony balustrade west', S1, [0.06, -0.32], [0.06, 1]);
await glassRail('Roof terrace balustrade north', S1, [13, 8.9], [17, 8.9]);
await glassRail('Stair well balustrade', S1, [7.3, 7.72], [SX + 18 * GOING, 7.72], false);
await glassRail('Stair well balustrade west', S1, [7.32, 7.75], [7.32, 8.7], false);

// ------------------------------------------------------------------------------------------------ roofs: slab, parapets with coping, insulation laid to falls, gravel
const roof = await slab('Roof slab', S2, rect(0, 1, 13, 9), -SLAB, SLAB, WHITE, 'ROOF');
// A flat roof on a slab: parapets on its edges (z0..z1), insulation falling from `high` to `low` across the inner field, then membrane and gravel.
// `fall` = 'north' or 'west': where the water runs to. roofTop(name)(x, y) gives the top of the gravel for what stands on the roof.
const roofTop = {};
async function flatRoof(name, container, [x0, y0, x1, y1], z0, z1, sides, fall, low, high) {
  const edges = { south: [x0, y0, x1, y0 + 0.3], north: [x0, y1 - 0.3, x1, y1], west: [x0, y0 + 0.3, x0 + 0.3, y1 - 0.3], east: [x1 - 0.3, y0 + 0.3, x1, y1 - 0.3] }, cap = [], parapets = {};
  for (const side of sides) {
    const [a, b, c, d] = edges[side];
    parapets[side] = await wall(`${name} parapet ${side}`, container, a, b, c, d, z0, z1, 'PA');
    // the coping overhangs 2 cm, but not at an end that meets a higher wall
    cap.push([side === 'south' || side === 'north' ? box(a - (sides.includes('west') ? 0.02 : 0), b - 0.02, z1, c + (sides.includes('east') ? 0.02 : 0), d + 0.02, z1 + 0.03) : box(a - 0.02, b, z1, c + 0.02, d, z1 + 0.03), COPING]);
  }
  await make('IfcCovering', name + ' parapet coping', container, [0, 0, 0], cap, { predefinedType: 'USERDEFINED', objectType: 'Coping', material: 'Aluminium sheet' });
  const ix0 = sides.includes('west') ? x0 + 0.3 : x0, ix1 = sides.includes('east') ? x1 - 0.3 : x1, iy0 = y0 + 0.3, iy1 = y1 - 0.3;
  const layer = (bottomLow, bottomHigh, topLow, topHigh) => fall === 'north'
    ? prismX([[iy0, z0 + bottomHigh], [iy1, z0 + bottomLow], [iy1, z0 + topLow], [iy0, z0 + topHigh]], ix0, ix1)
    : prismY([[ix0, z0 + bottomLow], [ix1, z0 + bottomHigh], [ix1, z0 + topHigh], [ix0, z0 + topLow]], iy0, iy1);
  await covering(name + ' insulation', container, layer(0, 0, low, high), INSULATION, 'INSULATION', 'PIR insulation laid to falls');
  await covering(name + ' gravel', container, layer(low, high, low + 0.05, high + 0.05), GRAVEL, 'ROOFING', 'Membrane and gravel');
  roofTop[name] = (x, y) => z0 + 0.05 + (fall === 'north' ? high - (high - low) * (y - iy0) / (iy1 - iy0) : low + (high - low) * (x - ix0) / (ix1 - ix0));
  return parapets;
}
const roofParapets = await flatRoof('Roof', S2, [0, 1, 13, 9], 0, 0.5, ['south', 'north', 'west', 'east'], 'north', 0.12, 0.24);
const annexParapets = await flatRoof('Annex roof', S0, [-7, 1, 0, 8], H + SLAB, H + SLAB + 0.4, ['south', 'north', 'west'], 'west', 0.1, 0.18);
const guestParapets = await flatRoof('Guest block roof', S1, [17, -1, 21, 9], 0.6, 1.05, ['south', 'north', 'west', 'east'], 'north', 0.1, 0.22);

// ------------------------------------------------------------------------------------------------ riser shaft and slab openings
// One shaft next to the first-floor bathroom, from the ground floor to the roof: soil stack, water, heat pump pipes, PV conduit.
const SHAFT = [8.55, 5.05, 9, 6.25];
await slabHole('Riser opening, first floor', slab1, 8.55, 5.35, 8.97, 6.27, -FIN - SLAB, -FIN);
await slabHole('Riser opening, roof', roof, 8.55, 5.1, 8.97, 6.27, -SLAB, 0);
await slabHole('Heating riser opening', slab1, 9.44, 6.57, 9.68, 6.67, -FIN - SLAB, -FIN);
const casing = {};
for (const [storey, north, top] of [[S0, 6.25, H], [S1, 6.3, H]]) {
  const level = storey === S0 ? 'ground floor' : 'first floor';
  casing['west, ' + level] = await wall(`Shaft casing west, ${level}`, storey, 8.5, 5, 8.55, north, B, top, 'SC');
  casing['south, ' + level] = await wall(`Shaft casing south, ${level}`, storey, 8.55, 5, 9, 5.05, B, top, 'SC');
}
casing.north = await wall('Shaft casing north, ground floor', S0, 8.5, 6.25, 9, 6.3, B, 2.7, 'SC');

// ------------------------------------------------------------------------------------------------ rooms: floor build-up, ceiling, space, lights, underfloor heating
const FLOORS = { stone: ['limestone tile', FLOOR], tile: ['porcelain tile', FLOORTILE], oak: ['oak parquet', PARQUET], screed: ['sealer', CONCRETE] };
const pipe = async (system, name, container, radius, path, color, mat, cls = 'IfcPipeSegment', predefinedType = 'RIGIDSEGMENT') =>
  inSystem(system, await solid(cls, name, container, { kind: 'sweep', radius, path: path.map((p) => p.map(r3)) }, color, { predefinedType, material: mat }));
// A heating loop: lanes 25 cm apart along the longer side of a rectangle.
function serpentine([x0, y0, x1, y1], z, spacing = 0.25, inset = 0.25) {
  const a0 = x0 + inset, a1 = x1 - inset, b0 = y0 + inset, b1 = y1 - inset, alongX = a1 - a0 >= b1 - b0, path = [];
  for (let i = 0; i <= Math.floor((alongX ? b1 - b0 : a1 - a0) / spacing); i++) {
    const t = (alongX ? b0 : a0) + i * spacing, ends = alongX ? [a0, a1] : [b0, b1];
    for (const e of i % 2 ? ends.reverse() : ends) path.push(alongX ? [e, t, z] : [t, e, z]);
  }
  return path;
}
const downlight = async (name, container, x, y, z) => typed(inSystem('light', await solid('IfcLightFixture', name, container, cyl(x, y, z - 0.015, 0.045, 0.015), WARM, { predefinedType: 'POINTSOURCE' })),
  'IfcLightFixtureType', 'LED downlight 8 W', 'POINTSOURCE');
// rects = [x0, y0, x1, y1] pieces of the room between walls and columns; the first one gets the heating loop unless `loop` names another field.
async function room(number, name, storey, rects, floor, { height = H, suspended = false, loop = rects[0], shape = null } = {}) {
  const [finish, color] = FLOORS[floor], floorArea = rects.reduce((sum, [x0, y0, x1, y1]) => sum + (x1 - x0) * (y1 - y0), 0);
  const build = `Floor 10: insulation, ${floor === 'screed' ? 'screed' : 'heated screed'}, ${finish}`;
  await typed(await make('IfcCovering', name + ' floor', storey, [0, 0, 0], rects.map(([x0, y0, x1, y1]) => [box(x0, y0, -FIN, x1, y1, 0), color]), { predefinedType: 'FLOORING' }),
    'IfcCoveringType', build, 'FLOORING', null, await material(build, [{ material: 'Insulation board', thickness: 0.03 }, { material: 'Cement screed', thickness: 0.055 }, { material: finish, thickness: 0.015 }]));
  if (suspended) await typed(await make('IfcCovering', name + ' ceiling', storey, [0, 0, 0], rects.map(([x0, y0, x1, y1]) => [box(x0, y0, height, x1, y1, height + 0.02), WHITE]), { predefinedType: 'CEILING' }),
    'IfcCoveringType', 'Suspended ceiling: plasterboard on a metal grid', 'CEILING', null, await material('Plasterboard'));
  const space = await xeo.root.create({ type: 'IfcSpace', name: number, predefinedType: 'INTERNAL', attributes: { LongName: name, CompositionType: 'ELEMENT' } });
  await xeo.aggregate.assign({ parent: storey, children: [space.ref] });
  await xeo.placement.set({ ref: space.ref, location: [0, 0, 0], relativeTo: storey });
  for (const item of shape ? [shape] : rects.map(([x0, y0, x1, y1]) => box(x0, y0, 0, x1, y1, height))) await xeo.geometry.add({ target: space.ref, item, style: await styleOf(SPACE) });
  await xeo.pset.add({ name: 'Pset_SpaceCommon', properties: { Reference: number, IsExternal: false }, targets: [space.ref] });
  await quantities(space, 'Qto_SpaceBaseQuantities', { NetFloorArea: { area: r3(floorArea) }, Height: { length: height }, ...(shape ? {} : { NetVolume: { volume: r3(floorArea * height) } }) });
  let n = 0;
  for (const [x0, y0, x1, y1] of rects) {
    if (Math.min(x1 - x0, y1 - y0) < 1.4) continue;
    const nx = Math.max(1, Math.round((x1 - x0) / 2.5)), ny = Math.max(1, Math.round((y1 - y0) / 2.5));
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      // a light that would hit a downstand beam sits on the beam's soffit, on its axis
      const x = x0 + (x1 - x0) * (i + 0.5) / nx, y = y0 + (y1 - y0) * (j + 0.5) / ny;
      const b = BEAMS.find((q) => q.container === storey && x > q.x0 - 0.05 && x < q.x1 + 0.05 && y > q.y0 - 0.05 && y < q.y1 + 0.05);
      await downlight(`${name} downlight ${++n}`, storey, b && !b.alongX ? (b.x0 + b.x1) / 2 : x, b && b.alongX ? (b.y0 + b.y1) / 2 : y, b ? Math.min(b.z0, height) : height);
    }
  }
  if (floor !== 'screed') await pipe('heat', name + ' underfloor heating loop', storey, 0.008, serpentine(loop, -0.035), UFH, 'PE-RT pipe 16 x 2', 'IfcPipeSegment', 'FLEXIBLESEGMENT');
}
await room('0.01', 'Kitchen', S0, [[-6.7, 1.3, 0, 7.7], [0, 1.3, 0.3, 6.25], [0, 6.55, 0.3, 7.7]], 'stone', { loop: [-6.7, 1.3, 0, 7] });
await room('0.02', 'Living room', S0, [[0.3, 0.3, 9, 5], [0.3, 5, 8.5, 6.25], [0.3, 6.25, 5.75, 6.55], [0.3, 6.55, 6.2, 8.7]], 'stone');
await room('0.03', 'Garden room', S0, [[9.2, 0.3, 12.7, 6.55], [12.7, 0.3, 13, 6.25]], 'stone');
await room('0.04', 'Hallway', S0, [[6.2, 6.55, 12.7, 7.6], [6.05, 6.25, 8.5, 6.55], [8.5, 6.3, 9, 6.55]], 'stone', { height: 2.3, suspended: true });
await room('0.05', 'Plant room', S0, [[6.46, 7.7, 12.7, 8.7]], 'screed', {
  shape: prismY([[6.62, 0], [12.7, 0], [12.7, H], [SX + 18 * GOING, H], [SX + 18 * GOING, r3(soffit(SX + 18 * GOING))]], 7.7, 8.7) });
await downlight('Plant room light', S0, 11.9, 8.2, H);
await room('0.06', 'Entrance hall', S0, [[13, 6.5, 17, 8.7], [12.7, 6.55, 13, 7.6], [12.8, 7.6, 13, 8.7]], 'stone');
await room('0.07', 'Wing lounge', S0, [[13, 0.3, 17, 6.4]], 'stone');
await room('0.08', 'Guest bedroom', S0, [[17.3, -0.7, 20.7, 5]], 'oak', { height: 3.6 });
await room('0.09', 'Guest bathroom', S0, [[17.3, 5.1, 20.7, 8.7]], 'tile', { height: 2.6, suspended: true, loop: [18.7, 5.4, 20.5, 7.4] });
await room('1.01', 'Master bedroom', S1, [[0.3, 2.55, 5.8, 8.7]], 'oak');
await room('1.02', 'Bathroom', S1, [[6, 1.8, 9, 5], [6, 5, 8.5, 6.3]], 'tile', { height: 2.6, suspended: true, loop: [6.2, 2.9, 8.2, 4.9] });
await room('1.03', 'Studio', S1, [[9.2, 2.55, 12.7, 6.3]], 'oak');
await room('1.04', 'Upper hallway', S1, [[6, 6.5, 12.7, 7.7], [6, 7.7, 7.3, 8.7], [SX + 18 * GOING, 7.7, 12.7, 8.7]], 'oak');
// Balcony and roof terrace: insulation and pavers on pedestals on the same slab.
for (const [name, rects] of [['Balcony paving', [[0, -0.4, 13, 1], [0.3, 1, 5.8, 2.25], [5.8, 1, 9.2, 1.5], [9.2, 1, 12.7, 2.25]]], ['Roof terrace paving', [[13, -0.4, 17, 9]]]])
  await typed(await make('IfcCovering', name, S1, [0, 0, 0], rects.map(([x0, y0, x1, y1]) => [box(x0, y0, -FIN, x1, y1, 0), PAVING]), { predefinedType: 'FLOORING' }),
    'IfcCoveringType', 'Terrace 10: insulation, pavers on pedestals', 'FLOORING', null, await material('Terrace 10: insulation, pavers on pedestals', [{ material: 'XPS insulation', thickness: 0.06 }, { material: 'Limestone paver on pedestals', thickness: 0.04 }]));

// Switches (s, 1.05 m), sockets (o, 0.30 m unless given), thermostats (t, 1.40 m) on the wall faces: [kind, storey, room, x, y, side the plate looks to, z].
const DEVICES = [['s', S0, 'Kitchen', 0.15, 1.3, 'N'], ['o', S0, 'Kitchen', -5.9, 7.68, 'S', 1.15], ['o', S0, 'Kitchen', -2.2, 7.68, 'S', 1.15], ['o', S0, 'Kitchen', -6.7, 2, 'E'], ['t', S0, 'Kitchen', -6.7, 2.4, 'E'],
  ['s', S0, 'Living room', 9, 4.7, 'W'], ['t', S0, 'Living room', 9, 4.85, 'W'], ['o', S0, 'Living room', 9, 2.5, 'W'], ['o', S0, 'Living room', 9, 4.4, 'W'], ['o', S0, 'Living room', 1.2, 8.7, 'S'], ['o', S0, 'Living room', 3, 8.7, 'S'],
  ['s', S0, 'Garden room', 9.2, 4.7, 'E'], ['t', S0, 'Garden room', 9.2, 4.85, 'E'], ['o', S0, 'Garden room', 9.2, 1.5, 'E'], ['o', S0, 'Garden room', 9.2, 5.5, 'E'],
  ['s', S0, 'Wing lounge', 14.85, 6.4, 'S'], ['t', S0, 'Wing lounge', 14.6, 6.4, 'S'], ['o', S0, 'Wing lounge', 13.6, 6.4, 'S'], ['o', S0, 'Wing lounge', 16.5, 6.4, 'S'], ['o', S0, 'Wing lounge', 17, 1.5, 'W'],
  ['s', S0, 'Entrance hall', 15.7, 8.7, 'S'], ['o', S0, 'Entrance hall', 16.3, 8.7, 'S'], ['t', S0, 'Entrance hall', 14.7, 6.5, 'N'], ['s', S0, 'Hallway', 6.6, 7.6, 'S'], ['o', S0, 'Hallway', 9, 7.6, 'S'],
  ['s', S0, 'Plant room', 10.82, 7.7, 'N'], ['o', S0, 'Plant room', 12.6, 7.7, 'N'], ['s', S0, 'Guest bedroom', 17.3, 3.15, 'E'], ['t', S0, 'Guest bedroom', 17.3, 2.95, 'E'], ['o', S0, 'Guest bedroom', 17.3, 2.6, 'E'],
  ['o', S0, 'Guest bedroom', 20.7, 3.6, 'W'], ['s', S0, 'Guest bathroom', 19.6, 5.1, 'N'], ['o', S0, 'Guest bathroom', 17.3, 6.75, 'E', 1.15],
  ['s', S1, 'Master bedroom', 5.8, 6.35, 'W'], ['t', S1, 'Master bedroom', 5.8, 6.1, 'W'], ['o', S1, 'Master bedroom', 5.8, 5, 'W'], ['o', S1, 'Master bedroom', 0.3, 6.5, 'E'], ['o', S1, 'Master bedroom', 0.3, 4, 'E'],
  ['s', S1, 'Bathroom', 7.3, 6.5, 'N'], ['o', S1, 'Bathroom', 9, 2.6, 'W', 1.3], ['s', S1, 'Studio', 11.5, 6.3, 'S'], ['t', S1, 'Studio', 11.75, 6.3, 'S'], ['o', S1, 'Studio', 9.2, 5.5, 'E'], ['o', S1, 'Studio', 12.7, 5.6, 'W'],
  ['s', S1, 'Upper hallway', 10.2, 6.5, 'N'], ['o', S1, 'Upper hallway', 6.6, 6.5, 'N']];
const KINDS = { s: ['IfcSwitchingDevice', 'switch', 'TOGGLESWITCH', 1.05, 'light', WHITE], o: ['IfcOutlet', 'socket', 'POWEROUTLET', 0.3, 'power', WHITE], t: ['IfcUnitaryControlElement', 'thermostat', 'THERMOSTAT', 1.4, 'heat', FLOORTILE] };
const numbers = new Map();
for (const [kind, storey, roomName, x, y, side, height] of DEVICES) {
  const [cls, label, predefinedType, z0, system, color] = KINDS[kind], z = height ?? z0, key = roomName + ' ' + label, n = (numbers.get(key) ?? 0) + 1;
  numbers.set(key, n);
  const plate = side === 'E' ? box(x, y - 0.04, z - 0.04, x + 0.012, y + 0.04, z + 0.04) : side === 'W' ? box(x - 0.012, y - 0.04, z - 0.04, x, y + 0.04, z + 0.04)
    : side === 'N' ? box(x - 0.04, y, z - 0.04, x + 0.04, y + 0.012, z + 0.04) : box(x - 0.04, y - 0.012, z - 0.04, x + 0.04, y, z + 0.04);
  await typed(inSystem(system, await solid(cls, kind === 'o' ? `${key} ${n}` : key, storey, plate, color, { predefinedType })), cls + 'Type', kind === 'o' ? 'Socket outlet 230 V, 16 A' : kind === 's' ? 'Light switch' : 'Room thermostat', predefinedType);
}
for (const [name, storey, x, y, z] of [['Hallway', S0, 9.5, 7.07, 2.3], ['Living room', S0, 4.5, 3.3, H], ['Guest bedroom', S0, 19, 2.2, 3.6], ['Upper hallway', S1, 9, 7.1, H], ['Master bedroom', S1, 3, 5.6, H], ['Studio', S1, 11, 4.3, H]])
  inSystem('fire', await solid('IfcSensor', name + ' smoke detector', storey, cyl(x, y, z - 0.035, 0.055, 0.035), WHITE, { predefinedType: 'SMOKESENSOR' }));

// ------------------------------------------------------------------------------------------------ bathrooms
// Local coordinates as for furniture. The WC backs onto local +y, the shower has walls at local -x and +y, the radiator hangs on a wall at local y = 0.
const wc = (name, c, at, rot) => put('IfcSanitaryTerminal', name, c, at, rot, [[box(-0.05, 0.55, 0, 0.43, 0.7, 1.15), WHITE], [box(0.02, 0.14, 0.12, 0.36, 0.55, 0.42), WHITE], [cyl(0.19, 0.16, 0.12, 0.17, 0.3), WHITE],
  [cyl(0.19, 0.16, 0.42, 0.175, 0.02), WHITE], [box(0.015, 0.16, 0.42, 0.365, 0.5, 0.44), WHITE], [box(0.11, 0.54, 0.95, 0.27, 0.55, 1.05), STEEL]], { predefinedType: 'TOILETPAN' });
const shower = (name, c, at, rot) => put('IfcSanitaryTerminal', name, c, at, rot, [[box(0, 0, 0, 1.3, 1.1, 0.04), WHITE], [box(0, 0, 0.04, 1.3, 0.015, 2.1), GLASS], [box(1.285, 0.5, 0.04, 1.3, 1.1, 2.1), GLASS],
  [cyl(0.55, 0.6, 2.15, 0.16, 0.02), STEEL], [box(0, 0.59, 2.17, 0.55, 0.61, 2.19), STEEL], [box(0, 0.5, 1.1, 0.03, 0.7, 1.2), STEEL], [cyl(0.65, 0.55, 0.04, 0.05, 0.003), STEEL]], { predefinedType: 'SHOWER' });
const vanity = (name, c, at, rot, basins) => put('IfcSanitaryTerminal', name, c, at, rot, [...unitParts(Array(basins).fill([0.75, 'drawers']), 0.5, 0.3, 0.5, OAK, OAK),
  [box(-0.02, -0.02, 0.8, basins * 0.75 + 0.02, 0.5, 0.84), WHITE],
  ...Array.from({ length: basins }, (_, i) => 0.375 + 0.75 * i).flatMap((x) => [[cyl(x, 0.24, 0.84, 0.2, 0.12), WHITE], [cyl(x, 0.24, 0.96, 0.17, 0.003), MIRROR],
    [cyl(x, 0.46, 0.84, 0.015, 0.3), STEEL], [box(x - 0.012, 0.3, 1.11, x + 0.012, 0.46, 1.135), STEEL]])], { predefinedType: 'WASHHANDBASIN' });
const towelRadiator = (name, c, at, rot) => put('IfcSpaceHeater', name, c, at, rot, [[box(0, 0.01, 0.6, 0.03, 0.04, 1.8), STEEL], [box(0.47, 0.01, 0.6, 0.5, 0.04, 1.8), STEEL],
  ...Array.from({ length: 9 }, (_, k) => [box(0.03, 0.015, 0.68 + 0.13 * k, 0.47, 0.035, 0.7 + 0.13 * k), STEEL]), [box(0.06, 0.035, 1.3, 0.44, 0.075, 1.76), LINEN]], { predefinedType: 'RADIATOR' }).then((e) => inSystem('heat', e));
const mirror = (name, c, glass, frame) => make('IfcFurnishingElement', name, c, [0, 0, 0], [[glass, MIRROR], [frame, OAK]], { objectType: 'Mirror' });
// First floor (x 6..9, y 1.8..6.3, reaching into the tiled bay): the east wall is the wet wall. From the south: tub, double vanity in front
// of a pre-wall, WC next to the shaft; the shower stands against the shaft, so every drain is close to the soil stack.
await put('IfcSanitaryTerminal', 'Bathtub', S1, [8.85, 1.85, 0], 90, [[box(0, 0, 0, 0.85, 1.8, 0.6), WHITE], [box(0.07, 0.07, 0.6, 0.78, 1.73, 0.603), WATER],
  [box(-0.05, 0.86, 0.74, 0.2, 0.9, 0.77), STEEL], [box(-0.05, 0.8, 0.84, -0.01, 0.96, 0.88), STEEL], [box(0.1, 1.5, 0.603, 0.75, 1.68, 0.68), LINEN]], { predefinedType: 'BATH' });
await make('IfcCovering', 'Bathroom pre-wall', S1, [0, 0, 0], [[box(8.85, 1.8, 0, 8.87, 4.52, 1.15), WHITE], [box(8.87, 1.8, 1.13, 9, 4.52, 1.15), WHITE]], { predefinedType: 'CLADDING', objectType: 'Pre-wall installation', material: 'Plasterboard' });
await vanity('Double vanity', S1, [8.35, 4.25, 0], -90, 2);
await mirror('Bathroom mirror', S1, box(8.98, 2.8, 1.25, 8.995, 4.2, 2.05), box(8.995, 2.77, 1.22, 9, 4.23, 2.08));
for (const [i, y] of [3, 3.8].entries()) inSystem('light', await solid('IfcLightFixture', 'Mirror light ' + (i + 1), S1, box(8.92, y, 2.12, 9, y + 0.2, 2.17), WARM, { predefinedType: 'POINTSOURCE' }));
await wc('WC', S1, [8.3, 4.95, 0], -90);
await shower('Walk-in shower', S1, [7.4, 6.3, 0], -90);
await towelRadiator('Towel radiator', S1, [6, 4.9, 0], -90);
await rug('Bath mat', S1, 7.5, 2.8, 8.2, 3.3, WHITE);
await make('IfcFurnishingElement', 'Laundry basket', S1, [6.35, 2.2, 0], [[cyl(0, 0, 0, 0.22, 0.55), LINEN], [cyl(0, 0, 0.55, 0.23, 0.02), OAK]], { objectType: 'Laundry basket' });
// Guest bathroom (x 17.3..20.7, y 5.1..8.7): shower in the north-west corner, WC on the north wall, vanity on the west wall.
await shower('Guest shower', S0, [17.3, 7.6, 0], 0);
await wc('Guest WC', S0, [19, 8, 0], 0);
await vanity('Guest vanity', S0, [17.8, 5.7, 0], 90, 1);
await mirror('Guest bathroom mirror', S0, box(17.305, 5.75, 1.05, 17.32, 6.4, 1.95), box(17.3, 5.72, 1.02, 17.305, 6.43, 1.98));
await towelRadiator('Guest towel radiator', S0, [18.3, 5.1, 0], 0);
await rug('Guest bath mat', S0, 18.75, 7.2, 19.45, 7.7, WHITE);

// ------------------------------------------------------------------------------------------------ furniture: ground floor
await rug('Living room rug', S0, 2.2, 1.6, 7, 5.2);
await sofa('Living room sofa', S0, [2.8, 4.1, 0], 0, 3.2);
await sofa('Living room sofa, short side', S0, [6.3, 4.0, 0], -90, 2.2);
await sofa('Living room armchair', S0, [3.3, 2.5, 0], 90, 0.95);
await table('Coffee table', S0, [3.7, 2.5, 0], 0, 1.4, 0.8, 0.38);
await put('IfcFurniture', 'Sideboard with screen', S0, [1.2, 6.6, 0], 0, [[box(0, 0, 0, 3.6, 0.45, 0.45), OAK], [box(0.9, 0.18, 0.7, 2.7, 0.24, 1.7), BLACK]]);
await table('Dining table', S0, [11.8, 4.2, 0], 90, 2.0, 1.0, 0.76);
for (const [i, y] of [4.5, 5.4].entries()) { await chair('Dining chair ' + (2 * i + 1), S0, [10.7, y, 0], 90); await chair('Dining chair ' + (2 * i + 2), S0, [11.9, y + 0.46, 0], -90); }
await sofa('Garden room sofa', S0, [10.2, 1.2, 0], 0, 2.2);
await rug('Wing lounge rug', S0, 13.6, 1.2, 16.6, 4.4);
await sofa('Wing lounge sofa', S0, [13.8, 3.2, 0], 0, 2.6);
await sofa('Wing lounge armchair', S0, [15.9, 2.9, 0], -90, 0.95);
await table('Wing lounge table', S0, [14.5, 1.9, 0], 0, 1.1, 0.7, 0.36);
await cabinet('Hall wardrobe', S0, [13.2, 6.55, 0], 0, 1.4, 0.45, 2.2, WHITE);
await rug('Door mat', S0, 14.4, 8.05, 15.4, 8.6, LINEN);
await bed('Guest bed', S0, [18.1, 1.2, 0], 0, 1.8);
await cabinet('Guest nightstand west', S0, [17.5, 2.9, 0], 0, 0.5, 0.4, 0.5);
await cabinet('Guest nightstand east', S0, [20, 2.9, 0], 0, 0.5, 0.4, 0.5);
await cabinet('Guest wardrobe', S0, [17.35, 4.35, 0], 0, 2.4, 0.6, 2.3, WHITE);
for (const [i, x] of [17.35, 20.1].entries()) await curtain('Guest bedroom curtain ' + (i + 1), S0, x, -0.62, x + 0.55, -0.54);
// Kitchen in the annex: base run with sink, dishwasher and hob along the north wall, wall units and hood above, oven tower and
// fridge at the east end, island with stools and pendant lamps.
const KX = -6.6, KY = 7.08;   // front left corner of the base run
await put('IfcFurniture', 'Kitchen base units', S0, [KX, KY, 0], 0, [
  ...unitParts([[0.6, 'drawers'], [0.6, 'door'], [0.6, 'open'], [0.9, 'door'], [0.6, 'drawers'], [0.9, 'drawers'], [0.6, 'door'], [0.3, 'door']], 0.62, 0.1, 0.78, ANTHRACITE, TILE),
  [box(-0.01, -0.03, 0.88, 5.1, 0.62, 0.92), WHITE]]);
await put('IfcElectricAppliance', 'Dishwasher', S0, [KX, KY, 0], 0, applianceFront(1.2, 1.8, 0.1, 0.88, STEEL), { predefinedType: 'DISHWASHER' });
await make('IfcSanitaryTerminal', 'Kitchen sink', S0, [KX + 1.9, KY + 0.1, 0.92], [[box(0, 0, 0, 0.7, 0.42, 0.006), STEEL], [box(0.03, 0.03, 0.006, 0.42, 0.39, 0.008), ANTHRACITE],
  [cyl(0.56, 0.37, 0, 0.02, 0.32), STEEL], [box(0.54, 0.14, 0.3, 0.58, 0.37, 0.33), STEEL]], { predefinedType: 'SINK' });
await make('IfcElectricAppliance', 'Induction hob', S0, [KX + 3.05, KY + 0.08, 0.92], [[box(0, 0, 0, 0.8, 0.5, 0.008), BLACK],
  ...[[0.2, 0.14], [0.6, 0.14], [0.2, 0.37], [0.6, 0.37]].map(([x, y]) => [cyl(x, y, 0.008, 0.085, 0.002), FLOORTILE])], { predefinedType: 'ELECTRICCOOKER' });
await make('IfcElectricAppliance', 'Extractor hood', S0, [KX + 3.0, KY + 0.12, 0], [[box(0, 0, 1.62, 0.9, 0.5, 1.7), STEEL], [box(0.3, 0.2, 1.7, 0.6, 0.5, 2.55), STEEL]],
  { predefinedType: 'USERDEFINED', objectType: 'Extractor hood' });
await put('IfcFurniture', 'Kitchen wall units west', S0, [KX, 7.35, 0], 0, unitParts([[0.6, 'door'], [0.6, 'door'], [0.6, 'door'], [0.6, 'door'], [0.6, 'door']], 0.35, 1.45, 0.7, OAK, OAK, false));
await put('IfcFurniture', 'Kitchen wall units east', S0, [KX + 3.9, 7.35, 0], 0, unitParts([[0.6, 'door'], [0.6, 'door']], 0.35, 1.45, 0.7, OAK, OAK, false));
await covering('Kitchen splashback', S0, box(KX, 7.68, 0.92, KX + 5.1, 7.7, 1.45), LINEN, 'CLADDING', 'Glass splashback');
await put('IfcFurniture', 'Kitchen tall units', S0, [KX + 5.1, KY, 0], 0, [...unitParts([[0.6, 'open'], [0.75, 'open']], 0.62, 0.1, 2.2, OAK, OAK),
  [box(0.004, 0, 0.104, 0.596, 0.02, 0.85), OAK], [box(0.004, 0, 1.87, 0.596, 0.02, 2.296), OAK]]);
await put('IfcElectricAppliance', 'Oven', S0, [KX + 5.1, KY, 0], 0, applianceFront(0, 0.6, 0.86, 1.48, BLACK), { predefinedType: 'ELECTRICCOOKER' });
await put('IfcElectricAppliance', 'Microwave', S0, [KX + 5.1, KY, 0], 0, applianceFront(0, 0.6, 1.49, 1.86, BLACK), { predefinedType: 'MICROWAVE' });
await put('IfcElectricAppliance', 'Fridge-freezer', S0, [KX + 5.1, KY, 0], 0, [...applianceFront(0.6, 1.35, 0.1, 0.95, STEEL, true), ...applianceFront(0.6, 1.35, 0.96, 2.3, STEEL, true)],
  { predefinedType: 'FRIDGE_FREEZER' });
await put('IfcFurniture', 'Kitchen island', S0, [-2, 5.4, 0], 180, [...unitParts([[0.6, 'drawers'], [0.9, 'door'], [0.9, 'door'], [0.6, 'drawers']], 0.85, 0.1, 0.78, OAK, OAK),
  [box(-0.03, -0.03, 0.88, 3.03, 1.15, 0.92), WHITE]]);
for (let i = 0; i < 4; i++) await put('IfcFurniture', 'Bar stool ' + (i + 1), S0, [-4.6 + i * 0.75, 4.0, 0], 0, [[cyl(0, 0, 0.62, 0.19, 0.06), LINEN], [cyl(0, 0, 0, 0.03, 0.62), BLACK],
  [cyl(0, 0, 0, 0.17, 0.02), BLACK], [cyl(0, 0, 0.25, 0.15, 0.015), STEEL]], { predefinedType: 'CHAIR' });
for (const [i, x] of [-4.5, -3.5, -2.5].entries()) await pendant('Island pendant lamp ' + (i + 1), S0, [x, 4.95, 0], H);
await make('IfcFurnishingElement', 'Fruit bowl', S0, [-3.5, 4.9, 0.92], [[lathe([[0.06, 0], [0.17, 0.07], [0.18, 0.09]], 12), WHITE], [crown(0, 0, 0.03, 0.11, 0.11), ORANGE]], { objectType: 'Fruit bowl' });
// Outdoor dining under the pergola (the lamps hang from two rafters), lounge on the terrace
await table('Outdoor dining table', S0, [-6.4, -2.6, 0], 0, 3.4, 1.1, 0.76, WOOD, WOOD);
for (let i = 0; i < 5; i++) { await chair('Outdoor chair south ' + (i + 1), S0, [-5.79 + i * 0.66, -2.75, 0], 180, WOOD, LINEN); await chair('Outdoor chair north ' + (i + 1), S0, [-6.25 + i * 0.66, -1.4, 0], 0, WOOD, LINEN); }
for (const [i, x] of [-6.183, -3.417].entries()) await pendant('Pendant lamp ' + (i + 1), S0, [x, -2.05, 0], 2.8);
await sofa('Terrace sofa', S0, [6.6, -2.4, 0], 0, 3.4, WOOD, FABRIC);
await sofa('Terrace sofa, short side', S0, [10.1, -2.5, 0], -90, 2.0, WOOD, FABRIC);
await table('Terrace coffee table', S0, [7.6, -4.2, 0], 0, 1.5, 0.8, 0.34, WOOD, WOOD);
const pots = [[-0.6, -1.0, 0.36, 0.7, 1.7], [0.9, -1.1, 0.36, 0.7, 1.9], [-1.6, -0.2, 0.3, 0.55, 1.2], [12.2, -1.2, 0.4, 0.75, 1.6], [11.2, -0.8, 0.28, 0.5, 1.0],
  [-8.2, 0.2, 0.34, 0.6, 1.5], [5.6, -1.0, 0.26, 0.45, 0.9]];
for (const [i, [x, y, radius, potH, h]] of pots.entries()) await planter('Terrace planter ' + (i + 1), S0, [x, y, 0], radius, potH, h);

// ------------------------------------------------------------------------------------------------ furniture: first floor, balcony, roof terrace
await bed('Master bed', S1, [2, 4.6, 0], 0, 2.0);
await cabinet('Master nightstand west', S1, [1.35, 6.3, 0], 0, 0.5, 0.4, 0.5);
await cabinet('Master nightstand east', S1, [4.15, 6.3, 0], 0, 0.5, 0.4, 0.5);
await rug('Master bedroom rug', S1, 1.2, 3.4, 4.9, 6);
await cabinet('Master wardrobe', S1, [0.4, 7.95, 0], 0, 5.2, 0.65, 2.5, WHITE);
await sofa('Bedroom bench', S1, [2.2, 3.3, 0], 0, 1.6);
for (const [i, x] of [0.4, 5.15].entries()) await curtain('Master bedroom curtain ' + (i + 1), S1, x, 2.58, x + 0.6, 2.66);
await sofa('Studio sofa', S1, [9.6, 5.2, 0], 0, 2.6);
await table('Studio table', S1, [10.2, 3.9, 0], 0, 1.2, 0.7, 0.36);
await put('IfcFurniture', 'Studio shelf', S1, [9.6, 2.8, 0], 90, [[box(0, 0, 0, 2.2, 0.4, 2.0), OAK]], { predefinedType: 'SHELF' });
await rug('Hallway runner', S1, 7.4, 6.7, 11.2, 7.4);
for (const [i, x] of [9.3, 12.0].entries()) await curtain('Studio curtain ' + (i + 1), S1, x, 2.58, x + 0.6, 2.66);
for (const [i, [x, y, radius, potH, h]] of [[0.9, 0.5, 0.34, 0.65, 1.3], [2.6, 0.2, 0.3, 0.6, 1.6], [7.4, 0.4, 0.4, 0.75, 1.9], [4.4, 0.6, 0.26, 0.45, 0.9],
  [13.8, 7.6, 0.36, 0.7, 1.5], [15, 8, 0.3, 0.55, 1.1], [16.2, 7.7, 0.32, 0.6, 1.3], [6.6, 8.2, 0.26, 0.5, 1.2]].entries()) await planter('Balcony planter ' + (i + 1), S1, [x, y, 0], radius, potH, h);
await lounger('Roof terrace lounger 1', S1, [13.8, 2.2, 0], -90);
await lounger('Roof terrace lounger 2', S1, [13.8, 3.6, 0], -90);
await table('Roof terrace side table', S1, [14.4, 4.0, 0], 0, 0.9, 0.6, 0.35, WOOD, WOOD);

// ------------------------------------------------------------------------------------------------ pool deck
for (let i = 0; i < 4; i++) {
  await lounger('Pool lounger ' + (i + 1), SITE, [13.2 + 0.25 * i, -12.4 - 1.75 * i, zd], -68);
  await put('IfcFurniture', 'Pool side table ' + (i + 1), SITE, [15.3 + 0.2 * i, -11.5 - 1.75 * i, zd], 0, [[cyl(0, 0, 0, 0.2, 0.38), WOOD]], { predefinedType: 'TABLE' });
}
await make('IfcFurniture', 'Parasol', SITE, [15.4, -18.6, zd], [[lathe([[1.7, 2.25], [0.9, 2.5], [0.04, 2.75]], 8), CUSHION],
  [boxMesh(-0.025, -0.025, 0, 0.025, 0.025, 2.75), WOOD], [lathe([[0.28, 0], [0.28, 0.08]], 12), STEEL]], { objectType: 'Parasol' });

// ------------------------------------------------------------------------------------------------ building services
// Every run is one swept pipe. Under the hallway ceiling each run lies on a level of its own, so runs cross without touching;
// in the floor build-up the water pipes lie at -0.075 below the heating loops. Slabs and walls get an opening where a pipe passes.
const PP = 'Polypropylene waste pipe', PVC = 'PVC-U drain pipe', MLC = 'Multilayer pipe, insulated', ZINC = 'Zinc sheet';
const core = (name, host, x, y, d, z0, z1) => slabHole(name, host, x - d / 2, y - d / 2, x + d / 2, y + d / 2, z0, z1);
// A sleeve through a wall: from..to along the wall (x or y), sill above the wall's base.
const sleeve = (name, w, from, to, sill, height) => xeo.opening.add({ host: w.ref, offset: r3(from - (w.alongX ? w.x0 : w.y0)), width: r3(to - from), height, sill, name });
const device = async (system, cls, name, container, parts, more = {}) => inSystem(system, await make(cls, name, container, base(container), parts, more));
const terminal = (system, cls, name, container, item, color, predefinedType, objectType) => solid(cls, name, container, item, color, { predefinedType, ...(objectType ? { objectType } : {}) }).then((e) => inSystem(system, e));

// ---- Waste water: soil stack in the shaft with a roof vent, short branches, drains under the slab to the foul drain north of the house.
const DY = 9.62, drainZ = (x) => -1.05 - 0.3 * (x + 4.5) / 26.5;   // the foul drain falls 0.3 m towards the east
await pipe('waste', 'Soil stack with roof vent', S0, 0.055, [[8.64, 5.45, Z2 + 0.8], [8.64, 5.45, -1.15], [8.64, DY, drainZ(8.64)]], WASTE, PP);
await terminal('waste', 'IfcStackTerminal', 'Stack vent cowl', S2, cyl(8.64, 5.45, 0.8, 0.09, 0.08), WASTE, 'COWL');
await core('Soil stack core', groundSlab, 8.64, 5.45, 0.2, -0.3, -0.1);
await pipe('waste', 'Waste pipe tub and basins', S1, 0.025, [[8.7, 2.3, 0.12], [8.93, 2.3, 0.12], [8.93, 4.6, 0.09]], WASTE, PP);
await pipe('waste', 'WC branch', S1, 0.055, [[8.93, 4.6, 0.12], [8.93, 5.45, 0.08], [8.64, 5.45, 0.06]], WASTE, PP);
await pipe('waste', 'Shower waste pipe', S1, 0.025, [[7.95, 5.65, -0.05], [8.3, 5.45, -0.06], [8.6, 5.45, -0.065]], WASTE, PP);
await sleeve('Sleeve for the WC branch', casing['south, first floor'], 8.86, 9, 0.13, 0.14);
await sleeve('Sleeve for shower waste and water pipes', casing['west, first floor'], 5.38, 6.02, 0, 0.08);
for (const [name, x, y, top, radius] of [['Kitchen sink waste', -4.5, 7.42, 0.45, 0.025], ['Guest WC waste', 19.19, 8.4, 0.12, 0.055], ['Guest shower waste', 17.95, 8.15, 0, 0.025], ['Guest basin waste', 17.55, 6.08, 0.45, 0.025]]) {
  await pipe('waste', name, S0, radius, [[x, y, top], [x, y, drainZ(x) + 0.05], [x, DY, drainZ(x)]], WASTE, PP);
  await core(name + ' core', groundSlab, x, y, radius * 2 + 0.07, -0.3, -0.1);
}
await pipe('waste', 'Foul drain to the sewer', SITE, 0.0625, [[-4.5, DY, drainZ(-4.5)], [22, DY, drainZ(22)], [22, 19.9, -1.5]], WASTE, PVC);
await device('waste', 'IfcDistributionChamberElement', 'Inspection chamber', SITE, [[lathe([[0.3, -1.6], [0.3, -0.06], [0.24, -0.06], [0.24, -1.5]], 14, 22, DY), CONCRETE], [cyl(22, DY, -0.06, 0.26, 0.03), STEEL]],
  { predefinedType: 'INSPECTIONCHAMBER', material: 'Precast concrete' });

// ---- Rainwater: an outlet through the parapet of every roof, downpipes on the north and west fronts, one drain to a buried cistern.
const rainZ = (x) => -0.6 - 0.3 * (x + 7.4) / 24;
const scupper = (name, w, at, sill) => sleeve(name, w, at - 0.07, at + 0.07, sill, 0.14);
const downpipe = async (name, x, zTop) => {
  await pipe('rain', name, S0, 0.05, [[x, 8.72, zTop + 0.07], [x, 9.07, zTop + 0.07], [x, 9.07, 0.15], [x, 9.4, -0.2], [x, 9.4, x > 16.6 ? -0.6 : rainZ(x)]], RAIN, ZINC);
  await terminal('rain', 'IfcWasteTerminal', name.replace('downpipe', 'outlet'), S0, box(x - 0.1, 8.6, zTop, x + 0.1, 8.7, zTop + 0.14), STEEL, 'ROOFDRAIN');
};
await scupper('Roof outlet west', roofParapets.north, 1.2, 0.1); await downpipe('Rainwater downpipe roof west', 1.2, Z2 + 0.1);
await scupper('Roof outlet east', roofParapets.north, 11.6, 0.1); await downpipe('Rainwater downpipe roof east', 11.6, Z2 + 0.1);
await scupper('Guest block roof outlet', guestParapets.north, 20.2, 0.08); await downpipe('Rainwater downpipe guest block', 20.2, Z1 + 0.68);
await scupper('Annex roof outlet', annexParapets.west, 1.6, 0.08);
await pipe('rain', 'Rainwater downpipe annex', S0, 0.05, [[-6.72, 1.6, 3.35], [-7.07, 1.6, 3.35], [-7.07, 1.6, 0.15], [-7.4, 1.6, -0.2], [-7.4, 1.6, -0.6], [-7.4, 9.4, -0.6]], RAIN, ZINC);
await terminal('rain', 'IfcWasteTerminal', 'Rainwater outlet annex', S0, box(-6.7, 1.5, 3.28, -6.6, 1.7, 3.42), STEEL, 'ROOFDRAIN');
await terminal('rain', 'IfcWasteTerminal', 'Roof terrace outlet', S0, box(16.5, 9, 3.05, 16.7, 9.14, 3.3), STEEL, 'ROOFDRAIN');
await pipe('rain', 'Rainwater downpipe roof terrace', S0, 0.05, [[16.6, 9.07, 3.2], [16.6, 9.07, 0.15], [16.6, 9.4, -0.2], [16.6, 9.4, -0.9]], RAIN, ZINC);
await slabHole('Downpipe opening in the paving', entrancePaving, 16.52, 9.16, 16.68, 9.44, -0.17, -0.02);
for (const [i, x] of [3, 10.5].entries()) await terminal('rain', 'IfcWasteTerminal', 'Balcony spout ' + (i + 1), S1, box(x - 0.03, -0.5, -0.16, x + 0.03, -0.4, -0.12), STEEL, 'USERDEFINED', 'Spout');
await pipe('rain', 'Rainwater drain', SITE, 0.0625, [[-7.4, 9.4, -0.6], [16.6, 9.4, -0.9], [16.6, 12.9, -0.95]], RAIN, PVC);
await pipe('rain', 'Rainwater drain east', SITE, 0.0625, [[20.2, 9.4, -0.6], [16.6, 9.4, -0.9]], RAIN, PVC);
await device('rain', 'IfcTank', 'Rainwater cistern 6 m3', SITE, [[lathe([[1, -2.7], [1, -0.85], [0.35, -0.6], [0.35, r3(ground(16.6, 13.9)) + 0.02]], 16, 16.6, 13.9), CONCRETE]], { predefinedType: 'STORAGE', material: 'Precast concrete' });

// ---- Plant room under the upper stair: water entry with meter, hot-water cylinder, buffer tank, heating manifold, electrical board, inverter, battery.
await device('hot', 'IfcTank', 'Hot water cylinder 300 l', S0, [[lathe([[0.3, 0], [0.3, 1.67], [0.18, 1.75]], 16, 12.3, 8.3), WHITE]], { predefinedType: 'STORAGE' });
await device('heat', 'IfcTank', 'Buffer tank 200 l', S0, [[lathe([[0.25, 0], [0.25, 1.12], [0.15, 1.2]], 16, 11.6, 8.35), STEEL]], { predefinedType: 'STORAGE' });
await device('heat', 'IfcPipeFitting', 'Heating manifold, ground floor', S0, [[box(9.6, 8.58, 0.45, 10.3, 8.7, 0.9), FLOOR], [box(9.64, 8.56, 0.74, 10.26, 8.58, 0.78), UFH], [box(9.64, 8.56, 0.56, 10.26, 8.58, 0.6), RETURN]],
  { predefinedType: 'USERDEFINED', objectType: 'Underfloor heating manifold, 9 circuits' });
await device('heat', 'IfcPipeFitting', 'Heating manifold, first floor', S1, [[box(9.3, 6.5, 0.4, 10, 6.62, 0.85), FLOOR], [box(9.34, 6.62, 0.69, 9.96, 6.64, 0.73), UFH], [box(9.34, 6.62, 0.51, 9.96, 6.64, 0.55), RETURN]],
  { predefinedType: 'USERDEFINED', objectType: 'Underfloor heating manifold, 4 circuits' });
await device('cold', 'IfcFlowMeter', 'Water meter', S0, [[box(10.74, 8.58, 0.55, 10.86, 8.7, 0.67), STEEL]], { predefinedType: 'WATERMETER' });
await device('cold', 'IfcValve', 'Main stop valve', S0, [[box(10.95, 8.6, 0.57, 11.03, 8.68, 0.65), HOT]], { predefinedType: 'ISOLATING' });
await device('power', 'IfcElectricDistributionBoard', 'Distribution board', S0, [[box(9.6, 7.7, 1.1, 10.1, 7.82, 1.8), FLOOR]], { predefinedType: 'CONSUMERUNIT' });
await device('pv', 'IfcTransformer', 'PV inverter 10 kW', S0, [[box(10.25, 7.7, 1, 10.75, 7.88, 1.55), WHITE]], { predefinedType: 'INVERTER' });
await device('pv', 'IfcElectricFlowStorageDevice', 'Battery storage 10 kWh', S0, [[box(9, 7.7, 0, 9.5, 7.95, 1), WHITE]], { predefinedType: 'BATTERY' });

// ---- Water: the main enters below the north footing; cold and hot pipes to the kitchen and the guest bathroom in the floor,
// to the first-floor bathroom under the hallway ceiling and up the shaft.
const water = (system, name, path) => pipe(system, name, S0, 0.012, path, system === 'cold' ? COLD : HOT, MLC);
const FL = -0.075, F1 = Z1 - 0.075;
await pipe('cold', 'Water main with header', S0, 0.02, [[11.1, 19.9, -0.95], [11.1, 8.44, -0.95], [11.1, 8.44, 0.61], [11.1, 8.64, 0.61], [10.45, 8.64, 0.61]], COLD, 'Polyethylene pipe');
await core('Water main core', groundSlab, 11.1, 8.44, 0.1, -0.3, -0.1);
await water('cold', 'Cold water to the garden tap', [[10.45, 8.64, 0.61], [10.38, 8.64, 0.61], [10.38, 9.05, 0.61]]);
await sleeve('Sleeve for the garden tap', northStair, 10.33, 10.43, 0.66, 0.1);
await device('cold', 'IfcValve', 'Garden tap', S0, [[box(10.34, 9, 0.57, 10.42, 9.1, 0.65), STEEL]], { predefinedType: 'FAUCET' });
await water('cold', 'Cold water to the kitchen', [[10.5, 8.64, 0.61], [10.5, 8.64, FL], [10.5, 7.45, FL], [-4.2, 7.45, FL], [-4.2, 7.45, 0.5]]);
await water('hot', 'Hot water to the kitchen', [[12.2, 8.3, 1.75], [12.2, 8.3, 1.9], [11.92, 8.58, 1.9], [11.92, 8.58, FL], [11.92, 7.37, FL], [-4.1, 7.37, FL], [-4.1, 7.37, 0.5]]);
await water('cold', 'Cold water to the guest bathroom', [[10.57, 8.64, 0.61], [10.57, 8.64, FL], [16.88, 8.64, FL], [16.88, 6.64, FL], [17.37, 6.64, FL], [17.37, 8.3, FL], [19.4, 8.3, FL], [19.4, 8.62, FL], [19.4, 8.62, 0.9]]);
await water('hot', 'Hot water to the guest bathroom', [[12.3, 8.42, 1.75], [12.3, 8.42, 1.9], [12.64, 8.56, 1.9], [12.64, 8.56, FL], [16.8, 8.56, FL], [16.8, 6.56, FL], [17.45, 6.56, FL], [17.45, 8.22, FL]]);
await sleeve('Sleeve for the guest bathroom water, wing wall', wingEast, 6.5, 6.7, 0, 0.1);
await sleeve('Sleeve for the guest bathroom water, plant room', plantEnd, 8.5, 8.7, 0, 0.06);
await sleeve('Sleeve for the kitchen cold water', stairWall, 10.45, 10.55, 0, 0.06);
await sleeve('Sleeve for the kitchen hot water', stairWall, 11.87, 11.97, 0, 0.06);
// All runs under the hallway ceiling leave the shaft and enter the plant room through one opening each.
await sleeve('Services opening in the shaft casing', casing.north, 8.57, 8.93, 2.4, 0.4);
await sleeve('Services opening above the plant room doors', stairWall, 10.5, 12.5, 2.4, 0.42);
await water('cold', 'Cold water to the first floor', [[10.64, 8.64, 0.61], [10.64, 8.64, 2.43], [10.64, 7, 2.43], [8.62, 7, 2.43], [8.62, 5.96, 2.43], [8.62, 5.96, F1], [7.6, 5.96, F1], [7.6, 2, F1]]);
await water('hot', 'Hot water to the first floor', [[12.4, 8.3, 1.75], [12.4, 8.3, 2.4], [12.4, 7.1, 2.4], [8.7, 7.1, 2.4], [8.7, 5.96, 2.4], [8.7, 5.96, F1], [8.7, 5.88, F1], [7.68, 5.88, F1], [7.68, 2, F1]]);

// ---- Heating and cooling: air-to-water heat pump on the roof, flow and return down the shaft to the buffer tank, from there to the manifolds.
await device('heat', 'IfcUnitaryEquipment', 'Heat pump', S2, [[box(7, 6.5, 0.3, 8.5, 7.25, 1.25), STEEL], [box(7.1, 6.6, 0.2, 8.4, 7.15, 0.3), BLACK],
  [cyl(7.45, 6.875, 1.25, 0.3, 0.03), BLACK], [cyl(8.08, 6.875, 1.25, 0.3, 0.03), BLACK]], { predefinedType: 'AIRCONDITIONINGUNIT', objectType: 'Air-to-water heat pump 12 kW' });
const ZR = Z2 + 0.33;   // pipes 10 cm above the gravel
await pipe('heat', 'Heat pump flow', S0, 0.025, [[8.5, 6.75, ZR], [8.62, 6.75, ZR], [8.62, 6.2, ZR], [8.62, 6.2, 2.66], [8.62, 6.9, 2.66], [11, 6.9, 2.66], [11, 8.42, 2.66], [11.52, 8.42, 2.66], [11.52, 8.42, 1.19]], FLOW, MLC);
await pipe('heat', 'Heat pump return', S0, 0.025, [[8.5, 6.95, ZR], [8.7, 6.95, ZR], [8.7, 6.2, ZR], [8.7, 6.2, 2.6], [8.7, 6.8, 2.6], [11.08, 6.8, 2.6], [11.08, 8.3, 2.6], [11.68, 8.3, 2.6], [11.68, 8.3, 1.19]], RETURN, MLC);
await pipe('heat', 'Heating flow to the first floor', S0, 0.02, [[11.48, 8.25, 1.19], [11.48, 8.25, 2.54], [11.3, 8.25, 2.54], [11.3, 6.7, 2.54], [9.5, 6.7, 2.54], [9.5, 6.62, 2.54], [9.5, 6.62, Z1 + 0.45]], FLOW, MLC);
await pipe('heat', 'Heating return from the first floor', S0, 0.02, [[11.62, 8.18, 1.18], [11.62, 8.18, 2.49], [11.2, 8.18, 2.49], [11.2, 6.62, 2.49], [9.62, 6.62, 2.49], [9.62, 6.62, Z1 + 0.45]], RETURN, MLC);
await device('heat', 'IfcPump', 'Heating circulation pump', S0, [[box(11.43, 8.19, 1.5, 11.53, 8.31, 1.66), HOT]], { predefinedType: 'CIRCULATOR' });

// ---- Ventilation: extract fans in the bathrooms, the kitchen hood blows out through the north wall.
const duct = (name, container, path, radius = 0.05) => pipe('vent', name, container, radius, path, STEEL, 'Galvanised steel duct', 'IfcDuctSegment', 'RIGIDSEGMENT');
await duct('Bathroom extract duct', S1, [[8, 4.6, 2.75], [8.85, 4.6, 2.75], [8.85, 5.2, 2.75], [8.85, 5.2, Z2 - Z1 + 0.8]]);
await sleeve('Sleeve for the extract duct', casing['south, first floor'], 8.79, 8.91, 2.79, 0.12);
await terminal('vent', 'IfcFan', 'Bathroom extract fan', S1, box(7.85, 4.45, 2.64, 8.15, 4.75, 2.84), WHITE, 'CENTRIFUGALFORWARDCURVED');
await terminal('vent', 'IfcAirTerminal', 'Bathroom extract grille', S1, box(7.9, 4.5, 2.585, 8.1, 4.7, 2.6), WHITE, 'GRILLE');
await terminal('vent', 'IfcStackTerminal', 'Extract air cowl', S2, cyl(8.85, 5.2, 0.8, 0.085, 0.08), STEEL, 'COWL');
await sleeve('Guest bathroom fan opening', east, 5.52, 5.68, 2.32, 0.16);
await duct('Guest bathroom extract duct', S0, [[20.6, 5.6, 2.3], [21.04, 5.6, 2.3]]);
await terminal('vent', 'IfcFan', 'Guest bathroom extract fan', S0, box(20.56, 5.48, 2.18, 20.7, 5.72, 2.42), WHITE, 'CENTRIFUGALFORWARDCURVED');
await terminal('vent', 'IfcAirTerminal', 'Guest bathroom exhaust grille', S0, box(21, 5.5, 2.2, 21.02, 5.7, 2.4), STEEL, 'GRILLE');
await sleeve('Kitchen hood opening', annexNorth, -3.25, -3.05, 2.45, 0.2);
await duct('Kitchen hood duct', S0, [[-3.15, 7.55, 2.45], [-3.15, 8.04, 2.45]], 0.075);
await terminal('vent', 'IfcAirTerminal', 'Kitchen exhaust grille', S0, box(-3.27, 8, 2.33, -3.03, 8.02, 2.57), STEEL, 'GRILLE');

// ---- Electrical: 16 PV modules at 10 degrees on ballasted frames (three rows), conduit down the shaft to the inverter, cable tray above the hallway ceiling.
{
  const gravel = roofTop.Roof, tilt = 10 * Math.PI / 180;
  let n = 0;
  for (const [row, count] of [6, 6, 4].entries()) for (let i = 0; i < count; i++) {
    const x = 0.9 + i * 1.78, y = 1.6 + row * 1.4, g = gravel(x, y), z = g + 0.12, g1 = gravel(x, y + 1), back = z + Math.sin(tilt);
    await device('pv', 'IfcSolarDevice', 'Solar panel ' + ++n, S2, [[boxMesh(x, y, z, x + 1.76, y + 1.13, z + 0.035, tilt, y, z), SOLAR], [box(x + 0.2, y + 0.02, g, x + 1.56, y + 0.22, z), CONCRETE],
      [box(x + 0.2, y + 0.9, g1, x + 1.56, y + 1.1, g1 + 0.1), CONCRETE], [box(x + 0.3, y + 0.98, g1 + 0.1, x + 0.34, y + 1.02, back - 0.03), STEEL], [box(x + 1.42, y + 0.98, g1 + 0.1, x + 1.46, y + 1.02, back - 0.03), STEEL]],
      { predefinedType: 'SOLARPANEL', objectType: 'PV module 430 Wp' });
  }
}
await pipe('pv', 'PV cable conduit', S0, 0.016, [[8, 5.7, Z2 + 0.32], [8.88, 5.7, Z2 + 0.32], [8.88, 6.02, Z2 + 0.32], [8.88, 6.02, 2.35], [8.88, 7.2, 2.35], [10.6, 7.2, 2.35], [10.6, 7.79, 2.35], [10.6, 7.79, 1.55]],
  CONDUIT, 'PVC conduit', 'IfcCableCarrierSegment', 'CONDUITSEGMENT');
await terminal('power', 'IfcCableCarrierSegment', 'Cable tray above the hallway ceiling', S0, box(6.3, 7.42, 2.72, 12.6, 7.56, 2.76), STEEL, 'CABLETRAYSEGMENT');
await device('power', 'IfcOutlet', 'Wallbox 11 kW', SITE, [[box(29.55, 15.05, driveZ(15), 29.65, 15.15, driveZ(15) + 1.3), ANTHRACITE], [box(29.35, 15, driveZ(15) + 0.9, 29.55, 15.2, driveZ(15) + 1.3), WHITE]],
  { predefinedType: 'USERDEFINED', objectType: 'Electric vehicle charging point' });
// Outside lights: at the entrance, on two columns of the garden front, bollards along the path.
for (const [name, container, item] of [['Entrance light west', S0, box(14.07, 9, 1.9, 14.17, 9.08, 2.1)], ['Entrance light east', S0, box(15.65, 9, 1.9, 15.75, 9.08, 2.1)],
  ['Terrace light west', S0, box(5.85, -0.08, 2.1, 5.95, 0, 2.3)], ['Terrace light east', S0, box(12.8, -0.08, 2.1, 12.9, 0, 2.3)],
  ...[18.6, 20.6, 22.6].map((x, i) => ['Path bollard ' + (i + 1), SITE, cyl(x, 12.25, r3(ground(x, 12.25)) - 0.1, 0.05, 0.8)])])
  await terminal('light', 'IfcLightFixture', name, container, item, name.startsWith('Path') ? ANTHRACITE : WARM, 'POINTSOURCE');


// ------------------------------------------------------------------------------------------------ types, systems, check and save
for (const type of types.values()) await xeo.type.assign({ targets: type.targets, type: type.ref });
for (const [key, members] of systems) {
  const system = await xeo.root.create({ type: 'IfcDistributionSystem', name: SYSTEMS[key][0], predefinedType: SYSTEMS[key][1] });
  await xeo.root.create({ type: 'IfcRelAssignsToGroup', name: SYSTEMS[key][0] + ' members', attributes: { RelatedObjects: members, RelatingGroup: system.ref } });
  await xeo.root.create({ type: 'IfcRelServicesBuildings', name: SYSTEMS[key][0] + ' serves', attributes: { RelatingSystem: system.ref, RelatedBuildings: [doc.building] } });
}
const check = await xeo.document.validate({ rules: ['schema', 'references', 'spatial', 'guid', 'authoring'] });
const count = await xeo.query.count({ text: 'is IfcProduct' });
console.log('products:', JSON.stringify(count), ' validation:', JSON.stringify(check.counts));
for (const issue of check.issues.slice(0, 12)) console.log(' ', issue.code, issue.message);
const saved = await xeo.document.save({ path: 'villa.ifc', overwrite: true });
console.log('saved', saved.path, '-', saved.entities, 'entities');
