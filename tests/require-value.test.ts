import test from 'node:test';
import assert from 'node:assert/strict';
import {requireValue} from './require-value.ts';

test('required regression evidence rejects null and undefined',()=>{
  for(const missing of [null,undefined])assert.throws(()=>requireValue(missing),/Expected regression evidence to be present/);
});
test('required regression evidence preserves present values including falsy values',()=>{
  const row={id:'fixture'};
  assert.equal(requireValue(row),row);
  for(const value of [false,0,''])assert.equal(requireValue(value),value);
});
