SourceRepo="$(pwd)"
ReleaseDir="$SourceRepo/release/final"
DemoRoot="$(mktemp -d "${TMPDIR:-/tmp}/jmake-hello.XXXXXX")"
InstallPrefix="$DemoRoot/cli"
ConsumerProject="$DemoRoot/hello"
mkdir -p "$ConsumerProject" "$DemoRoot/npm-cache"
export npm_config_cache="$DemoRoot/npm-cache"

npm install --global --prefix "$InstallPrefix" --cache "$DemoRoot/npm-cache" \
  "$ReleaseDir/jmake-0.1.0-dev.2.tgz"
export PATH="$InstallPrefix/bin:$PATH"
InstalledCore="$(npm root --global --prefix "$InstallPrefix")/jmake"
cp -R "$InstalledCore/examples/hello/." "$ConsumerProject/"
cd "$ConsumerProject"

jmake --version
jmake install
jmake build --list
jmake build hello --plan
jmake build hello
./build/hello/base/hello
