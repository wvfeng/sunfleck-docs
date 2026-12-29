# 主题与 Dock 皮肤

Sunfleck 提供 Fluent 2、Material 3、Radix Themes、Apple Liquid Glass 和 Sunfleck Lite 五套主题，均支持浅色、深色及 Normal、Compact 密度。新应用默认使用 Sunfleck Lite 浅色、Normal 密度；独立 Dock 示例默认使用 Compact。

## 使用内置主题

- C：`ui_app_set_builtin_theme(app, UI_BUILTIN_MATERIAL_3, 1, 0)`，最后两个参数分别为深色、紧凑模式。
- C++：`app.setTheme(UI_BUILTIN_MATERIAL_3, true)`。
- C#：`app.SetTheme(BuiltinTheme.Material3, dark: true)`。

颜色、尺寸和形状可通过下面的主题描述继承及覆盖。普通控件使用现有主题机制，部件模板和绘制回调仅适用于 Dock。

Apple Liquid Glass 对窗口内已绘制背景进行模糊采样和半透明着色，叠加高光、边缘光及轻阴影。它不采样桌面、不调用 Apple 系统材质。软件、D3D11 与 GLES3 消费相同的抗锯齿绘制命令。

## 检查控件尺寸和状态

未指定 `Height` 时，部分控件在布局中会占满一行，图形仍保持主题的默认大小。显式指定高度后，`CheckBox`、`RadioButton`、`Switch`、`Slider`、`ProgressBar` 和 `Spinner` 随实际可用尺寸缩放。以 36 DIP 为基准行高，改为 72 DIP 可将复选框从 18 DIP 放大到 36 DIP。图形仍受可用宽度限制。文字大小由 `FontSize` 单独控制。

```xml
<Window xmlns="urn:sunfleck:v1" Width="540" Height="410">
  <StackPanel Spacing="8">
    <CheckBox Text="保存" IsChecked="true" Height="36"/>
    <CheckBox Text="部分同步" IsChecked="null" Height="72" IsEnabled="false"/>
    <Flex>
      <Switch Text="通知" IsChecked="true" Height="54"/>
      <Switch Text="通知" IsChecked="true" Height="54" IsEnabled="false"/>
    </Flex>
    <Slider Height="54" Minimum="10" Maximum="200" Value="85"/>
    <ProgressBar Height="54" Minimum="10" Maximum="200" Value="85"/>
  </StackPanel>
</Window>
```

切换明暗主题时，可对照右侧的禁用开关，观察轨道和手柄的颜色。滑块在五套主题中均有可见手柄，进度条只显示填充比例。默认箭头、清除叉和停靠区按钮随显示器 DPI 重绘。

`InfoBar` 默认跟随主题选择状态色。可用 `info.success`、`info.warning` 和 `info.error` 资源覆盖对应颜色。例如，在局部容器中设置成功提示的强调色。

```xml
<StackPanel>
  <StackPanel.Resources>
    <Resource Key="info.success" Value="#157755"/>
  </StackPanel.Resources>
  <InfoBar Severity="Success" Text="设置已保存"/>
</StackPanel>
```

## 标准样式与控件模板

桌面和 Web SDK 内置两套标准资源字典。把 `sunfleck:Standard` 或 `sunfleck:Standard.Dark` 加入页面资源即可使用。字典只提供显式样式，不会更改未指定样式的控件。内置主题仍负责窗口背景、字体度量和原生控件的绘制。深色页面请同时开启内置主题的深色模式。

```xml
<Window xmlns="urn:sunfleck:v1" Width="440" Height="260">
  <Window.Resources>
    <ResourceDictionary Source="sunfleck:Standard"/>
  </Window.Resources>
  <Border Style="{StaticResource SfCard}">
    <StackPanel Spacing="8">
      <TextBlock Style="{StaticResource SfHeading}" Text="项目设置"/>
      <ToggleButton Style="{StaticResource SfSwitch}" Value="true" Text="接收更新通知"/>
      <Border Style="{StaticResource SfSeparator}"/>
      <Button Style="{StaticResource SfAction}" Content="保存"/>
    </StackPanel>
  </Border>
</Window>
```

`fleckc` 可直接编译此页面，无需传入 `--resource`。SDK 中的 `share/sunfleck/standard/dictionaries` 和 `templates` 提供可阅读、复制的 Fleck 源码。运行时使用编译进库的版本，编辑安装目录中的副本不会改变应用。自定义模板请使用自己的命名空间注册。

### 样式目录

| 样式键 | 目标类型 | 用途 |
| --- | --- | --- |
| SfAction、SfQuietAction | Button | 主操作、次要操作。支持悬停、按下、聚焦和禁用反馈 |
| SfSwitch | ToggleButton | 布尔开关，使用 Value 和 Text，保留 ToggleButton 的交互语义 |
| SfCard | Border | 带内边距、描边和圆角的单子项容器 |
| SfSeparator | Border | 水平分隔线 |
| SfBadge、SfNotice | ContentControl | 短标签、行内提示。可使用 Content、子元素或 ContentTemplate |
| SfItemsFrame | ItemsControl | 保留 ItemsPresenter 和 ItemsPanel 的集合外框 |
| SfHeading、SfCaption | TextBlock | 标题、辅助文字 |
| SfListRow | ListItem | ListView、ComboBox 的项目容器 |
| SfGridRow | DataGridRow | DataGrid 数据行 |
| SfTreeRow | TreeItem | TreeView 节点 |
| SfTab | TabItem | TabView、NavigationView 标题 |
| SfTool | ContentPresenter | MenuBar、ToolBar 的工具容器 |

集合容器通过 `ItemContainerStyle="{StaticResource SfGridRow}"` 等属性引用样式。生成容器目前支持外观和触发器，行结构仍由对应宿主的项目模板或行模板控制。SfNotice 提供静态提示外观，关闭按钮、定时消失和通知行为需要由应用处理。

## 原生控件与标准样式的选用

1.1.0 中搜索输入和多行编辑已统一到 [TextBox](bindings.md)。下表列出了内置外观与标准样式的适用场景。

| 控件 | 当前用途与默认外观 | 选用建议 |
| --- | --- | --- |
| Switch | 用于即时生效的二值设置。滑块位置和轨道颜色同时指示开关，主题控制尺寸及交互反馈。 | SfSwitch 可让 ToggleButton 呈现开关外观，但两者的辅助功能角色有差异。 |
| TextBox | 空框显示 PlaceholderText。有内容且启用 IsClearButtonEnabled 时，右侧显示清除按钮。 | 搜索可用单行模式并绑定 Command。占位提示可以绑定到本地化资源对应的模型字段。 |
| Spinner | 八个圆点沿环形轨迹依次高亮，表示任务耗时未知。 | 建议使用 32 × 32 的区域。已知完成比例时用 ProgressBar，数字步进用 SpinBox。 |
| InfoBar | 以信息图标、圆角描边和主题色底纹提示当前区域的状态。 | 纯文字反馈可直接选用 InfoBar。需要强调色条或自定义内容时可使用 SfNotice。 |
| Separator | 以主题色绘制横线或竖线。默认在分隔方向占 8 个逻辑像素，其中线宽为 1。 | SfSeparator 适合仅需水平细线的布局，替换时需另行处理方向和留白。 |

以下为同一页面在浅色和深色主题下的渲染。提示区域上方是 InfoBar，下方是使用 SfNotice 的 ContentControl。Spinner 显示其中一帧。

| 浅色 | 深色 |
| --- | --- |
| ![浅色控件预览](controls-review-light.png) | ![深色控件预览](controls-review-dark.png) |

### 局部配色与模板继承

在合并字典后声明同名资源，可为这一作用域覆盖颜色。SfSurface 和 SfLine 控制表面及分隔线，SfInk 和 SfMuted 控制正文与辅助文字，SfAccent 和 SfOnAccent 控制强调背景与其上的文字，SfTint 和 SfAccentInk 控制浅强调背景和文字。成对调整前景色和背景色以保持对比度。

```xml
<Window xmlns="urn:sunfleck:v1" xmlns:std="urn:sunfleck:standard">
  <Window.Resources>
    <ResourceDictionary>
      <ResourceDictionary.MergedDictionaries>
        <ResourceDictionary Source="sunfleck:Standard"/>
      </ResourceDictionary.MergedDictionaries>
      <Resource Key="SfAccent" Value="#8A2044"/>
      <Style Key="SaveAction" TargetType="Button" BasedOn="{StaticResource SfAction}">
        <Setter Property="Height" Value="44"/>
      </Style>
      <Style Key="DismissAction" TargetType="Button" BasedOn="{StaticResource SfQuietAction}">
        <Setter Property="Template" Value="std:QuietAction"/>
      </Style>
    </ResourceDictionary>
  </Window.Resources>
  <StackPanel>
    <Button Style="{StaticResource SaveAction}" Content="保存"/>
    <Button Style="{StaticResource DismissAction}" Content="取消"/>
  </StackPanel>
</Window>
```

模板在 Style 所在的字典中解析命名空间。控件直接指定的 Template 优先于样式 Setter，当前样式的 Setter 优先于 BasedOn。Template 只能用于支持控件模板的类型，不能用触发器更换。官方模板命名空间为 `urn:sunfleck:standard`，包含 Action、QuietAction、Switch、Badge、Notice 和 ItemsFrame。

## 自定义主题入口

流程为：**选择基础主题 → 编写资源 → 按需添加模板或注册回调 → 加载并应用主题**。

`ui_app_load_theme` / `sunfleck::loadTheme` / `App.LoadTheme` 加载 UTF-8 Theme 文档或编译主题资源。`ui_app_apply_theme` 接收 `ui_theme_descriptor`（struct_size、version=1、base、dark、compact、skin 和资源片段）；C++ `applyTheme`、C# `ApplyTheme` 提供对应简便接口。资源片段包含 Resource 和 DockTemplate 元素，无 Theme 外层。所有字符串在调用内复制。

这两个入口继承基础主题的全部形状，只覆盖显式资源。原有 `ui_theme` ABI 和数组大小保持不变；旧 `ui_app_set_theme` 会恢复 Sunfleck Lite 形状并清除 Dock 扩展资源。调用 `ui_app_set_builtin_theme` 也会清除此前的扩展资源；需要保留自定义片段时应再次通过 applyTheme/ApplyTheme 应用。

主题切换更新主窗口、浮动窗口和自动隐藏浮层，尺寸变化触发重新布局，业务内容保留原状态。

### 1. 资源覆盖

从 [资源示例](https://github.com/wvfeng/sunfleck-themes/blob/v1.3.2/examples/resources/theme.fleck) 开始：

```xml
<Theme Version="1" Base="Material3" Dark="true" Compact="false">
  <Resource Key="primary" Value="#c9a778"/>
  <Resource Key="dock.title.background" Value="#302b26"/>
  <Resource Key="dock.tab_height" Value="32"/>
  <Resource Key="dock.radius" Value="6"/>
</Theme>
```

Base 支持 Fluent2、Material3、Radix、LiquidGlass、SunfleckLite，缺省 SunfleckLite。Version 缺省为 1。资源名区分大小写，颜色为 `#RRGGBB`。

| 资源 | 含义 |
|---|---|
| `background/panel/card/text/primary/on_primary/selected/control/focus/divider/scrim` | 现有全局颜色，Dock 自动继承 |
| `gap/control_height/window_padding/gallery_gap` | 现有逻辑尺寸 |
| `button_radius/input_radius/card_radius/popup_radius` | 显式覆盖基础主题圆角 |
| `corner_mode` | 所有支持圆角的控件的默认策略 |
| `card.child_corner_mode`、`popup.child_corner_mode` | Border 内单层 StackPanel 的子项策略，以及弹层和 ComboBox 下拉选项的策略 |
| `dock.<part>.background/foreground/border/active/hover/disabled` | Dock 部件颜色覆盖 |
| `dock.title_height/tab_height/splitter_width/rail_width` | 组标题、标签、分隔条和自动隐藏栏逻辑尺寸 |
| `dock.window_title_height` | 自绘窗口标题栏逻辑高度，绘制时至少为 28，缺省为 32 与 control_height 中较大值 |
| `dock.window_title.border` | Dock 主窗和浮窗的外边框颜色。Windows 11 将显式设置的 `#RRGGBB` 交给 DWM，高对比度模式下使用系统默认色 |
| `dock.floating_padding` | 浮窗内容外边距，默认 4 个逻辑像素，可设为 0–64；主窗口仍使用 `window_padding` |
| `dock.tab.accent` | 活动标签底部强调线，默认 primary |
| `dock.group.border` | 分组细边框，默认 divider |
| `dock.window_close.hover_foreground` | 窗口关闭按钮悬停时的图标颜色 |
| `dock.auto_hide_width/auto_hide_height` | 自动隐藏展开区尺寸 |
| `dock.radius` | Dock 部件圆角 |
| `custom.<name>` | 模板可引用的命名颜色 |

`<part>` 为 `title/tab/close/pin/float/splitter/indicator/preview/auto_hide/menu/menu_item/window_title/window_minimize/window_maximize/window_close`。常用默认映射如下：

| 部件 | 默认映射与形状 |
|---|---|
| 组标题、窗口标题 | panel 背景、text 文字 |
| 标签 | 活动为 selected，其他为 control；divider 边框和 2 逻辑像素 primary 活动强调线 |
| 标签、分组外轮廓 | 继承 input_radius，上限 8；dock.radius 可覆盖 |
| 组内操作按钮 | 静止沿用下方底色，悬停底板内缩；显式 background 可覆盖 |
| 预览、指示器 | primary 预览及图形，card 指示器底色 |
| 分隔条 | panel 底色、divider 中线，交互时用 primary |
| 窗口外框 | Windows 11 原生外框跟随系统。自绘外框在激活时使用 primary，失焦时使用 divider |
| 窗口关闭按钮 | 悬停时背景为红色 |

标签文字预留关闭按钮空间。边界裁剪、自动隐藏文字方向及窗口行为由框架管理，见 [Dock](docking.md#窗口与交互)。

### 嵌套圆角

五套内置主题默认保留固定圆角。可以只为一张卡片启用自适应，其他区域仍使用原有样式。

```xml
<Window xmlns="urn:sunfleck:v1" CornerMode="Fixed">
  <StackPanel>
    <Border CornerRadius="16" Padding="4">
      <StackPanel Spacing="4" ChildCornerMode="Adaptive">
        <TextBox Text="名称"/>
        <TextBox CornerMode="Fixed" Text="使用主题半径"/>
        <Button CornerRadius="0" Content="直角按钮"/>
      </StackPanel>
    </Border>
  </StackPanel>
</Window>
```

当 `StackPanel` 直接放在 `Border` 内，且面板没有布局或渲染变换时，在面板上显式设置 `ChildCornerMode="Adaptive"` 或 `"Concentric"`，其直接子项就会使用外框的几何信息。额外嵌套的面板不会透传该设置。在 96 DPI 下，第一行左右及顶部距外框均为 4，两个上角半径为 12。下角远离外框，保留主题半径。显式 `CornerRadius` 接受单值或按左上、右上、右下、左下排列的四个值，每项为 0 到 4096 的逻辑像素。清除属性会恢复较低优先级的设置。计算结果只用于绘制，不写回属性，不改变测量、布局和命中测试。

解析顺序从高到低为有效的 `CornerRadius` 属性值（包括样式、绑定和动画）、控件 `CornerMode`、直接父容器 `ChildCornerMode`、`Window.CornerMode`、应用设置、主题的卡片或弹层子项策略、主题 `corner_mode`，最后回退到 `Fixed`。在任一策略层使用 `Inherit` 可继续查找下一层。切换主题不会重置应用设置。

| 策略 | 行为 |
|---|---|
| `Inherit` | 继续查找策略，默认值 |
| `Fixed` | 使用组件独立半径 B |
| `Concentric` | 使用 max(0, R − d) |
| `Adaptive` | d ≤ 0.5R 时取 R − d，至 1.25R 保持 0.5R，之后线性过渡，d ≥ 2R 时恢复 B |

R 为父级该角的有效半径，d 为父子外缘沿直边的距离，已包含内描边。四角分别计算。两侧距离相差至多一个设备像素时取平均值，负距离、差异更大、父角为直角或子项带变换时保留独立半径。常规组件半径限制为短边的一半，显式 Border 四角延续按边长等比缩放的规则。胶囊按钮保留造型，仍可显式指定半径。

`Border`、有内容的 `Button`、弹层和 ComboBox 的下拉外框可提供父级几何。布局容器可以指定直接子项策略。当主题将 `card.child_corner_mode` 设为非 `Inherit` 值时，直接包裹 `StackPanel` 的 `Border` 会使用主题 `card_radius` 作为默认半径，显式 `CornerRadius` 仍优先。面板存在布局或渲染变换时，子项不使用外框几何。弹层按实际留白匹配各角，末项下方留白较大时下角保持原值。ComboBox 的 `CornerRadius` 仅控制输入区域，下拉外框使用主题 `popup_radius`。独立弹层用自身的 `CornerRadius`。输入框等控件启用 `Concentric` 或 `Adaptive` 时，键盘焦点内框会扣除焦点环宽度。

`CornerRadius` 和 `CornerMode` 支持 Border、Button、ToggleButton、TextBox、PasswordBox、ComboBox、ListItem、TabItem、TreeItem、Popup、Dialog、ContextMenu、Tooltip。Dock 装饰继续由 `dock.radius` 控制。

要在主题中只对卡片和弹层启用策略，可使用下列资源。

```xml
<Theme Version="1" Base="SunfleckLite">
  <Resource Key="corner_mode" Value="Fixed"/>
  <Resource Key="card.child_corner_mode" Value="Adaptive"/>
  <Resource Key="popup.child_corner_mode" Value="Adaptive"/>
</Theme>
```

| 接口 | 应用设置 | 单角纯计算函数 |
|---|---|---|
| C | `ui_app_set_corner_mode(app, UI_CORNER_FIXED)`、`ui_app_get_corner_mode(app, &mode)` | `ui_resolve_corner_radius(R, B, d, mode)` |
| C++ | `app.setCornerMode(UI_CORNER_FIXED)`、`app.cornerMode()` | `sunfleck::resolve_corner_radius(R, B, d, mode)` |
| C# | `app.CornerMode = CornerMode.Fixed` | `App.ResolveCornerRadius(R, B, d, mode)` |

纯函数只计算一个角，调用方自行限制组件尺寸。调试时可在 VS Code 或 Visual Studio 属性检查器中查看 `CornerRadius` 的 `effectiveValue`、`themeRadius`、`cornerMode`、`policySource`，以及适用时的 `parentRadius` 和 `edgeDistances`。半径值从左上角起顺时针排列，边距按左、上、右、下排列。未设置时原始属性为四个 0，可用 `valueSource` 区分未设置和显式直角。

### 2. Fleck 部件模板

参考 [模板示例](https://github.com/wvfeng/sunfleck-themes/blob/v1.3.2/examples/templates/theme.fleck)。模板仅作用于 Dock 装饰，不创建业务 Node：

```xml
<DockTemplate Part="Title">
  <Stack Role="Drag" Background="{Background}" Padding="2">
    <Text Text="{Icon}" Width="24"/>
    <Text Text="{Title}" Foreground="{Foreground}"/>
    <Button Role="Menu" Text="v" Width="28"/>
    <Button Role="Close" Text="X" Width="28"/>
  </Stack>
</DockTemplate>
```

Part 支持 Title、Tab、Close、Pin、Float、Splitter、Indicator、Preview、AutoHide、Menu、MenuItem、WindowTitle、WindowMinimize、WindowMaximize、WindowClose。State 可为 Normal、Active、Hover、Pressed、Disabled，并可用 `|` 组合；匹配当前状态且包含最多状态位的模板优先。Disabled 用于能力或类型限制导致的不可停靠预览与指示器。能力不允许的操作按钮自动从模板布局中排除；文档不显示 Pin。MenuItem 的 `{Title}` 为当前菜单项的操作名称。

模板元素为 Fill、Border、Text、Button、Stack。可用属性：Background、Foreground、Text、Role、Orientation、Radius、Thickness、Width、Height、Padding。Stack 缺省水平，指定尺寸的子项固定占位，其余平分剩余空间；其他元素的子项在内部区域叠放。Padding 缩进子元素区域，需要文字内边距时将 Text 包在带 Padding 的容器内。Border 的线条颜色来自 Foreground。

`{Title}`、`{Id}`、`{Icon}` 为文字上下文；`{Background}`、`{Foreground}`、`{Border}` 为当前部件颜色，也可引用全局或 custom 颜色。AutoHide 的 Text 与绘制回调中的 ui_draw_text 自动采用边栏文字方向，左右均从上到下阅读，皮肤无需手动旋转；部件边界与命中坐标仍为窗口像素。

Role=Drag 标记拖拽区域，Button Role 为 Menu、Close、Pin 或 Float。框架负责捕获、目标判断、能力限制和操作，模板布局决定部件命中区域。Title 模板包含操作按钮时不追加默认组按钮与标签关闭按钮；Tab 模板包含按钮时不追加该标签的默认关闭按钮。绘制裁剪在当前部件内。

WindowTitle 和三个 Window 控制部件的模板用于绘制；窗口按钮的位置、命中区域、拖动和缩放始终由框架管理，不通过模板 Button Role 重排窗口控制。WindowTitle 的 `{Title}` 为窗口标题。窗口部件沿用回调 → 模板 → 内置绘制的回退顺序，使用同一 CPU/GPU 路径。

### 3. 代码绘制回调

[C/C++ 示例](https://github.com/wvfeng/sunfleck-themes/blob/v1.3.2/examples/callback/accent_tabs.h) 和 [C# 示例](https://github.com/wvfeng/sunfleck-themes/blob/v1.3.2/examples/callback/AccentTabs.cs) 注册 AccentTabs，再加载 [引用回调的主题](https://github.com/wvfeng/sunfleck-themes/blob/v1.3.2/examples/callback/theme.fleck)：

```c
ui_app_register_dock_skin(app, "AccentTabs", accent_tabs, NULL);
/* 读取 theme.fleck 为内存缓冲区后： */
ui_app_load_theme(app, text, length, &diagnostic);
```

```csharp
AccentTabs.Register(app);
app.LoadTheme(File.ReadAllText("theme.fleck"));
```

回调接收部件、窗口像素边界、DPI、标题、ID、图标、状态、能力与解析后的颜色。图标是可选 UTF-8 字形或皮肤识别的名称；回调可按名称绘制自己的图像。`DrawContext` 提供 Fill、Stroke、Text、Image、PushClip、PopClip，全部进入现有 CPU/GPU 命令路径，不暴露原生绘图句柄。

坐标均为**当前窗口像素**；资源尺寸使用逻辑像素，可按 dpi/96 缩放。Image 为同步复制的 RGBA 像素。框架保护部件裁剪边界，用户只能弹出自己 Push 的裁剪。上下文仅在回调期间有效，禁止保留或跨线程使用，绘制期间禁止修改 App/Dock。C# 会检查上下文失效和线程。

每个部件依次尝试具名回调、匹配的模板、内置绘制。回调返回 0/false 表示未处理，该次绘制命令丢弃并继续回退；返回非零/true 完成处理。回调只改变绘制，框架仍维护命中和操作。名称必须显式注册；加载引用未知皮肤的主题失败并保留当前主题，不自动加载 DLL。

### 编译主题

将桌面 SDK 的 `bin` 目录加入 PATH，在 Sunfleck Themes 仓库根目录执行以下命令。

```powershell
fleckc --format binary examples/templates/theme.fleck theme.flkb
fleckc --format c --symbol load_theme examples/templates/theme.fleck theme.c
fleckc --format cpp --symbol load_theme examples/templates/theme.fleck theme.hpp
```

生成的 C 函数或 C++ inline 函数签名均为 `ui_result load_theme(ui_app*, ui_fleck_diagnostic*)`；C++ 封装应用可传入 `app.nativeHandle()`。编译主题使用 `FLKTH` v1 包装，由主题 API 加载；页面资源统一使用 `FLECK` v16；旧版本的迁移要求见 [布局属性](layout-properties.md)，两类资源分别使用对应加载入口。



## 自定义控件的布局模板

`ControlTemplate` 是独立 Fleck 文档，负责自定义 `Control` 的视觉节点组合。它与主题中的绘制模板分别处理布局和外观：模板中的 Button、Slider 等节点继续使用当前主题。类型注册指定默认模板，调用处使用 `Template="controls:CompactRatingTemplate"` 替换；`TemplateBinding` 单向读取控件属性，双向编辑使用 `RelativeSource=TemplatedParent`。示例与契约见 [Fleck 组件](fleck-components.md#模板)。首版没有模板触发器和 ContentPresenter。
