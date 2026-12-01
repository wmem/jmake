-- 仅在包存在 xspm.lua 时调用；保持旧 on_install 的七个字段与工程 cwd。
function main(request)
    local json = import("core.base.json")
    local ctx = json.loadfile(request)
    local hook = import("xspm", {rootdir = ctx.rootdir, anonymous = true})
    if hook.on_install ~= nil then
        assert(type(hook.on_install) == "function", "invalid on_install")
        hook.on_install(ctx)
    end
end
