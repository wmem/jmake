export default async function ({use, target, task}) {
    const {binary, gcc} = await use('@jmake/c');
    target('hello', binary({
        toolchain: gcc(), files: ['src/main.c'], cflags: ['-Wall', '-Wextra'],
        profiles: {debug: {cflags: ['-O0', '-g']}, release: {cflags: ['-O2']}}
    }));
    task('check-debug', async ctx => {
        const result = await ctx.build(['hello:debug']);
        const instance = result.instances.find(i => i.key === 'hello:debug');
        await ctx.exec(instance.artifacts.executable);
        return {requestId: result.requestId, status: result.status};
    });
}
