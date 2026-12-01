-- core/algorithm 单元测试：只维护本目录的源码和依赖。
local group = "core/algorithm"
local modules = {
    {name = "cm_base64", source = "src/cmlib/core/algorithm/cm_base64.c"},
    {name = "cm_crc", dependencies = {"src/cmlib/core/algorithm/cm_crctable.c"}, source = "src/cmlib/core/algorithm/cm_crc.c"},
    {name = "cm_crctable", source = "src/cmlib/core/algorithm/cm_crctable.c"},
    {name = "cm_dcp", source = "src/cmlib/core/algorithm/cm_dcp.c"},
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
