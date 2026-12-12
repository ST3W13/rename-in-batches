import test from 'node:test';
import assert from 'node:assert/strict';
import {renamePlan,validateFilename,crc32,makeZip} from '../core.mjs';
const file = (name, data='sample') => new File([data],name,{lastModified:Date.UTC(2026,0,1)});
const options={pattern:'{n}_{name}',start:2,digits:3};
test('preview respects literal replacement text, preserving only final extension',()=>{
  const plan=renamePlan([file('quote$&.tar.gz'),file('.env')],options);
  assert.deepEqual(plan.map(x=>x.filename),['002_quote$&.tar.gz','003_.env']);
});
test('natural name sorting and numbering do not mutate inputs',()=>{
  const source=[file('scan10.txt'),file('scan2.txt')];
  const plan=renamePlan(source,{...options,order:'name'});
  assert.equal(plan[0].filename,'002_scan2.txt');
  assert.equal(source[0].name,'scan10.txt');
});
test('case-equivalent and canonically equivalent targets are both flagged',()=>{
  const plan=renamePlan([file('é.txt'),file('E\u0301.TXT')],{...options,pattern:'{name}'});
  assert.deepEqual(plan.map(x=>x.issue),['Duplicate name','Duplicate name']);
});
test('portable names reject paths, reserved devices, bidi spoofing and too-long values',()=>{
  for (const name of ['../item.txt','CON .txt','NUL','hide\u202E.txt','trail.','a'.repeat(251)]) assert.ok(validateFilename(name),name);
  assert.equal(validateFilename('photograph 🚀.png'),'');
});
test('bad tokens and noninteger start are rejected',()=>{
  assert.throws(()=>renamePlan([file('x')],{...options,pattern:'{date}'}),/supported tokens/);
  assert.throws(()=>renamePlan([file('x')],{...options,start:1.5}),/whole number/);
});
test('standard CRC and zip UTF-8 flags/data/central offset are correct',async()=>{
  const f=file('blå.txt','123456789');
  assert.equal(crc32(new Uint8Array(await f.arrayBuffer())),0xcbf43926);
  const buffer=await(await makeZip(renamePlan([f],options))).arrayBuffer(), d=new DataView(buffer);
  assert.equal(d.getUint32(0,true),0x04034b50);
  assert.equal(d.getUint16(6,true),0x800);
  const len=d.getUint16(26,true);
  assert.equal(new TextDecoder().decode(buffer.slice(30,30+len)),'002_blå.txt');
  assert.equal(new TextDecoder().decode(buffer.slice(30+len,39+len)),'123456789');
  assert.equal(d.getUint32(39+len,true),0x02014b50);
  assert.equal(d.getUint32(buffer.byteLength-22,true),0x06054b50);
  assert.equal(d.getUint32(buffer.byteLength-6,true),39+len);
});
test('zip generation rejects conflicts even outside the UI',async()=>{
  await assert.rejects(makeZip([{file:file('1.txt'),filename:'F.txt'},{file:file('2.txt'),filename:'f.txt'}]),/conflicts/);
});
