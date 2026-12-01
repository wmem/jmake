// Private worker transport. Keep JSON readable without writing planning files or
// placing an unbounded JSON document in one execve argument (Linux E2BIG).
const marker='--jmake-dtc-json-v1';
const chunkBytes=32*1024;
function splitUtf8(value:string):string[]{
 const chunks:string[]=[];let start=0,bytes=0;
 for(let position=0;position<value.length;){
  const point=value.codePointAt(position)!;
  const width=point>0xffff?2:1,size=point<=0x7f?1:point<=0x7ff?2:point<=0xffff?3:4;
  if(bytes+size>chunkBytes){chunks.push(value.slice(start,position));start=position;bytes=0}
  bytes+=size;position+=width;
 }
 chunks.push(value.slice(start));return chunks;
}
export function generationArguments(config:unknown,projectDir:string,plannedInputs:string[]):string[]{
 const raw=JSON.stringify(config),planned=JSON.stringify(plannedInputs);
 if(Buffer.byteLength(raw,'utf8')<=chunkBytes&&Buffer.byteLength(planned,'utf8')<=chunkBytes)return[raw,projectDir,planned];
 const configChunks=splitUtf8(raw),inputChunks=splitUtf8(planned);
 return[marker,projectDir,String(configChunks.length),...configChunks,String(inputChunks.length),...inputChunks];
}
export function readGenerationArguments(args:string[]):{raw:string;projectDir:string;planned:string}{
 if(args[0]!==marker){if(args.length!==3)throw Error('DTC 生成器参数格式无效');return{raw:args[0],projectDir:args[1],planned:args[2]}}
 const projectDir=args[1];let position=2;
 const read=()=>{
  const text=args[position++];if(!/^[1-9]\d*$/.test(text??''))throw Error('DTC 生成器 JSON 分块计数无效');
  const count=Number(text);if(!Number.isSafeInteger(count)||count>args.length-position)throw Error('DTC 生成器 JSON 分块不完整');
  const value=args.slice(position,position+count).join('');position+=count;return value;
 };
 const raw=read(),planned=read();if(!projectDir||position!==args.length)throw Error('DTC 生成器 JSON 分块参数无效');return{raw,projectDir,planned};
}
