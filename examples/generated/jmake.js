export const dtc = {
    data: 'board.mjs',
    tpl: [
        {files: ['tpl/board.h.tpl'], out: 'build/generated/board.h'},
        {files: ['tpl/board.sv.tpl'], out: 'build/generated/board.sv'}
    ],
    debugDataOut: 'build/generated/data.json',
    debugMatchOut: 'build/generated/match.json'
};
export default async function ({use, rule, target, task}) {
    const {dtcRules, evaluate} = await use('@jmake/dtc');
    for (const item of await dtcRules(dtc, {projectDir: import.meta.dirname})) rule(item);
    const {binary} = await use('@jmake/c');
    target('hello', binary({files: ['main.c'], includes: ['build/generated'],
        headers: ['build/generated/board.h']}));
    target('hdl', {outputs: ['build/generated/board.sv']});
    task('board-clock', async ctx => {
        const tree = await evaluate(dtc, {projectDir: ctx.paths.projectDir});
        return {clock: tree.board.clock};
    });
}
