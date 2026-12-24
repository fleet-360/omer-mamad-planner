// DXF -> DWG (AutoCAD 2018) for the "DWG" export button, with ODA File Converter.
// Checked 24-12: ODA's DWG opens in AutoCAD 2026 with every entity and 0 AUDIT errors; LibreDWG's dxf2dwg also opens
// but AUDIT reports errors (36 on B2), so it is not used. ODA is set per machine (ODA_CONVERTER=<path to ODAFileConverter.exe>);
// without it the DWG button is hidden and the architect saves the DXF as DWG in AutoCAD.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';

const ODA = process.env.ODA_CONVERTER || '';
export const dwgAvailable = () => !!ODA && fs.existsSync(ODA);

/** dxf: Buffer, plain or gzipped -> Buffer of the DWG */
export async function dxfToDwg(dxf) {
  if (!dwgAvailable()) throw Object.assign(new Error('המרה ל‑DWG לא זמינה בשרת הזה'), { status: 501, expose: true });
  const plain = dxf[0] === 0x1f && dxf[1] === 0x8b ? zlib.gunzipSync(dxf) : dxf;
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'omer-dwg-'));
  const src = path.join(dir, 'in'), dst = path.join(dir, 'out');
  try {
    await fs.promises.mkdir(src); await fs.promises.mkdir(dst);
    await fs.promises.writeFile(path.join(src, 'plan.dxf'), plain);
    await new Promise((resolve, reject) => {
      const p = spawn(ODA, [src, dst, 'ACAD2018', 'DWG', '0', '1', '*.DXF'], { windowsHide: true, timeout: 180_000 });
      p.on('error', reject);
      p.on('close', resolve);
    });
    const out = path.join(dst, 'plan.dwg');
    if (!fs.existsSync(out)) throw Object.assign(new Error('ההמרה ל‑DWG נכשלה'), { status: 500, expose: true });
    return await fs.promises.readFile(out);
  } finally {
    fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
