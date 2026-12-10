import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const script=()=>readFile(new URL('../scripts/collect-runtime-source.sh',import.meta.url),'utf8');
test('runtime source collection pins the exact accepted candidate and source graph',async()=>{
 const text=await script();
 for(const sha of ['5be310e6f2e0fe786f6496fb7cfbf113f99c8139','1a2e4e6fe632976b81792a677a258fff32de7c05','9db86ce5b5b454dfc96c435f9f0723012980c37f','a88ef7adc9994f0dd062fc5f2c8bbe9a3b150bea','cd214d64bfe65edeee5c6ea292779724f700ae278f21c6d327c117af87202385'])assert.ok(text.includes(sha));
 assert.match(text,/git hash-object/);assert.match(text,/rev-parse FETCH_HEAD/);assert.match(text,/git .*apply --check/);assert.match(text,/git .*apply --index/);assert.match(text,/write-tree/);assert.match(text,/sha256sum --strict -c/);assert.match(text,/Official FFmpeg DLL differs/);assert.match(text,/source-collected-not-release-approval/);
});
test('runtime source evidence is a separate read-only workflow, never a publication or build',async()=>{
 const text=await readFile(new URL('../.github/workflows/runtime-source-evidence.yml',import.meta.url),'utf8');assert.match(text,/workflow_dispatch/);assert.match(text,/contents: read/);assert.match(text,/persist-credentials: false/);assert.match(text,/collect-runtime-source\.sh/);assert.match(text,/if: always\(\)/);assert.match(text,/stage6b-runtime-source-evidence-/);assert.doesNotMatch(text,/contents: write|gh release create|npm run dist:win|signpath/);
});
