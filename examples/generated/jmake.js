export const dtc = {
    app: {
        data: 'board.mjs',
        tpl: [
            {files: ['tpl/board.h.tpl'], out: 'build/generated/board.h'},
            {files: ['tpl/board.sv.tpl'], out: 'build/generated/board.sv'}
        ],
        debugDataOut: 'build/generated/data.json',
        debugMatchOut: 'build/generated/match.json'
    },
    boot: {
        data: 'boot.mjs',
        tpl: [{files: ['tpl/board.h.tpl'], out: 'build/generated/boot.h'}]
    }
};
export default async function ({use, target, task}) {
    const {dtcTarget, evaluate} = await use('@jmake/dtc');
    target('app-generated', {...dtcTarget(dtc, {group: 'app'}), default: false});
    target('boot-generated', {...dtcTarget(dtc, {group: 'boot'}), default: false});
    const {binary} = await use('@jmake/c');
    target('hello', binary({deps: ['app-generated'], files: ['main.c'], includes: ['build/generated'],
        headers: ['build/generated/board.h']}));
    target('hdl', {deps: ['app-generated'], outputs: ['build/generated/board.sv']});
    task('board-clock', async ctx => {
        const tree = await evaluate(dtc.app, {projectDir: ctx.paths.projectDir});
        return {clock: tree.board.clock};
    });
}
