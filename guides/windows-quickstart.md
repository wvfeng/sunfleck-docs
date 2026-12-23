# Windows 上使用 VS Code 调试 Sunfleck

从 [示例仓库](https://github.com/wvfeng/sunfleck-samples/blob/v1.2.0/README.md) 选择 C、C++ 或 C# 项目。安装 Sunfleck 扩展和 .NET 10 运行时。C、C++ 调试需要 Microsoft C/C++ 扩展及 MSVC、Windows SDK、CMake。C# 开发需要 .NET 10 SDK 和 Microsoft C# 扩展。

## 启动 C# 计数器

工作区应包含同级的 `devtools`、`samples` 和 `sdk/local/windows-x64`。在工作区根目录用 PowerShell 7 执行以下命令。首次以扩展开发模式启动还需要 Node.js 和 npm。

```powershell
pwsh -NoProfile -File ./devtools/tools/development/windows-dev.ps1 -Action Open
```

脚本构建共享服务与计数器，打开 `Sunfleck.Windows.code-workspace` 和 `samples/counter/csharp/fleck/counter.fleck`。选择「Sunfleck: 调试 C#（Fleck 保存即更新）」并按 F5。修改页面文字或布局后保存，应用会刷新当前窗口。调试器停在断点时，继续运行后才会处理更新。

## 打开对象树与定位元素

在受信任的工作区中，使用配套 SDK 重新构建 C、C++ 或 C# 应用，按 F5 调试。扩展自动发现目标，无需指定 Pipe。普通启动默认关闭检查器。

在资源管理器中展开 **Sunfleck 对象树**。存在多个调试目标时，执行 **Sunfleck: 连接调试应用** 选择目标。单击节点查看属性，点击定位图标跳转源码，使用拾取功能可从窗口反查控件。连接异常时，在“输出”面板查看 Sunfleck 通道。更多细节见 [开发工具接入](devtools.md#绑定诊断与快照)。

## 运行和热重载

结束 F5 调试后，从工作区根目录选择下列命令之一。两种方式都支持自动连接。

```powershell
# 监听页面保存
pwsh -NoProfile -File ./devtools/tools/development/windows-dev.ps1 -Action Run

# 同时监听 Fleck 和 C# 代码
pwsh -NoProfile -File ./devtools/tools/development/windows-dev.ps1 -Action Watch
```

Watch 使用嵌入式调试符号。兼容的 C# 方法体更新可在原进程生效，其他改动按终端提示重启。修改语言服务后可用 `-Action Prepare` 重新构建。

## 独立 Demos

部分回归脚本使用外部 Demos 目录下的 `c`、`cpp` 和 `csharp` 项目。只有运行这些专项测试时才需要准备它们。将脚本的 `-DemoRoot` 指向实际目录，具体步骤见 [三语言项目 F12](https://github.com/wvfeng/sunfleck-devtools/blob/v1.2.0/tests/development/README.md#三语言项目-f12)。
