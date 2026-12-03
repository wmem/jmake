export default async ({use, target}) => {
  const c = await use('@jmake/c')
  target('probe', c.object({default: false, files: ['probe.c']}))
  target('app', c.binary({
    files: ['main.c', 'kernel.c'], deps: ['probe'],
    perSource: [{files: ['kernel.c'], defines: {KERNEL_VALUE: 40}}],
    cflags: ['-fstack-usage'],
    compileOutputs: ({object}) => [object.replace(/\.o$/, '.su')],
    ldflags: ['-Wl,-Map,build/app.map'],
    linkOutputs: ['build/app.map']
  }))
}
