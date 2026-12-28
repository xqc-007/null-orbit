// Smoke test the real WebAssembly ABI independently of GPU availability.
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
const {instance} = await WebAssembly.instantiate(readFileSync('orbit.wasm'));
const wasm=instance.exports;
wasm.__wasm_call_ctors?.();
const width=514, rows=2048, count=width*rows;
const ptr=wasm.blood_alloc(count*4,16);
assert.ok(ptr);
assert.equal(wasm.atlas(64,width,ptr,count),1);
const data=new Float32Array(wasm.memory.buffer,ptr,count);
assert.ok(data.every(Number.isFinite));
for(let i=1;i<rows;i++){
  const b=64*(i/(rows-1))**2;
  const angle=data[i*width];
  if(Math.abs(b-Math.sqrt(27))>.001) assert.equal(angle>0,b>Math.sqrt(27));
}
assert.ok(wasm.trace(5.196,ptr,513)<0);
assert.ok(wasm.trace(5.197,ptr,513)>0);
assert.ok(Math.abs(wasm.trace(5.21,ptr,513)*180/Math.PI-497.1)<.1);
wasm.blood_free(ptr,count*4);
console.log('Verified orbit table and individual ray exports.');
