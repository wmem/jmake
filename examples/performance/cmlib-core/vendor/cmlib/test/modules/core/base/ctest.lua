-- core/base 单元测试：只维护本目录的源码和依赖。
local group = "core/base"
local modules = {
    {name = "cm_base", source = "src/cmlib/core/base/cm_base.c"},
    {name = "cm_bitops", source = "src/cmlib/core/base/cm_bitops.c"},
    {name = "cm_color"},
    {name = "cm_compiler"},
    {name = "cm_def"},
    {name = "cm_export", exportSections = true},
    {name = "cm_hlist"},
    {name = "cm_list", source = "src/cmlib/core/base/cm_list.c"},
    {name = "cm_obj", source = "src/cmlib/core/base/cm_obj.c"},
    {name = "cm_str", source = "src/cmlib/core/base/cm_str.c"},
}

for _, mod in ipairs(modules) do
    mod.group = group
    target("test." .. mod.name)
        add_rules("cautest.native", "cmlib.unit", mod)
    target_end()

    local tags = table.join({"cmlib"}, group:split("/", {plain = true}))
    if not mod.source then table.insert(tags, "header") end
    ctest.native {
        id = "unit.cmlib." .. mod.name,
        target = "test." .. mod.name,
        level = "unit",
        tags = tags,
        run = {caseTimeoutMs = 10000, runTimeoutMs = 120000}
    }
end
