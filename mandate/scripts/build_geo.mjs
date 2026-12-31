// Builds data/geo/*.json (TopoJSON) from public boundary files.
//   node scripts/build_geo.mjs <source-dir> <mapshaper-node_modules-dir>
// source-dir holds: ne10.json, ne50.json (Natural Earth admin-0 at 1:10m and 1:50m, as GeoJSON) and
// lga.{shp,dbf,shx} (Nigerian local government areas, OCHA/OSGOF, from data.humdata.org).
// scripts/seats.json says which senatorial district each area belongs to and which areas make up each
// federal constituency: correct a border there and run this again.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { decode, anchor } from '../js/geo.js';
const [src, mods] = process.argv.slice(2);
const ms = createRequire(path.resolve(mods, 'x.js'))('mapshaper');
const out = new URL('../data/geo/', import.meta.url).pathname;
fs.mkdirSync(out, { recursive: true });
const read = f => JSON.parse(fs.readFileSync(path.join(src, f)));
/** Work out here where each name sits best inside its shape, so that phones do not have to. */
const HOME = { SYC: 55.45 }; // longitude of the main island where it is not the largest: Mahé, not Aldabra
const home = f => (HOME[f.id] ? { ...f, polys: f.polys.filter(p => Math.abs(p[0][0][0] - HOME[f.id]) < 1) } : f);
const labels = text => {
  const topo = JSON.parse(text);
  for (const [name, o] of Object.entries(topo.objects)) { const at = Object.fromEntries(decode(topo, name).map(f => [f.id, anchor(home(f))])); for (const g of o.geometries) { const a = at[g.properties.id]; if (a) g.properties.at = [a.lon, a.lat, a.room, a.half].map(x => +x.toFixed(4)); } }
  return JSON.stringify(topo);
};
const save = (f, s) => { fs.writeFileSync(out + f, s); console.log(f, (s.length / 1024).toFixed(0) + ' KB'); };

/* ---- countries ---- */
const isAfrica = p => p.CONTINENT === 'Africa' || ['MUS', 'SYC'].includes(p.ADM0_A3);
// Somaliland is drawn as part of Somalia (its internationally recognised borders); Bir Tawil, claimed by
// neither side, is drawn with Egypt, which administers it.
const ISO = { SDS: 'SSD', SAH: 'ESH', SOL: 'SOM', BRT: 'EGY' };
const africa = { type: 'FeatureCollection', features: read('ne10.json').features.filter(f => isAfrica(f.properties)).map(f => {
  const id = ISO[f.properties.ADM0_A3] || f.properties.ADM0_A3;
  return { type: 'Feature', properties: { id }, geometry: f.geometry };
}) };
// Natural Earth follows the line of control in Western Sahara. Here the whole territory is one shape, up to its northern border
// at 27°40′ N, and the app marks it as disputed.
const moroccan = JSON.stringify({ type: 'FeatureCollection', features: africa.features.filter(f => f.properties.id === 'MAR') });
const part = async box => JSON.parse((await ms.applyCommands(`-i mar.json -clip bbox=${box} -o part.json format=geojson`, { 'mar.json': moroccan }))['part.json']).features;
africa.features = [...africa.features.filter(f => f.properties.id !== 'MAR'), ...await part('-20,27.6667,0,40'), ...(await part('-20,20,0,27.6667')).map(f => ({ ...f, properties: { id: 'ESH' } }))];
const world = { type: 'FeatureCollection', features: read('ne50.json').features.filter(f => !isAfrica(f.properties)).map(f => ({
  type: 'Feature', properties: { id: f.properties.ADM0_A3, en: f.properties.NAME_EN, fr: f.properties.NAME_FR }, geometry: f.geometry })) };

const a = await ms.applyCommands('-i africa.json -dissolve2 id -simplify visvalingam weighted interval=2200 keep-shapes -filter-islands min-area=6km2 -clean -o africa.topo.json format=topojson quantization=60000', { 'africa.json': JSON.stringify(africa) });
save('africa.json', labels(a['africa.topo.json'].toString().replaceAll('"africa"', '"shapes"')));
const w = await ms.applyCommands('-i world.json -simplify visvalingam weighted interval=14000 keep-shapes -filter-islands min-area=400km2 -clean -o world.topo.json format=topojson quantization=20000', { 'world.json': JSON.stringify(world) });
save('world.json', w['world.topo.json'].toString().replaceAll('"world"', '"shapes"'));

/* ---- Nigeria: one shared topology for states, senatorial districts and federal constituencies ---- */
const seats = JSON.parse(fs.readFileSync(new URL('seats.json', import.meta.url)));
const byLga = {};
for (const [id, list] of Object.entries(seats.constituencies)) for (const p of list) (byLga[p] ||= []).push(id);
const table = Object.entries(seats.lgaDistrict).map(([pcode, sd]) => ({ pcode, sd, fc: (byLga[pcode] || []).sort().join('+'), st: sd.split('-')[0] }));
const inp = { 'join.json': JSON.stringify(table) };
for (const e of ['shp', 'dbf', 'shx']) inp['lga.' + e] = fs.readFileSync(path.join(src, 'lga.' + e));
const n = await ms.applyCommands([
  '-i lga.shp -clean gap-fill-area=20km2',
  '-simplify visvalingam weighted interval=700 keep-shapes -clean',
  '-join join.json keys=ADM2_PCODE,pcode',
  '-dissolve2 fc copy-fields=st + name=house', '-target lga -dissolve2 sd copy-fields=st + name=senate', '-target lga -dissolve2 st + name=states',
  '-target house -each "id=fc;delete fc" -target senate -each "id=sd;delete sd" -target states -each "id=st;delete st"',
  '-o nigeria.json format=topojson quantization=60000 target=states,senate,house'].join(' '), inp);
save('nigeria.json', labels(n['nigeria.json'].toString()));
