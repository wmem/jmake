-- 可被宿主工程独立 includes；只向宿主 target 加入源码和头文件路径。
local cmlib_root = path.normalize(path.absolute(os.scriptdir()))

rule("cmlib.sources")
    on_load(function (target)
        -- 模块选择与物理目录分开，避免嵌套目录带入未选择的 HAL、console 或平台后端。
        local groups = {
            core = "cmlib/core/**.c",
            ["core/base"] = "cmlib/core/base/**.c",
            ["core/algorithm"] = "cmlib/core/algorithm/**.c",
            ["core/container"] = "cmlib/core/container/**.c",
            ["core/memory"] = "cmlib/core/memory/**.c",
            platform = "cmlib/platform/common/cm_cpu.c",
            os = "cmlib/platform/common/cm_os.c",
            hal = {"cmlib/device/hal/*.c", "cmlib/platform/common/cm_gpio.c"},
            device = {"cmlib/device/*.c", "cmlib/device/phy/*.c"},
            ["device/spi_flash"] = "cmlib/device/spi_flash/**.c",
            framework = "cmlib/framework/*.c",
            console = "cmlib/framework/console/*.c"
        }
        local modules = target:extraconf("rules", "cmlib.sources", "modules") or {"core"}
        for _, group in ipairs(modules) do
            assert(groups[group], "未知 cmlib 模块组: %s", group)
            for _, source in ipairs(table.wrap(groups[group])) do
                target:add("files", path.join(cmlib_root, source))
            end
            if group == "device/spi_flash" then
                target:add("includedirs", path.join(cmlib_root, "cmlib/device/spi_flash"))
            end
        end
        target:add("includedirs", path.join(cmlib_root, "include"), path.join(cmlib_root, "include/platform"))

        local backends = {
            os = {
                posix = "cmlib/platform/linux/port/cm_os_port.c",
                freertos = "cmlib/platform/freertos/cm_os_port.c",
                rtthread = "cmlib/platform/rtthread/cm_os_port.c"
            },
            cpu = {posix = "cmlib/platform/linux/port/cm_cpu_port.c"}
        }
        for _, kind in ipairs({"os", "cpu"}) do
            local backend = target:extraconf("rules", "cmlib.sources", kind)
            if backend then
                local source = backends[kind][backend]
                assert(source, "未知 cmlib %s 后端: %s", kind, backend)
                target:add("files", path.join(cmlib_root, source))
            end
        end

        for _, kind in ipairs({"adapters", "integrations"}) do
            local selected = target:extraconf("rules", "cmlib.sources", kind) or {}
            for _, group in ipairs(selected) do
                local supported = kind == "adapters" and group == "linux"
                    or kind == "integrations" and group == "console"
                assert(supported, "未知 cmlib %s 组: %s", kind, group)
                local directory = kind == "adapters" and path.join(cmlib_root, "cmlib/platform/linux")
                    or path.join(cmlib_root, "shell_tools")
                target:add("files", path.join(directory, "*.c"))
                target:add("includedirs", directory)
            end
        end
    end)
