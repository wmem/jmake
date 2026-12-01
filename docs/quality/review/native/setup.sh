export JMAKE_RELEASE=/home/mem/work/project/common/tools/jmake/work/release/final
export JMAKE_CTEST_TGZ="$(realpath "$JMAKE_RELEASE/jmake-ctest-0.1.0.tgz")"
test -f "$JMAKE_CTEST_TGZ"
export DemoRoot="$(mktemp -d /tmp/jmake-ctest-start.XXXXXX)"
export npm_config_cache="$DemoRoot/npm-cache"
mkdir -p "$DemoRoot/project"
cd "$DemoRoot"
npm install --prefix "$PWD/tools" --cache "$PWD/npm-cache" --no-audit --no-fund \
  "$JMAKE_RELEASE/jmake-0.1.0-dev.2.tgz"
export PATH="$PWD/tools/node_modules/.bin:$PATH"
cd project
printf '{"type":"module"}\n' > package.json
