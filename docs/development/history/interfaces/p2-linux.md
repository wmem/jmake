> 历史实施记录：正文来自整改前基线 `614e473`，保留当时表述与数量，不作为当前 API 或签收状态。当前接口以 `docs/reference/` 为准；其中“待测”不能直接推定为当前未完成。

# P2 Linux external kernel modules

`@jmake/linux` exports `kernelModule(options)`, a rule-library factory that returns a public `TargetSpec`. It uses only `dependencies`, `resolve`, `ctx.target`, public instance metadata, and ordinary `Rule`s. Core contains no Linux-specific dispatch or private registry dependency.

```js
export default async api => {
  const { kernelModule } = await api.use('@jmake/linux')
  api.target('sample', kernelModule({
    kernelDir: '/absolute/path/to/prepared/kernel-output',
    sourceDir: 'driver',
    files: ['main.c', 'sub/*.c'],
    includes: ['include'],
    defines: { FEATURE: 1 },
    cflags: ['-Wall'],
    profiles: {
      debug: { defines: { VARIANT: 10 } },
      release: { defines: { VARIANT: 20 } }
    }
  }))
}
```

Names such as debug/release do not imply optimization flags. The library uses the explicitly supplied options and the selected prepared kernel's own configuration. Scalar profile options override the base. File/include/flag/dependency arrays append; `makeVars` and explicit env merge by key. Macro definitions merge by macro name with the profile last.

For existing Kbuild, set `kbuild: true`; the entry is `sourceDir/Kbuild` or `sourceDir/Makefile`. A string selects a custom entry relative to `sourceDir`. The source layout, subdirectories, headers, and `include $(src)/config/flags.mk` fragments are copied to the private module directory. `includes`, `defines`, and `cflags` append `ccflags-y` after the original entry without editing the original file. Use `makeVars: { VARIANT: 20 }` for native Kbuild variables. Existing Kbuild may declare several modules with `modules: ['first', 'second']`; generated descriptions produce one module named by `name` or the Target name.

Generated mode uses `files` patterns relative to `sourceDir`; without an existing entry it defaults to `**/*.c`. Empty matches and missing explicit source paths are errors. C and assembly (`.c`, `.S`, `.s`) map to object members while retaining subdirectories. A root source named like the final module is additionally staged under a distinct basename to avoid Kbuild's composite-object self-reference. Relative source and include behavior remains inside the mirror. External include directories can be supplied as absolute paths.

The source mirror skips `.git`, `.svn`, `.jmake`, `.cache`, `node_modules`, Core's build root, and typical Kbuild outputs. It also defaults to excluding `**/build/**`, `**/dist/**`, and `**/out/**`; `exclude` supplies a replacement list for those three patterns (`exclude: []` includes such source directories). Source symlink files/directories are resolved and copied as regular private files; cyclic directory aliases fail planning. No original source path is used as Kbuild's `M` output directory.

## Prepared kernel and ABI

`kernelDir` must identify the actual prepared target headers or output tree. Planning requires `Makefile`, `.config`, generated autoconf files, `include/config/kernel.release`, `CONFIG_MODULES=y`, and `Module.symvers`; `modules_prepare` alone is insufficient when it leaves no symbol table. A source Makefile's version is never substituted for `kernel.release`.

`arch` is inferred for UML, x86_64, arm64, arm, and RISC-V from `.config`, or can be supplied explicitly. A detected mismatch fails before building. `crossCompile` becomes `CROSS_COMPILE`. `make` can select a prepared make executable/wrapper; its resolved executable is a tracked input. Reserved `makeVars` cannot override `M`, output roots, source/object roots, job flags, or the recursive make command. Inherited make job/output redirections are cleared before execution.

Each instance uses a stable module directory:

```
<targetDir>/linux-plan.json
<targetDir>/kbuild/                 # M=, private to that target/profile
```

A manifest Rule writes the plan; a second Rule mirrors the sources and runs `make -j1 -C <kernelDir> M=<moduleDir> ARCH=<arch> ... modules`. The second Rule is `always: true, restat: true`. A Node helper is entered once per external Kbuild invocation; Kbuild invokes its compilers directly, without a Node process for every source compilation. Outer Ninja controls simultaneous module actions, and every nested make receives `-j1`.

No-op requests enter Kbuild but preserve `.ko` and object mtimes, so Ninja can prune consumers. Source/header changes retain Kbuild's own dependency behavior. Changes to source membership reset private scratch, including additions with older mtimes. A change to prepared-kernel identity/configuration also resets scratch. Before staging or make, the helper records `.jmake-inflight`; an interrupted or failed action leaves this marker, and the next attempt discards all private `.o/.cmd` scratch before retrying. Core's native edge runner separately protects the declared final output group with pending/confirmation state.

After successful Kbuild, the helper verifies every declared `.ko` is ELF and has vermagic matching the prepared release, verifies `Module.symvers`, and writes an ABI JSON file. Artifacts are:

| Role | File |
| --- | --- |
| `primary`, `ko` | First declared module's `.ko` |
| `<module>.ko` | The named module's `.ko` |
| `symvers` | This instance's `Module.symvers` |
| `abi` | Verified release, architecture, ELF machine, and per-module vermagic JSON |

`metadata.linux` exposes `kernelDir`, actual prepared `release`, `arch`, stable `moduleDir`, module names, output paths, generation mode, and `innerJobs: 1`. Existing user metadata is retained. Metadata does not claim that an old file has succeeded in the current request; consume artifacts from the public successful `BuildResult`.

## Shared exported symbols

```js
api.target('provider', kernelModule({
  kernelDir, sourceDir: 'provider', files: ['provider.c']
}))
api.target('consumer', kernelModule({
  kernelDir, sourceDir: 'consumer', files: ['consumer.c'],
  symbolDeps: ['provider']
}))
```

`symbolDeps` adds explicit instance dependencies, reads their public `symvers` roles, checks kernel tree/release/architecture compatibility, and adds the symbol tables as ordinary file dependencies. It passes their paths through `KBUILD_EXTRA_SYMBOLS`, allowing MODPOST to validate real `EXPORT_SYMBOL[_GPL]` references. `deps` alone expresses an instance relationship and does not inject symbols. `extraSymbols: ['/path/Module.symvers']` supplies additional file tables without discovering targets. Do not set `makeVars.KBUILD_EXTRA_SYMBOLS`; use these explicit fields.

## Clean and representation boundaries

Core owns the manifest, `.ko`, `Module.symvers`, and ABI JSON. `jmake clean` removes these declared outputs while retaining the private mirror and Kbuild intermediates as cache. A rebuild links missing final outputs; failed/interrupted scratch is discarded. The library does not add a directory-ownership API or recursively delete original source trees during clean.

Kbuild paths are more restrictive than generic Rule argv. Kernel/M paths, generated member paths, and symbol-table paths accept Unicode letters/numbers and `_ . / + @ -`; unsupported whitespace or make/shell metacharacters receive a planning diagnostic. This prevents silently misquoting paths Kbuild cannot safely express. Includes and explicit flags are separately quoted; `$(src)` is supported in flags. The Kbuild program and custom entry remain trusted native build logic and can themselves perform arbitrary declared operations.

The included validation uses real UML `ARCH=um`, release `6.8.12`, from the locally prepared Ubuntu-source tree, and actual host headers `7.0.0-44-generic`, `ARCH=x86_64`. The UML build is not a claim of compatibility with Ubuntu's `6.8.0-138` distribution ABI. No module is inserted into the host and no hardware is touched.

Reproduce the formal CLI checks after building Jmake:

```sh
npm run build
JMAKE_TEST_KERNEL_DIR=/path/to/prepared/uml \
JMAKE_TEST_HOST_KERNEL_DIR=/path/to/prepared/target/headers \
JMAKE_LINUX_EVIDENCE=evidence/g2-linux \
node --test --test-concurrency=1 tests/acceptance/p2-linux.test.mjs
```

Tests use Ninja `-j4` at most, with each Kbuild fixed to `-j1`. The tests retain logs, observed nanosecond mtimes/source snapshots, real `.ko` files, ABI JSON, `modinfo`, `readelf`, and `nm` evidence when `JMAKE_LINUX_EVIDENCE` is set. Missing prepared trees are reported as skipped environment prerequisites; a skip does not certify that ABI.
