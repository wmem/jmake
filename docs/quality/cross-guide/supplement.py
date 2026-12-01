#!/usr/bin/env python3
"""Run once after run.py; narrowly check explicit DTC and SPM behavior."""
from pathlib import Path
import json
script=Path(__file__).with_name('run.py').resolve()
environment=json.loads(script.with_name('environment.json').read_text())
code=script.read_text()
context={'__file__':str(script)}
setup=code[:code.index('pages={}')].replace("area=Path(tempfile.mkdtemp(prefix='jmake-cross-guide-'))",'area=Path('+repr(environment['consumerRoot'])+')')
exec(compile(setup,str(script),'exec'),context)
context['records']=json.loads(script.with_name('commands.json').read_text())
run=context['run'];area=Path(environment['consumerRoot'])
context['env']['DOCS_HAL_ORIGIN']=str(area/'local-hal')
generated=area/'generated';config=(generated/'jmake.js').read_text()
(generated/'jmake.js').write_text(config+'\nexport function beforeBuild(){throw Error("CROSS_DTC_MUST_NOT_BUILD_HOOK")}\nexport function afterBuild(){throw Error("CROSS_DTC_MUST_NOT_BUILD_HOOK")}\n')
run(['jmake','dtc','--plan','--json'],'dtc-nohook-plan',generated)
run(['jmake','dtc','--json'],'dtc-nohook-generate',generated)
old=run(['git','rev-parse','HEAD'],'spm-old-head',area/'source-deps/deps/hal').strip()
(area/'local-hal/include/version.h').write_text('#define HAL_VERSION 2\n')
run(['git','add','include/version.h'],'spm-new-add',area/'local-hal')
run(['git','-c','user.name=Docs','-c','user.email=docs@example.invalid','commit','-m','Local dependency version two'],'spm-new-commit',area/'local-hal')
run(['jmake','install'],'spm-locked-install',area/'source-deps')
assert run(['git','rev-parse','HEAD'],'spm-still-locked',area/'source-deps/deps/hal').strip()==old
run(['jmake','install','--update'],'spm-explicit-update',area/'source-deps')
new=run(['git','rev-parse','HEAD'],'spm-updated-head',area/'source-deps/deps/hal').strip()
assert new!=old and (area/'source-deps/deps/hal/include/version.h').read_text()=='#define HAL_VERSION 2\n'
p=script.with_name('result.json');result=json.loads(p.read_text())
result.update(commands=len(context['records']),dtcActiveNoHook=True,spmLockedThenExplicitUpdate=True)
p.write_text(json.dumps(result,indent=2)+'\n')
