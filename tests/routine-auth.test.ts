import {test} from 'node:test';
import assert from 'node:assert/strict';
import {awaitRoutineConnection} from '../src/auth-status.mjs';
function fixture(){let current={auth:'checking',busy:false,quitting:false};let probes=0,waits=0;return {current,counts:()=>({probes,waits}),options:{state:()=>current,probe:async()=>{probes++;},wait:async(_ms:number)=>{waits++;},attempts:3,interval:1}};}
test('routine handoff waits for an in-flight authentication probe',async()=>{const f=fixture();await awaitRoutineConnection({...f.options,wait:async()=>{f.current.auth='connected';}});assert.equal(f.counts().probes,1);});
test('fresh successful probe permits the next supplier operation',async()=>{const f=fixture();await awaitRoutineConnection({...f.options,probe:async()=>{f.current.auth='connected';}});assert.equal(f.counts().waits,0);});
test('already verified session does not need another probe',async()=>{const f=fixture();f.current.auth='connected';await awaitRoutineConnection(f.options);assert.deepEqual(f.counts(),{probes:0,waits:0});});
test('login, challenge and errors never permit the handoff',async()=>{for(const auth of ['sign-in-required','unverified','error']){const f=fixture();await assert.rejects(awaitRoutineConnection({...f.options,probe:async()=>{f.current.auth=auth;}}),/could not be verified/);assert.equal(f.counts().waits,0);}});
test('checking state is bounded and does not imply authentication',async()=>{const f=fixture();await assert.rejects(awaitRoutineConnection(f.options),/did not finish/);assert.deepEqual(f.counts(),{probes:3,waits:3});});
test('another operation or quitting stops a handoff even if connected',async()=>{for(const flag of ['busy','quitting'] as const){const f=fixture();await assert.rejects(awaitRoutineConnection({...f.options,probe:async()=>{f.current.auth='connected';f.current[flag]=true;}}),/operation changed/);}});
