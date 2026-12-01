-- core/memory 单元测试：只维护本目录的源码和依赖。
local group = "core/memory"
local modules = {
    {name = "cm_malloc", dependencies = {"test/support/test_allocator.c"}},
    {name = "cm_mem_heap", source = "src/cmlib/core/memory/cm_mem_heap.c"},
    {name = "cm_mem_pool", source = "src/cmlib/core/memory/cm_mem_pool.c"},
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
