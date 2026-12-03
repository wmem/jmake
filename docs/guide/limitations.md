# 支持环境与功能边界

Jmake 的功能入口见 [README](../../README.md)。本页帮助判断当前工程还需要哪些前提，以及已有构建、查询和测试结果能证明什么；精确参数在各模块参考中查询。

## 宿主、编译和路径

| 范围 | 当前约束 |
| --- | --- |
| Core 运行 | Node.js 24；当前 npm 包含本机编译的 Linux x86_64/glibc 原生 runner，未承诺其他宿主/架构可直接使用同一包 |
| C/C++ 与汇编 | 需要工程选定的 GCC 工具链和 Ninja；Core 不安装系统编译器。ARM 目标的 CPU、ABI、启动和链接参数须由工程配置 |
| 内核模块 | kernelDir 必须是匹配目标的已准备构建目录，包含配置、生成头与 Module.symvers；源码或仅 modules_prepare 不保证足够。Core 编译 .ko 不依赖 BusyBox/UML |
| CTest Kernel/Driver | 使用匹配的 UML 内核与 BusyBox，由插件的源码配置或已准备产物提供；不同于 Core 的本机 .ko 编译，见[CTest 接入](ctest.md) |
| 路径 | Ninja 文本路径拒绝 NUL、CR/LF、制表符和竖线；Kbuild、GCC 还有自身表示限制，见 [Linux](../reference/linux.md)和 [C/GCC/Clang](../reference/c.md) |
| 长参数 | 响应文件减少 Jmake 直接传参长度，但 GCC 自身启动子工具仍受操作系统限制，不提供无限长度保证 |

## 增量、生成和恢复

普通文件增量依赖文件元数据、显式命令、输入集合和声明的环境；默认不读取文件内容 hash。未声明的外部读取、保留元数据的任意改写，不能自动推断，应补正确的构建依赖或显式清理。

DTC 数据模块的依赖链不支持 top-level await，跨 Worker 返回的最终树必须可序列化。普通 import 不自动合并 default；显式 dtc_include 才合并，额外动态文件读取须列 inputs。模板语法和换行规则见 [DTC API](../reference/dtc.md)。

普通 Rule 的未确认输出组由下次受管入口恢复；preserveOnFailure 可保留上次已确认发布物。进程被杀不等于同步执行 finally，也不承诺整机掉电持久性。Core clean 按所有权删除构建产物，保留依赖源码、安装树、锁及未知文件；CTest 的工作目录和缓存由插件 clean 管理。

工程 `.jmake/project.lock` 用于进程互斥，运行期间不能删除或替换该文件及其父目录。新旧版本锁路径不同，切换前应结束旧进程；见[执行规范](../spec/execution.md)。

## 插件和验证结果

Firmware 的格式互通以提供的 Boot 参考和样本为范围，未提供的产品部署不能推定兼容。pyOCD FakeConnector、Console PTY、MCU Host 模型和 ARM 编译分别验证软件控制流或编译，不代表真实探针、串口或板卡操作已经通过；具体前提和未测项由各插件 README 说明。

配置、命令和输出正确仍需在目标环境验证。历史基准的工具版本、客体 release、性能数字和固定验收证据见[先前边界记录](../development/history/limitations-dev2.md)，这些固定记录不能替代当前工程的实际配置。
