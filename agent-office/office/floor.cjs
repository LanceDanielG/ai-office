// The saved desk layout (office-layout.json), shared by the dashboard server and the premium office server.
const fs = require('node:fs');

const COUNT = 15; // cubicle desks in the workspace
const AREA = { minX: 3.5, maxX: 19, minZ: -1.5, maxZ: 13.75 }; // where a desk's centre may be

// Returns a clean copy of the desk list, or null if it is not a usable layout.
function clean(list) {
  if (!Array.isArray(list) || list.length !== COUNT) return null;
  const out = [];
  for (const d of list) {
    const x = d?.x, z = d?.z;
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    if (x < AREA.minX || x > AREA.maxX || z < AREA.minZ || z > AREA.maxZ) return null;
    if (out.some((o) => Math.abs(o.x - x) < 2 && Math.abs(o.z - z) < 1.8)) return null; // desks overlap
    out.push({ x, z });
  }
  return out;
}

function read(file) {
  try { return clean(JSON.parse(fs.readFileSync(file, 'utf8')).cubicles); } catch { return null; }
}

module.exports = { read, clean, AREA };
