// Bound structured-clone evidence before unbounded flattening or planning.
// No truncation: an over-limit response remains unresolved, never complete.
export function assertEvidenceBounds(value,{maxDepth=32,maxNodes=500000,maxArray=20000,maxString=65536,maxText=32000000}={}){
 const stack=[[value,0]];let nodes=0,text=0;
 while(stack.length){const [v,depth]=stack.pop();if(++nodes>maxNodes||depth>maxDepth)throw Error('Supplier evidence exceeds supported limits.');
  if(typeof v==='string'){text+=v.length;if(v.length>maxString||text>maxText)throw Error('Supplier evidence exceeds supported limits.');continue;}
  if(v===null||v===undefined||typeof v==='boolean'||typeof v==='number')continue;
  if(typeof v!=='object'||!Array.isArray(v)&&Object.prototype.toString.call(v)!=='[object Object]')throw Error('Invalid supplier evidence structure.');
  const keys=Object.keys(v);if(keys.length>maxArray||nodes+stack.length+keys.length>maxNodes||Array.isArray(v)&&v.length>maxArray)throw Error('Supplier evidence exceeds supported limits.');
  for(const k of keys){text+=k.length;if(text>maxText)throw Error('Supplier evidence exceeds supported limits.');stack.push([v[k],depth+1]);}
 }
 return value;
}
