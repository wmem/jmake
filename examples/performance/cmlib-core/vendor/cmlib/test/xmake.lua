-- 独立主机单元测试工程；cautest 按需读取同目录 ctest.lua。
set_project("cmlib-tests")
set_xmakever("3.1.1")
set_defaultmode("debug")
add_rules("mode.debug", "mode.release")
-- 文档命令从仓库根目录启动，产物默认集中在 build/。
set_config("builddir", "build")

add_repositories("wmem-xmake-addon git@github.com:wmem/xmake-addons.git")
add_addons("cautest 0.6.1")
