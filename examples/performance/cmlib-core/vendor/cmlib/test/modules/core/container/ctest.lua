-- core/container 单元测试：只维护本目录的源码和依赖。
local group = "core/container"
local modules = {
    {name = "cm_buf", source = "src/cmlib/core/container/cm_buf.c"},
    {name = "cm_heap", source = "src/cmlib/core/container/cm_heap.c"},
    {name = "cm_msg_queue", dependencies = {"src/cmlib/core/container/cm_ringbuf.c"}, source = "src/cmlib/core/container/cm_msg_queue.c"},
    {name = "cm_pack", source = "src/cmlib/core/container/cm_pack.c"},
    {name = "cm_queue", source = "src/cmlib/core/container/cm_queue.c"},
    {name = "cm_ringbuf", source = "src/cmlib/core/container/cm_ringbuf.c"},
    {name = "cm_hash_str", dependencies = {"test/support/test_allocator.c"}, source = "src/cmlib/core/container/cm_hash_str.c"},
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
