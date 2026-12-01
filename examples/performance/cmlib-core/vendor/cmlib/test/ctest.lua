-- 测试公共规则；被测源码和替身仍相对于 cmlib 仓库根目录声明。
local root = path.absolute("..", os.scriptdir())
ctest.project {defaults = {resultDir = "../build/test-results"}}

rule("cmlib.unit")
    on_load(function (target)
        local mod = target:extraconf("rules", "cmlib.unit")
        target:set("kind", "binary")
        target:set("default", false)
        target:set("languages", "gnu99")
        target:set("optimize", "none")
        target:set("symbols", "debug")
        target:set("warnings", "all", "extra")
        target:set("targetdir", "$(builddir)/tests")
        target:values_add("cautest.registry.suites", mod.name)
        target:add("includedirs", path.join(root, "src/include"), path.join(root, "src/include/platform"), path.join(root, "test/support"))
        for _, directory in ipairs(mod.includedirs or {}) do target:add("includedirs", path.join(root, directory)) end
        target:add("files", path.join(root, "test/modules", mod.group, mod.name .. "_test.c"))

        -- 每个模块独立链接，显式加入被测源码和测试替身。
        local sources = {"src/cmlib/core/base/cm_base.c"}
        if mod.source then table.insert(sources, mod.source) end
        table.join2(sources, mod.dependencies or {})
        for _, source in ipairs(table.unique(sources)) do target:add("files", path.join(root, source)) end
        for _, flag in ipairs(mod.cflags or {}) do target:add("cflags", flag, {force = true}) end
        if mod.exportSections then target:add("files", path.join(root, "test/support/export-sections.ld")) end
        if mod.compile_probe then target:add("defines", "CM_TEST_PROJECT_ROOT=" .. string.format("%q", root)) end
    end)
    on_config(function (target)
        if target:extraconf("rules", "cmlib.unit", "compile_probe") then
            local compiler = target:tool("cc")
            target:add("defines", "CM_TEST_COMPILER=" .. string.format("%q", compiler))
        end
    end)
rule_end()

ctest.include {patterns = {"modules/**/ctest.lua"}}
