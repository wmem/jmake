import {fileURLToPath} from 'node:url';
export const install = {
    modules: {'@wmem/jmake-firmware': process.env.JMAKE_FIRMWARE_PACKAGE ?? '../../packages/jmake-firmware'}
};
export default async function ({use, target}) {
    const {binary, gcc} = await use('@jmake/c');
    const fw = await use('@wmem/jmake-firmware');
    const source = fileURLToPath(new URL('./app.c', import.meta.url));
    const script = fileURLToPath(new URL('./app.ld', import.meta.url));
    target('arm', binary({
        toolchain: gcc({prefix: 'arm-none-eabi-'}), files: [source],
        cflags: ['-mcpu=cortex-m4', '-mthumb', '-Os', '-ffreestanding', '-fno-unwind-tables', '-fno-asynchronous-unwind-tables'],
        ldflags: ['-mcpu=cortex-m4', '-mthumb', '-nostdlib', '-Wl,--build-id=none'], linkerScript: script
    }));
    target('raw', {deps: ['arm'], resolve(ctx) {
        const input = ctx.target('arm').artifacts.executable, output = ctx.paths.targetDir + '/app.raw.bin';
        return {outputs: [output], artifacts: {primary: output}, rules: [{inputs: [input], outputs: [output],
            command: ['arm-none-eabi-objcopy', '-O', 'binary', input, output]}]};
    }});
    target('app', {deps: ['raw'], resolve(ctx) {
        const rule = fw.runHeaderRule({input: ctx.target('raw').artifacts.primary,
            output: ctx.paths.targetDir + '/app.bin', headerOffset: 1024, headerCapacity: 128,
            info: {version: 1, addr: 0x08004000, identifier: 'JMAKE', platform: 'EXAMPLE'}},
            {projectDir: ctx.paths.projectDir});
        return {outputs: rule.outputs, artifacts: {primary: rule.outputs[0]}, rules: [rule]};
    }});
    target('upgrade', {deps: ['app'], resolve(ctx) {
        const rule = fw.upgradeRule({input: ctx.target('app').artifacts.primary,
            output: ctx.paths.targetDir + '/upgrade.bin', compression: 'lz4', maxDistance: 16384},
            {projectDir: ctx.paths.projectDir});
        return {outputs: rule.outputs, artifacts: {primary: rule.outputs[0]}, rules: [rule]};
    }});
}
