export const MAX_FILES = 500;
export const MAX_BYTES = 100 * 1024 * 1024;
const encoder = new TextEncoder();
const utf8Length = s => encoder.encode(s).length;
const portableKey = value => value.normalize('NFC').toUpperCase().normalize('NFC');
const reserved = /^(?:CON|PRN|AUX|NUL|CONIN\$|CONOUT\$|COM[1-9¹²³]|LPT[1-9¹²³]) *(?:\.|$)/i;
export function validateFilename(value) {
  if (
    !value || value === '.' || value === '..' || /[<>:"/\\|?*\p{Cc}]/u.test(value) ||
    /[\u202A-\u202E\u2066-\u2069]/u.test(value) || /^[ .]+$/.test(value) || /[ .]$/.test(value) || reserved.test(value) || /^\s/.test(value)
  ) return 'Incompatible file name';
  if (utf8Length(value) > 250) return 'Name exceeds 250 UTF-8 bytes';
  return '';
}
export function renamePlan(files, {pattern, start, digits, order}) {
  if (typeof pattern !== 'string' || !pattern.trim() || pattern.length > 160) throw new Error('Enter a naming pattern of 1–160 characters.');
  if (/[{}]/.test(pattern.replace(/\{number\}|\{n\}|\{name\}/g, ''))) throw new Error('Use only the supported tokens: {n} and {name}.');
  if (!Number.isInteger(start) || start < 0 || start > 999999) throw new Error('Start must be a whole number from 0 to 999999.');
  if (!Number.isInteger(digits) || digits < 1 || digits > 6) throw new Error('Minimum digits must be between 1 and 6.');
  const ordered = files.slice();
  if (order === 'name') {
    const compare = new Intl.Collator('en', {numeric: true, sensitivity: 'base'}).compare;
    ordered.sort((a,b) => compare(a.name,b.name));
  }
  const plan = ordered.map((file, i) => {
    const dot = file.name.lastIndexOf('.');
    const split = dot <= 0 ? file.name.length : dot;
    const filename = pattern.replace(/\{(number|n|name)\}/g, (_, token) => token === 'name' ? file.name.slice(0, split) : String(start+i).padStart(digits, '0')) + file.name.slice(split);
    return {file, filename, issue: validateFilename(filename)};
  });
  const counts = new Map();
  for (const {filename} of plan) {
    const key = portableKey(filename);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return plan.map(entry => counts.get(portableKey(entry.filename)) > 1
    ? {...entry, issue: entry.issue || 'Duplicate name'} : entry);
}
const crcTable = Uint32Array.from({length:256}, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  return value >>> 0;
});
export function crc32(bytes) {
  let sum = 0xffffffff;
  for (let i=0; i<bytes.length; i++) sum = crcTable[(sum ^ bytes[i]) & 255] ^ (sum >>> 8);
  return (sum ^ 0xffffffff) >>> 0;
}
// Uncompressed ZIP32, one UTF-8 filename per flat entry. CRC is computed one input at a time.
export async function makeZip(plan) {
  if (!plan.length || plan.length > MAX_FILES) throw new Error('Select between 1 and 500 files.');
  if (plan.reduce((sum, {file}) => sum + file.size, 0) > MAX_BYTES) throw new Error('Selected files exceed 100 MiB.');
  const keys = new Set();
  const parts = [], directory = [];
  let offset = 0, centralSize = 0;
  for (const {file, filename, issue} of plan) {
    const key = portableKey(filename);
    if (issue || validateFilename(filename) || keys.has(key)) throw new Error('Resolve filename conflicts before downloading.');
    keys.add(key);
    const name = encoder.encode(filename);
    const data = new Uint8Array(await file.arrayBuffer());
    if (data.length !== file.size) throw new Error('File size changed; add the file again.');
    const checksum = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    const central = new DataView(new ArrayBuffer(46));
    const date = new Date(file.lastModified || 0);
    const year = Math.min(2107, Math.max(1980, date.getFullYear() || 1980));
    const calendar = ((year - 1980) << 9) | ((date.getMonth() + 1 || 1) << 5) | (date.getDate() || 1);
    const time = ((date.getHours() || 0) << 11) | ((date.getMinutes() || 0) << 5) | ((date.getSeconds() || 0) >>> 1);
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true); local.setUint16(10, time, true); local.setUint16(12, calendar, true);
    local.setUint32(14, checksum, true); local.setUint32(18, data.length, true); local.setUint32(22, data.length, true); local.setUint16(26, name.length, true);
    central.setUint32(0, 0x02014b50, true); central.setUint16(4, 20, true); central.setUint16(6, 20, true); central.setUint16(8, 0x0800, true); central.setUint16(12, time, true); central.setUint16(14, calendar, true);
    central.setUint32(16, checksum, true); central.setUint32(20, data.length, true); central.setUint32(24, data.length, true); central.setUint16(28, name.length, true); central.setUint32(42, offset, true);
    parts.push(local.buffer, name, file);
    directory.push(central.buffer, name);
    offset += 30 + name.length + data.length;
    centralSize += 46 + name.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, plan.length, true); end.setUint16(10, plan.length, true); end.setUint32(12, centralSize, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...directory, end.buffer], {type:'application/zip'});
}
