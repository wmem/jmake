import {jmake as imported,type JmakePathAPI} from '../../dist/index.js';
const api:Readonly<JmakePathAPI> = jmake;
const values:string[]=[api.projectDir(),api.scriptDir(),api.cwd(),jmake.projectPath('src/*.c'),jmake.scriptPath('include'),jmake.cwdPath('input'),imported.cwd()];
// @ts-expect-error 路径只接收字符串。
jmake.scriptPath(1);
// @ts-expect-error API 对象只读。
jmake.cwd=()=>'';
void values;

await jmake.use('@jmake/dtc');
// @ts-expect-error 模块名必须是字符串。
await jmake.use(1);
