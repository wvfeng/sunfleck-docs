# Sunfleck Docs

## 1.3.5 导览

下列示例使用 [Core SDK 1.3.5](https://github.com/wvfeng/sunfleck-core/releases/tag/v1.3.5)。[从 1.3.4 升级](https://github.com/wvfeng/sunfleck-core/blob/v1.3.5/docs/sdk-migration.md#从-134-升级到-135) 时，请成套更新运行库、头文件、托管程序集和 `fleckc`。

| 使用场景 | 阅读入口 |
|---|---|
| 控件扩展与绑定 | [自定义属性、路由事件与动态子节点](https://github.com/wvfeng/sunfleck-core/blob/v1.3.5/docs/dynamic-controls.md)、[反向绑定](guides/bindings.md#反向绑定与多字段编辑) |
| 项容器与模板 | [ComboBoxItem](site/content/components/input/ComboBoxItem.fleck)、[ListViewItem](site/content/components/data/ListViewItem.fleck)、[TreeViewItem](site/content/components/data/TreeViewItem.fleck) |
| 表单优先级、分组校验和保存 | [PriorityBinding](guides/bindings.md#prioritybinding)、[BindingGroup](guides/bindings.md#bindinggroup)、[检查器](guides/devtools.md#检查优先级绑定与待提交值) |
| 金额、日期和可编辑选择 | [NumericBox](guides/bindings.md#numericbox-十进制编辑)、[日期输入](guides/bindings.md#日期输入与确认)、[示例操作](guides/development-samples.md) |
| 列表与数据表格 | [当前项](guides/bindings.md#集合的当前项)、[单元格提交](guides/bindings.md#单元格提交与取消)、[虚拟定位](guides/bindings.md#定位尚未生成的单元格) |
| 跨平台交互 | [桌面示例](guides/development-samples.md#桌面交互)、[Web 接入](guides/web-api-support.md#134-新增能力) |

## 已发布版本

**发布顺序**　推送 Docs 或 DevTools 的源码和标签前，先确认所依赖的 Core 已完成 `Publish SDK` 构建，且所需发布包可以下载。各仓库可独立升版，详见[跨仓库发布顺序](https://github.com/wvfeng/sunfleck-core/blob/v1.3.5/docs/distribution.md#跨仓库发布顺序)。

[Core 1.3.3](https://github.com/wvfeng/sunfleck-core/releases/tag/v1.3.3) 在 Windows 11 上使用系统原生外框，保留 [Dock 主窗和浮窗](guides/docking.md#窗口与交互) 的自绘标题栏。需要指定边框颜色时，可在[主题](guides/themes.md)中设置 `dock.window_title.border`。

[从 1.3.2 升级](https://github.com/wvfeng/sunfleck-core/blob/v1.3.5/docs/sdk-migration.md#从-132-升级到-133) 时，可继续使用已有的 Fleck v16 资源。本文档站使用 Core 1.3.5 的桌面 SDK、Wasm SDK 和 `fleckc`。

1.3.2 修正了 [Expander 折叠面板](site/content/components/layout/Expander.fleck) 的箭头方向。收起时箭头指向标题，展开时指向正文。文档站可切换四种展开方向。

从 1.3.0 升级时，请检查 C++ 与 C# 的控件基类调整和 C# 的 `CommandParameter` 返回类型变化。详见[升级说明](https://github.com/wvfeng/sunfleck-core/blob/v1.3.5/docs/sdk-migration.md#从-130-升级到-131)。

文档站新增 [NumericBox](site/content/components/input/NumericBox.fleck)、[EditableChoice](site/content/components/input/EditableChoice.fleck)、[DatePicker](site/content/components/input/DatePicker.fleck) 和 [Calendar](site/content/components/input/Calendar.fleck) 独立交互页。还可预览[复选框三态和尺寸](site/content/components/input/CheckBox.fleck)，调整[滑块范围与步长](site/content/components/input/Slider.fleck)，并在 API 面板查看属性所属的基类。更多示例见[控件参考](guides/fleck-components.md)和[主题与尺寸](guides/themes.md)。

从 1.2.x 升级时，另请留意 1.3.0 对按钮默认对齐和自然宽度的调整。Flex 仍按权重分配剩余空间。参见[命令与布局迁移说明](https://github.com/wvfeng/sunfleck-core/blob/v1.3.5/docs/sdk-migration.md#从-12x-升级到-130)和 [CommandBar 示例](site/content/components/navigation/CommandBar.fleck)。

[C++ MVVM 使用指南](guides/cpp-mvvm.md)从可编译的计数器开始，介绍计算属性、强类型命令、异步状态、增量视图、自动验证和编译诊断。

从[强类型绑定入门](guides/mvvm.md)开始，运行 [C++](site/tutorials/cpp-fleck) 或 [C#](site/tutorials/csharp-fleck) 计数器，再试用[服务编辑器](https://github.com/wvfeng/sunfleck-samples/tree/v1.3.4/toolkit)。[绑定参考](guides/bindings.md)覆盖模型作用域、命令参数、选择、集合视图、验证、生成诊断、安全重命名和 Native AOT。

[1.1.0 迁移表](guides/fleck-components.md#110-组件迁移)、[使用指南](guides)与 [Wasm 文档站](site/README.md)。站点使用匹配的 Wasm SDK 与桌面 `fleckc`，输出可部署到静态站点。SDK 下载地址由 [sdk-links.json](site/sdk-links.json) 管理。


## VS Code 调试

打开 docs 文件夹或 Sunfleck 多根工作区，在“运行和调试”中选择 `Sunfleck Docs: 在 Edge 调试` 后按 F5。构建任务会自动配置并构建 `vs2026-debug` 预设。扩展随后启动 SDK 本机预览并连接对象树，预览端口由系统分配。选中「拾取运行时对象」后，在 Edge 中点击元素即可展开并选中对应的树节点，按 Esc 取消拾取。

## Visual Studio 验收

在 Visual Studio 中用「打开文件夹」打开文档站的 site 目录，选择 `vs2026-debug` 并构建 `documentation` 目标。打开 Fleck 文件，在右侧的检查器中选择「启动 Sunfleck Web 调试」。扩展会打开本机预览页面并连接对象树。 [shell.fleck](site/shell.fleck)

文档站使用 Ninja 和 Emscripten 3.1.56。预设从工作区的 `sdk/local/emsdk` 读取已激活的 Emscripten，从 `sdk/local/bin` 查找 Ninja，并使用 `sdk/local/web-wasm32` 与 `sdk/local/windows-x64` 中配套的 SDK 和 fleckc。字体设置见[文档站字体](site/assets/fonts/README.md)。
