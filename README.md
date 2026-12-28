# Sunfleck Docs 1.3.2

[Core 1.3.2](https://github.com/wvfeng/sunfleck-core/releases/tag/v1.3.2) 修正了 [Expander 折叠面板](site/content/components/layout/Expander.fleck) 的箭头方向。收起时箭头指向标题，展开时指向正文。文档站可切换四种展开方向。

[从 1.3.1 升级](https://github.com/wvfeng/sunfleck-core/blob/v1.3.2/docs/sdk-migration.md#从-131-升级到-132) 时，可继续使用已有的 Fleck v16 资源。构建文档站请使用同版本的桌面 SDK、Wasm SDK 和 `fleckc`。

从 1.3.0 升级时，请检查 C++ 与 C# 的控件基类调整和 C# 的 `CommandParameter` 返回类型变化。详见[升级说明](https://github.com/wvfeng/sunfleck-core/blob/v1.3.2/docs/sdk-migration.md#从-130-升级到-131)。

文档站可直接预览[复选框三态和尺寸](site/content/components/input/CheckBox.fleck)，调整[滑块范围与步长](site/content/components/input/Slider.fleck)，并在 API 面板查看属性所属的基类。更多示例见[控件参考](guides/fleck-components.md)和[主题与尺寸](guides/themes.md)。

从 1.2.x 升级时，另请留意 1.3.0 对按钮默认对齐和自然宽度的调整。Flex 仍按权重分配剩余空间。参见[命令与布局迁移说明](https://github.com/wvfeng/sunfleck-core/blob/v1.3.2/docs/sdk-migration.md#从-12x-升级到-130)和 [CommandBar 示例](site/content/components/navigation/CommandBar.fleck)。

[C++ MVVM 使用指南](guides/cpp-mvvm.md)从可编译的计数器开始，介绍计算属性、强类型命令、异步状态、增量视图、自动验证和编译诊断。

从[强类型绑定入门](guides/mvvm.md)开始，运行 [C++](site/tutorials/cpp-fleck) 或 [C#](site/tutorials/csharp-fleck) 计数器，再试用[服务编辑器](https://github.com/wvfeng/sunfleck-samples/tree/v1.3.2/toolkit)。[绑定参考](guides/bindings.md)覆盖模型作用域、命令参数、选择、集合视图、验证、生成诊断、安全重命名和 Native AOT。

[1.1.0 迁移表](guides/fleck-components.md#110-组件迁移)、[使用指南](guides)与 [Wasm 文档站](site/README.md)。站点使用匹配的 Wasm SDK 与桌面 `fleckc`，输出可部署到静态站点。SDK 下载地址由 [sdk-links.json](site/sdk-links.json) 管理。


## VS Code 调试

打开 docs 文件夹或 Sunfleck 多根工作区，在“运行和调试”中选择 `Sunfleck Docs: 在 Edge 调试` 后按 F5。构建任务会自动配置并构建 `vs2026-debug` 预设。扩展随后启动 SDK 本机预览并连接对象树，预览端口由系统分配。选中「拾取运行时对象」后，在 Edge 中点击元素即可展开并选中对应的树节点，按 Esc 取消拾取。

## Visual Studio 验收

在 Visual Studio 中用「打开文件夹」打开文档站的 site 目录，选择 `vs2026-debug` 并构建 `documentation` 目标。打开 Fleck 文件，在右侧的检查器中选择「启动 Sunfleck Web 调试」。扩展会打开本机预览页面并连接对象树。 [shell.fleck](site/shell.fleck)

文档站使用 Ninja 和 Emscripten 3.1.56。预设从工作区的 `sdk/local/emsdk` 读取已激活的 Emscripten，从 `sdk/local/bin` 查找 Ninja，并使用 `sdk/local/web-wasm32` 与 `sdk/local/windows-x64` 中配套的 SDK 和 fleckc。字体设置见[文档站字体](site/assets/fonts/README.md)。
