jmake install
jmake ctest --list --json
jmake ctest --plan --json
jmake ctest math --reporter json --reporter junit --reporter html --json
