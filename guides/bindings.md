# 属性绑定与变更通知

本文适用于 Core 1.3.5。第一次使用请先看[强类型绑定入门](mvvm.md)，其中的 C++ 和 C# 工程可以直接构建。

Width、Height、MinWidth/MaxWidth、MinHeight/MaxHeight、Margin、HorizontalAlignment、VerticalAlignment 支持 OneWay/OneTime，默认 OneWay。尺寸使用整数，外边距和对齐使用字符串；具体范围、Auto 和模板绑定见 [通用布局属性](layout-properties.md)。

Fleck 在目标属性上声明 `{Binding ...}`，C、C++、C# 共用原生属性绑定引擎。一个节点可以有多个绑定，一个源也可以驱动多个节点。本文描述当前实现的子集；它不要求 WPF 运行时。

## 语法与目标属性

```xml
<Button Content="{Binding ButtonText}"
        IsEnabled="{Binding CanIncrement}"
        Command="{Binding Increment}"/>
<TextBlock Text="{Binding Count, StringFormat='Count: {0}'}"/>
<TextBox Text="{Binding Path=Name, Mode=TwoWay, UpdateSourceTrigger=LostFocus}"/>
<Slider Value="{Binding Volume}"/>
```

| 配置 | 规则 |
|---|---|
| Path | 区分大小写，支持中文属性名和点分路径。C# 支持用 `.` 读取当前对象，反射模式还支持 `Rows[0].Name` 和 `Lookup[city]` |
| Mode | Default、OneWay、OneTime、TwoWay、OneWayToSource。默认值由目标属性决定 |
| UpdateSourceTrigger | 默认 PropertyChanged。LostFocus 在失焦时提交，Explicit 等待调用 `UpdateSource()` |
| StringFormat | 单向文本显示支持一个 `{0}`，C# 属性还可使用 `{0:N2}` 等复合格式 |
| FallbackValue | 中间对象为 null 或索引暂不可用时显示的目标值 |
| TargetNullValue | 叶属性读取成功但值为 null 时显示的目标值，空字符串保持原样 |

字符串选项可用单引号或双引号包围，内部的逗号不分隔选项；反斜杠转义下一个字符。XML 引号还需遵守 XML 实体规则。文本以 `{}` 开头表示后续按字面量处理，例如 `Content="{}{Binding Name}"` 显示 `{Binding Name}`。

| 目标 | 源类型 | 默认模式 |
|---|---|---|
| Button.Content | 字符串、布尔、整数和浮点数可转为显示文本。Fleck 还可绑定模型对象并通过内容模板呈现 | OneWay |
| 支持文字的控件 Text | 字符串、布尔、整数、浮点数和十进制数可双向编辑。C# 还支持下文的 CLR 文本转换 | 编辑器 TwoWay，其余 OneWay |
| [NumericBox.Value](#numericbox-十进制编辑) | 可写的十进制属性。使用可空属性时配合 `Nullable="true"` | TwoWay |
| IsEnabled | 布尔；父容器禁用会同时阻止子控件交互 | OneWay |
| Slider.Value | 上下限内的有限数值，允许小数和负数。默认范围为 0 到 100 | TwoWay |
| SpinBox.Value | 上下限内的整数 | TwoWay |
| ProgressBar.Value | 范围内的整数，默认范围为 0 到 100 | OneWay |
| Slider 的 Minimum、Maximum 和 SmallChange | 浮点数，步长必须为正 | OneWay |
| SpinBox、ProgressBar 的 Minimum 和 Maximum | 非负整数，最大 2147483647 | OneWay |
| SpinBox.SmallChange | 每次小幅调整的正整数步长 | OneWay |
| SplitView.Value | 分隔位置，0 到 100 | TwoWay |
| CheckBox、ToggleButton 的 IsChecked | 布尔属性或可空布尔属性。null 代表半选 | TwoWay |
| CheckBox、ToggleButton 的 Value | 0 未选中，1 选中，2 半选。普通布尔字段只写回 false 或 true | TwoWay |
| RadioButton、Switch 的 IsChecked | 布尔状态，原有 Value 也可使用 0 或 1 | TwoWay |
| TreeItem.IsExpanded | 是否展开子节点 | TwoWay |
| ComboBox、ListView、TabView、NavigationView 的 SelectedIndex | 从 0 开始的有效索引 | TwoWay |
| ComboBox、ListView、TabView、NavigationView 的 SelectedItem | 选中项的模型或 C# 标量值 | TwoWay |
| 可交互控件 Command | 标准 ICommand、C++ 成员函数或同一 App 的 Command | OneWay |
| CommandParameter | 传入命令的值或对象 | OneWay |
| DataGrid.SelectedItem | 外层模型中的单选行或 C# 标量值 | TwoWay |
| SelectedValue | C# 单选控件和 DataGrid 用 `SelectedValuePath` 指定的行属性值 | TwoWay |
| DataGrid.SelectedItems | 外层模型的可修改选择集合 | TwoWay |

选择属性和 `Value` 的关系取决于具体控件。复选框、切换按钮、单选框、开关使用 `IsChecked`，列表和页签等容器使用 `SelectedIndex`，树节点使用 `IsExpanded`。这些名称都与各自控件的 `Value` 共享状态，不要在同一元素上重复声明。

```xml
<StackPanel>
  <RadioButton Text="按名称" IsChecked="{Binding SortByName}"/>
  <RadioButton Text="按日期" IsChecked="{Binding SortByDate}"/>
  <Switch Text="自动保存" IsChecked="{Binding AutoSave}"/>
  <CheckBox Text="同步文件夹" IsThreeState="true" IsChecked="{Binding SyncState}"/>
  <ComboBox SelectedIndex="{Binding ModeIndex}">
    <ListItem Text="标准"/>
    <ListItem Text="紧凑"/>
  </ComboBox>
  <Slider Minimum="10" Maximum="200" SmallChange="5" Value="{Binding Volume}"/>
  <ProgressBar Minimum="0" Maximum="{Binding Total}" Value="{Binding Completed}"/>
</StackPanel>
```

同组单选项放在同一个父容器。用户从名称改选日期时，`SortByName` 写回 `false`，`SortByDate` 写回 `true`。若应用直接更改模型，请先使组内字段互斥，再通知变更。单向绑定只从模型读取，不会修改来源。C# 中 `SyncState` 可以是 `bool?`，也可以改用 `Value` 绑定 0、1、2 三个整数。

`Value` 沿用控件已有的整数精度，不会静默截断浮点数。C# 的 `Button.Content` 属性用于读写字符串。在 Fleck 中绑定模型对象时，可用 `Button.ContentTemplate` 呈现对象字段。TwoWay 需要可写源属性。只读属性可显式指定 OneWay。命令的执行方式与绑定方向独立，C++ 生成页面可保留 `CommandMode="Async"`。

OneWay 已支持“模型变更 → 控件更新”，无需 TwoWay。TwoWay 在此基础上增加“用户编辑控件 → 写回模型”，适用于可编辑的 Text/Value 和支持写回的选择属性；Button.Content、TextBlock.Text 等显示属性不支持 TwoWay。例如按钮文案应写 `Content="{Binding buttonText, Mode=OneWay}"`，也可省略 Mode。可编辑文本使用 `TextBox.Text="{Binding name, Mode=TwoWay}"`，C++ 可直接使用 `sunfleck::ObservableProperty<std::string> name`。

1.1.0 已移除 `SearchBox`。将原有的 Id、Text 绑定和 Command 迁移到单行 `TextBox`，并按需启用提示和清除按钮。旧的 Fleck 二进制资源需要重新编译。

```xml
<TextBox Id="query" PlaceholderText="搜索文件" IsClearButtonEnabled="true"
         Text="{Binding Query, Mode=TwoWay, UpdateSourceTrigger=PropertyChanged}"
         Command="{Binding Search}"/>
```

`PlaceholderText` 默认为空字符串，提示文字不会写入 Text。清除按钮默认关闭，启用后在有内容且空间足够时显示。点击清除会保留输入焦点，遵循 Text 的更新时机，不触发提交命令。两项属性均支持数据绑定和样式。C 使用 `ui_node_set_placeholder_text` 和 `ui_node_set_is_clear_button_enabled`，C++ 使用 `setPlaceholderText` 和 `setIsClearButtonEnabled`，C# 强类型属性与 Fleck 同名。

多行输入统一使用 `<TextBox AcceptsReturn="true" TextWrapping="Wrap"/>`。AcceptsReturn 默认关闭，TextWrapping 只控制排版。若现有内容包含换行，关闭 AcceptsReturn 会失败并保留原文。与单行编辑器共享同一模型字段或文本源时，多行编辑器也不能写入换行。

从 1.0.x 迁移时，将 `TextArea` 改为 `TextBox` 并先设置 AcceptsReturn，再写入多行文本。C 使用 `ui_node_set_accepts_return(editor, 1)`，C++ 使用 `editor.setAcceptsReturn(true)`，C# 强类型 TextBox 使用 `editor.AcceptsReturn = true`，通用 Node 使用 `editor.SetProperty(PropertyTarget.AcceptsReturn, true)`。请重新编译原来的 Fleck 二进制资源。

相同源可使用不同 StringFormat；同一目标属性不能重复声明。Button.Text 与 Button.Content 指向同一内部属性。对节点调用普通 setter 会解除该属性的绑定，其他属性绑定保留；修改源属性才能持续驱动 UI。ClearBinding 解除绑定并保留当前值，UpdateSource 可立即提交等待 LostFocus 或 Explicit 的输入。

### NumericBox 十进制编辑

`TextBox.Text` 可直接绑定十进制数。需要限制取值范围、精确步进或固定显示小数位数时，使用 `NumericBox`。它沿用单行文本框的输入和验证机制，Fleck 中的 `Value` 与底层 `Text` 使用同一个绑定槽位。

```xml
<NumericBox Id="reading" Minimum="-10" Maximum="10" Step="0.1"
            Nullable="true" DecimalSeparator="," DisplayDigits="2"
            Value="{Binding Reading, Mode=TwoWay, UpdateSourceTrigger=Explicit}"/>
```

假设 `Reading` 是可写的 `decimal?`，初值为 `0.125m`。上例失焦时显示 `0,12`，聚焦后显示 `0,125`。按 ↑ 后草稿变为 `0,225`，按 Esc 会恢复原值。`Explicit` 模式下单纯失焦不会写回，按 Enter 或调用 `TryCommit()` 才提交。使用其他更新时机时，已经写回模型的值会保留。

```csharp
var box = new NumericBox(app.FindFleckNode("reading"));
box.Edit("1,2345");
if (box.TryCommit())
{
    Console.WriteLine(box.ExactValue);
}
else
{
    Console.WriteLine(box.Editor.GetValidation(PropertyTarget.Text).Code);
}
```

- `Minimum` 和 `Maximum` 可独立省略，包含两端。`Step` 必须为正，默认 1。↑ 和 ↓ 或 `Step(1)`、`Step(-1)` 从当前草稿精确增减一步，空值从 0 起算。越界或需要舍入的步进会失败。
- `DisplayDigits` 默认 −1，保留有效数字。0 到 34 表示显示的小数位数，显示时中点取偶。上例成功提交后，未聚焦时显示 `1,23`，读取的数值仍为 `1.2345`。
- `DecimalSeparator` 只接受 `.` 和 `,`。Fleck 默认使用点号，代码创建的 C# 控件默认从当前区域性取小数点。界面不接受分组符。Fleck 中的初始值、上下限和步长始终使用点号。
- `Nullable` 默认关闭。要允许清空，编辑器和源字段都要支持空值。格式、范围或精度校验失败时保留草稿和原值，`TryCommit()` 返回 `false`，调用 `Cancel()` 可放弃草稿。`ExactValue` 返回已提交的 `Decimal128?`，`Value` 仅适用于可精确转换为 `decimal?` 的值。

C++ 可用 `sunfleck::NumericBox box(app.findFleckNode("reading"))` 包装已加载的节点，再调用 `edit`、`step`、`tryCommit`、`cancel` 和 `value`。C 使用 `ui_numeric_box_edit` 和 `ui_numeric_box_step` 编辑，`ui_numeric_box_finish(editor, 1)` 提交，传 0 取消。用 `ui_numeric_box_value` 读取已提交值和存在标志。

### 日期输入与确认

`DatePicker` 使用弹层，`Calendar` 将日期网格放在输入框下方。两者由代码创建，根节点可加入 Fleck 页面预留的容器。日期按 `yyyy-MM-dd` 编辑，`Value` 只保存已确认值。下例仅在用户确认时更新模型，取消或输入非法日期不会触发这次回写。

```csharp
var picker = new Sunfleck.DatePicker(app, new DatePickerOptions(
    Value: model.Date, Minimum: new DateOnly(1900, 1, 1),
    Maximum: new DateOnly(2100, 12, 31)));
picker.Editor.SetAction(_ =>
{
    model.Date = picker.Value;
});
app.FindFleckNode("dateSlot").Append(picker.Root);
```

模型的 `Date` 属性使用 `DateOnly?`。模型在别处更新时可设置 `picker.Value`。程序直接调用 `TryCommit()` 时，检查返回值后自行读取和保存日期。手输错误可通过 `HasError` 判断，`Cancel()` 恢复原值。范围包括两个端点。默认允许空日期。

### 文本选区和光标

`TextBox` 和 `PasswordBox` 可以在获得焦点前预设选区。设置选区不转移焦点，不修改文本，也不触发绑定写回。使用通用节点接口时，C++ 和 C# 的强类型控件分别通过 `node()` 和 `Node` 取得节点。

| 操作 | C | C++ Node | C# Node |
|---|---|---|---|
| 读取选区 | `ui_node_get_text_selection(editor, &range)`，其中 `range` 的类型为 `ui_text_selection` | `editor.textSelection()` | `editor.TextSelection` |
| 反向选择 | `ui_node_set_text_selection(editor, 1, 3, 1)` | `editor.setTextSelection(1, 3, true)` | `editor.TextSelection = new TextSelection(1, 3, true)` |
| 折叠选区并移动光标 | `ui_node_set_text_selection(editor, 3, 3, 0)` | `editor.setCaretIndex(3)` | `editor.CaretIndex = 3` |
| 全选 | `ui_node_select_all(editor)` | `editor.selectAll()` | `editor.SelectAll()` |

偏移量从 0 开始，单位与宿主编辑会话一致，均为 UTF-16 代码单元。`[start, end)` 包含起点，排除终点。`backward` 为 1 时光标在起点，正向选择时在终点。C++ 可用 `caretIndex()` 读取光标，C# 可读 `CaretIndex`。例如，`A🌱B` 中的 🌱 占用区间 `[1, 3)`，表中的反向选择会选中它，光标位于 1。

越界、起点大于终点、拆分代理对或拆分编辑器识别的组合字符，都会保留原选区并返回 `UI_ERROR_INVALID_ARGUMENT`。Windows 使用 DirectWrite 和 ICU 校验字素边界，macOS 使用 CoreFoundation。Linux 和 Web 保护常见组合标记和表情序列，具体范围取决于文本后端。输入法组字时，读取的是已提交文本的选区，修改选区返回 `UI_ERROR_INVALID_STATE`。C++ 和 C# 封装将这些错误分别转换为 `sunfleck::Error` 和 `SunfleckException`。宿主改变活动选区后应重新读取编辑会话，使用最新的 `revision` 提交输入。

## Model 的命名空间

在 Window、UserControl 或 DataTemplate 上，用 XML 前缀声明带命名空间的模型类型。下面两个示例是独立页面。C++ 的模型类型为 `Example::ViewModels::Desktop`。

```xml
<Window xmlns="urn:sunfleck:v1" xmlns:vm="cpp-namespace:Example::ViewModels" Model="vm:Desktop">
  <StackPanel/>
</Window>
```

C# 的模型类型为 `Example.ViewModels.Desktop`。

```xml
<Window xmlns="urn:sunfleck:v1" xmlns:vm="clr-namespace:Example.ViewModels" Model="vm:Desktop">
  <StackPanel/>
</Window>
```

前缀只在当前文档中生效。改用另一个指向同一命名空间的前缀，模型的规范名保持相同。根属性的顺序可以互换。C++ 的 `Model="Desktop"` 继续对应全局类型，C# 也可以直接填写完整类型名。C 通过宿主注册的模型进行绑定。

## C：函数式属性与通知

```c
static ui_result read_count(void* context, ui_binding_value* value)
{
    value->kind = UI_VALUE_INT;
    value->integer = ((Counter*)context)->count;
    return UI_OK;
}

ui_model* model = NULL;
ui_model_create(app, &model);
const ui_model_property property = {
    sizeof(property), 1, "Count", UI_VALUE_INT, read_count, NULL, &counter
};
ui_model_add_property(model, &property);

/* 修改业务状态后通知；通知在 UI 线程调用。 */
++counter.count;
ui_model_notify_property_changed(model, "Count");
```

示例省略状态码分支；实际应用应检查每个 ui_result。传入 NULL/空名称刷新全部属性；未知名称返回 InvalidArgument。getter 返回的 UTF-8 指针由业务保持有效，框架在返回后立即复制。setter 接收的值仅在回调期间有效，需保存字符串时自行复制。回调不能抛出异常，也不能销毁模型或应用。

`ui_model_add_text_source`、`ui_model_add_command` 可适配已持有的源和命令。文本源更新会自动通知关联模型，销毁源会解除相应绑定并保留显示值。显式 `ui_fleck_data_context` 导出也会适配为属性模型，不进行全局名称查找。

XML 使用 `ui_app_load_fleck_with_model`，二进制使用 `ui_app_load_fleck_resource_with_model`，生成 C 提供 `<symbol>_with_model`。不使用 Fleck 时可直接调用 `ui_node_bind_property`。完整 C 示例见 [计数器](https://github.com/wvfeng/sunfleck-samples/blob/v1.3.4/counter/c/fleck/main.c)。

## 在同一页面使用多个模型

```xml
<Window xmlns="urn:sunfleck:v1" xmlns:vm="cpp-namespace:Example" Model="vm:Desktop">
  <StackPanel>
    <TextBox Text="{Binding searchText, Mode=TwoWay}"/>
    <DataGrid ItemsSource="{Binding containers}" ItemModel="vm:ContainerRow"
              SelectionMode="Multiple" SelectedItems="{Binding selectedContainers}">
      <DataGrid.Columns>
        <DataGridTextColumn Header="{Binding nameHeader}" Binding="{Binding name}"/>
        <DataGridTemplateColumn Header="操作">
          <DataGridTemplateColumn.CellTemplate>
            <DataTemplate><Button Content="启动" Command="{Binding startCommand}"/></DataTemplate>
          </DataGridTemplateColumn.CellTemplate>
        </DataGridTemplateColumn>
      </DataGrid.Columns>
    </DataGrid>
  </StackPanel>
</Window>
```

| 位置 | 解析模型 |
| --- | --- |
| 搜索文本、集合源、选中集合、列头和列宽 | 外层 `Desktop` |
| 列值、行背景、行深度路径、选择器路径、单元格与编辑模板 | `ContainerRow` |
| 外部 UserControl 的内部绑定 | 自身的 `Model`，省略时继承调用处 |
| DataTemplate、HierarchicalDataTemplate | 自身的 `Model`，省略时使用所属集合的 `ItemModel` |

ListView、ItemsControl、ComboBox、TreeView 也支持 `ItemModel`。嵌套集合在进入元素模板时切换类型，离开后恢复原类型。通过 `DataType` 选择隐式模板，独立资源字典中的隐式模板可通过 `DataType="ContainerRow"` 匹配 C++ 集合声明的行类型短名。C# 反射行使用完整 CLR 类型名。需要自定义判别值或作用域不唯一时，显式指定 `Model`。模板宿主的 `TemplateBinding`、显式元素源、动态资源不参与模型成员生成。未指定静态类型的元素模板继续使用运行时上下文。

模型声明提供类型信息。应用仍需提供实例并设置相应的 DataContext。声明子组件的 Model 不会创建该类型的对象。C# 使用 `xmlns:vm="clr-namespace:Example"`，使用标准的属性变更事件。语言服务器、VS Code 和 Visual Studio 按光标位置选择模型。无法确定唯一调用上下文的组件可以通过显式 Model 消除歧义。

### 一次构建生成页面和绑定

```cmake
sunfleck_compile_page(desktop_page
  INPUT "${CMAKE_CURRENT_SOURCE_DIR}/Views/MainWindow.fleck"
  OUTPUT main_page.c FORMAT c SYMBOL desktop BINDINGS main_page.hpp)
add_dependencies(MyApp desktop_page)
target_sources(MyApp PRIVATE main_page.c main_page.hpp)
target_include_directories(MyApp PRIVATE "${CMAKE_CURRENT_BINARY_DIR}")
```

CMake 默认收集入口页同目录及其子目录。放在其他目录的控件和资源可通过 `RESOURCE_DIRECTORIES` 补充。命令行可用 `fleckc --format c --symbol desktop --bindings main_page.hpp --resource-directory Views Views/MainWindow.fleck main_page.c`。保留原 `--format cpp` 入口。生成的 `.fleckmap` 中，`bindings` 保留每个模型成员的首次使用位置。`references` 按源码出现位置列出该成员的引用、所在组件、模板、声明模式、写入要求与转换器名。`commandMode` 记录同步或异步命令。为兼容原生源码映射读取器，`writable` 使用 0 和 1。

迁移时给各集合声明 `ItemModel`，主页面调用 `sunfleck::generated::desktop::load(app, desktop)`。使用强类型集合后生成代码会自动绑定每一行，可以去掉展开组件、生成临时页面和逐模型编译的步骤。原有 `ui_model*` 集合仍可使用 `sunfleck::generated::desktop::bind(app, row)` 手工创建和持有行适配器。

## C++：契约、属性适配与连接

最短写法见 [C++ 计数器](../site/tutorials/cpp-fleck/main.cpp)。绑定路径匹配公开字段或无参 getter。可观察字段赋值时自动通知，普通字段需主动通知。双向绑定还支持同名的单参数 setter 和 `status()` 配 `setStatus(value)`。

如果模型已有事件系统，可实现 `NotifiesPropertyChanged` 契约。让 `subscribePropertyChanged` 接收 `PropertyChangedHandler` 并返回析构时退订的 `PropertyChangedConnection`。使用 SDK 自带的 `PropertyChangedEvent` 时，可直接返回 `changed.subscribe(std::move(handler))`。

`FleckPage` 自动持有连接并在析构时退订。普通模型仍可调用 `page.refresh()` 或 `page.notifyPropertyChanged(path)`。生成器也支持 getter 返回 TextSource 引用；普通属性无需使用 TextSource。通知仅描述属性名称，读取由原生 getter 完成。

构建时运行 `fleckc --format cpp --symbol load_counter main.fleck counter_bindings.hpp`，在模型定义之后包含生成头。生成的 `sunfleck::generated::load_counter::bind(app, model)` 自动创建页面所需的属性适配器及命令，不加载页面或读取 getter，可通过 `bindings->properties().describe("CounterModel")` 导出元数据。`bindings->load(xml)` 加载原始 XML；生成的 `load(app, model, xml)` 合并这两步。原有 `load(app, model)` 继续加载生成的 C 页面。

同步命令方法可以无参数或接受 `sunfleck::Node`；异步方法可以无参数或接受 `sunfleck::CancellationToken`，由 Fleck 的 `CommandMode` 选择。命令所有权、异常桥接、取消和销毁由 `FleckPage` 管理，业务通过 `takeError()` 读取异常。模型必须活到绑定对象销毁后。新增绑定名称或改变命令模式需要重新构建，已有绑定的布局和文本可继续实时刷新。完整用法见 [C++ 异步计数器](https://github.com/wvfeng/sunfleck-samples/blob/v1.3.4/counter/cpp/fleck/main_model.hpp)。

不使用生成器时，PropertyModel 接收类型化 getter/setter：

```cpp
sunfleck::PropertyModel properties(app);
properties.property("name", [&] { return model.name(); },
                    [&](std::string value) { model.name(std::move(value)); });
properties.bind(editor, UI_PROPERTY_TEXT, "name");
properties.notify("name");
```

点分路径如 `view.resourceSearch` 会以完整成员名注册。替换子对象后应发出父属性 `view` 的变更事件。生成加载器、模型及属性适配器必须早于 App 析构。

自定义值类型可在第一次绑定前特化 `sunfleck::TextConverter<T>`。`format(const T&)` 返回 UTF-8 文本，双向编辑还需提供 `parse(std::string_view)`。解析失败时抛出异常，绑定会报告校验错误并保留草稿。对 `std::optional<T>`，空文本对应 `std::nullopt`。自定义类型的标量选择按格式化文本匹配，需让不同键有不同的文本。框架内置的 `sunfleck::decimal` 已有数值类型和比较规则。

### 两种属性通知写法

```cpp
#include <sunfleck/binding.hpp>

struct Row : sunfleck::ObservableObject {
    std::string state = "Ready";
    const std::string& status() const { return state; }
    void setStatus(std::string value) { setProperty(state, std::move(value), "status"); }
};

struct SimpleRow {
    sunfleck::ObservableProperty<std::string> status{"Ready"};
};
```

两种模型都可使用 `{Binding status}`。分别调用 `row.setStatus("Running")` 或 `simple.status = "Running"`，相同值不会再次发出事件。包装字段可通过 `.value()` 读取。复制和移动构造得到独立的观察者列表，赋值保留目标对象上的订阅。普通字段必须显式通知，模型和事件都在所属 UI 线程上使用。

C++20 的 `INotifyPropertyChanged` 兼容原有 `NotifiesPropertyChanged`。集合实现 `subscribeCollectionChanged(CollectionChangedHandler)` 并返回 `CollectionChangedConnection` 即满足 `INotifyCollectionChanged`。用 `CollectionChangedEvent::notify` 发布 `CollectionChangedEventArgs::add/remove/replace/move/reset`。旧范围以变更前为准，新范围以变更后为准，移动的目标索引指最终位置。字段变化只需触发属性通知。连接析构或调用 `reset()` 时退订。`ObservableCollection<T>` 实现该契约，生成的绑定会自动同步到控件。

### C++ 强类型集合与行生命周期

上面的 `ItemsSource="{Binding containers}"` 和 `ItemModel="vm:ContainerRow"` 可以配合以下模型使用。公开字段和返回集合引用的 getter 都可以。行命令的实现由应用提供。

```cpp
#include <sunfleck/observable_collection.hpp>

namespace Example {
class ContainerRow {
public:
    sunfleck::ObservableProperty<std::string> name;
    explicit ContainerRow(std::string text) : name(std::move(text)) {}
    void startCommand();
};

class Desktop {
public:
    std::string searchText, nameHeader = "名称";
    sunfleck::ObservableCollection<ContainerRow> containers;
    sunfleck::SelectionCollection<ContainerRow> selectedContainers{containers};
};
}
```

```cpp
Example::Desktop desktop;
auto& rows = desktop.containers;
auto& first = rows.emplaceBack("id-1", "数据库");
rows.emplaceBack("id-2", "网关");
auto page = sunfleck::generated::desktop::load(app, desktop);
rows.move(0, 1);
first.name = "主数据库";
desktop.selectedContainers.select(1);
desktop.selectedContainers.select(0, true); // 切换第 0 行，保留其他选中项
desktop.selectedContainers.clear();
```

- `emplaceBack(key, args...)` 支持不能复制或移动的实体，包括内嵌子集合的行。`add(value, key)`、`insert(index, value, key)` 接受值。扩容和 `move(from, destination, count)` 保留地址、绑定、命令和行标识。目标索引采用移动后的顺序。
- 编辑 `ObservableProperty` 或通过 `INotifyPropertyChanged` 发送变更后，控件会更新。直接修改普通字段后调用 `rows.notify(index, "name")`。字段变化不会发送集合结构事件。
- `replace(index, value)` 即使保留原键也会新建行。调用 `removeAt`、`replace`、`clear` 或 `reset` 后，不要继续保存被移除的行引用。行可以在自己的命令内移除自身。SDK 在分发结束后安全释放行绑定，取消并等待它的异步命令，退出应用时也会清理等待释放的行。异步实现应响应取消令牌。
- 绑定期间请在 UI 线程操作集合。后台任务用 `app.post` 提交结果。避免在集合变更事件中再次改变同一集合的结构。页面应先于根模型和 `App` 释放。解除绑定后，集合中保留的实体可以再次绑定。

#### 同步选中行

`SelectionCollection<T>` 需要引用同一个 `ObservableCollection<T>`，在数据集合之后声明它。将两者分别绑定到同一页的 `ItemsSource` 和 `SelectedItems`。选中行按源顺序排列，`selection[i]` 引用原始实体。界面选择会写回选择集合。移动行保留选择，删除或替换行时移除旧选择。`containsKey(key)` 可查询业务键，`selectWhere` 可按键和行内容批量选择。重复键仍按实体身份区分。

只需监听选中项变化时，保留 `subscribeCollectionChanged` 返回的连接。选择集合以 `Reset` 发布整组选中项。强类型集合事件的 `oldItems.get<T>(i)` 与 `newItems.get<T>(i)` 使用相对于变化范围的索引，返回只读智能指针。事件保存弱引用，可在回调期间获取并持有对象。延后读取时对象可能已经释放。手动构造的索引事件可以省略元素信息。

多个生成页面使用同一集合时，每个页面按自身声明适配同一批实体。不同页面可以声明不同列或命令。同一页面重复绑定时共享适配器。普通字段在赋值后可调用 `rows.notify(i, "name")` 通知所有视图。

#### 按业务键同步查询结果

如果每次查询都返回完整列表，使用 `reconcile` 复用原行。以下 `Record` 的 `id` 是字符串，`data` 是可复制赋值的行实体。`picked` 是应用选择的业务键集合。

```cpp
if (rows.reconcile(snapshot, &Record::id, &Record::data)) {
    desktop.selectedContainers.selectWhere([&](const auto& key, const auto&) { return picked.contains(key); });
}
```

键和行类型相同的对象按出现顺序匹配，推荐使用唯一稳定的键。行实现相等比较后，可以跳过未变化的值。仅字段变化时返回 `false`，发生增删、替换或重排时返回 `true`。单段变化产生相应的集合事件，复杂重排合并为一次 `Reset` 并保留匹配行的标识。应用决定筛选后保留哪些选中项、焦点和折叠状态。

多个表共用 `std::variant` 行类型时，`ItemModel` 必须是其中一种类型。每个表只接受其绑定声明允许的行类型。集合允许多种类型时，用 `replace` 切换类型。已绑定的 variant 只提供只读访问。旧模型集合仍可直接提供 `ui_model*`。

### 用代码创建绑定

```cpp
auto binding = sunfleck::Binding::from(row, "status", &Row::status, &Row::setStatus);
auto expression = editor.setBinding(editor.TextProperty, binding);
label.setBinding(label.TextProperty, binding);
auto field = sunfleck::Binding::from(simple, "status", &SimpleRow::status);
editor.setBinding(editor.TextProperty, field);
editor.clearBinding(editor.TextProperty);
```

省略源的 `Binding("status")` 继承 DataContext，已有适配器可用 `Binding("status").source(properties)`。同一份描述可重复使用，每个目标有独立订阅。显式实体为借用引用，应先解绑或销毁目标，再释放实体。表达式标识一次绑定。`updateSource()` 提交待写回的输入，`updateTarget()` 重新读取源并放弃当前未提交值。`clear()` 只解除这一实例。重新绑定后，旧表达式的 `isAttached()` 返回 false，调用其 `clear()` 不影响新绑定。目标控件需在表达式使用期间有效。一次性绑定不提供持续刷新。

`BindingOperations::getBindingExpression(node, property)` 和 C# `BindingOperations.GetBindingExpression(node, property)` 可以查询当前绑定。C# 表达式提供 `IsAttached`、`IsPending`、`HasError`、`SourceId`、`Path` 与 `Mode`，C++ 使用对应的小写开头方法。`SourceId` 是当前模型的调试标识。

```cpp
label.setBinding(label.TextProperty, sunfleck::Binding("Text").elementName("searchBox"));
label.setBinding(label.FontSizeProperty, sunfleck::Binding("FontSize").findAncestor("StackPanel"));
label.setBinding(label.TextProperty, sunfleck::Binding("name").source(properties).converter("Upper"));
```

`ElementName` 按当前名称作用域查找，`AncestorType` 沿继承父级寻找最近的同名控件。请在控件加入树之后绑定。转换器按名称查找，需要提前在显式 PropertyModel 或继承的 DataContext 中注册。转换器支持单向和一次性读取。

### 编程式 RelativeSource

`Self` 从目标自身读取源属性。例如让高度跟随宽度，可以把 `Height` 绑定到同一个节点的 `Width`。直接绑定到同一属性、或通过其他属性形成闭环时，SDK 会拒绝新绑定并保留原有表达式。

`TemplatedParent` 解析模板所属的控件或数据行。模板中间有多层布局容器时，来源仍然是模板宿主。组件公开属性按声明的名称读取，支持把可编辑目标双向绑定到可写的组件属性。行模板可以读取 `IsSelected`，按钮模板可以读取 `IsPressed`。这些状态只支持单向映射到 `Visibility`、`Opacity`、`IsEnabled` 或 `IsHitTestVisible`，在渲染时刷新，也可调用表达式的 `UpdateTarget` 立即读取。

以下代码中 `box` 是已设置宽度的普通节点，`marker` 是 DataGrid 行模板内的标记节点。先取得已经实例化的模板节点，再附加绑定。

```cpp
auto square = box.setBinding(UI_PROPERTY_HEIGHT,
    sunfleck::Binding("Width").relativeSource(sunfleck::RelativeSource::Self));
auto selection = marker.setBinding(UI_PROPERTY_OPACITY,
    sunfleck::Binding("IsSelected").relativeSource(sunfleck::RelativeSource::TemplatedParent));
```

```csharp
var square = box.SetBinding(PropertyTarget.Height,
    new Binding("Width") { RelativeSource = RelativeSource.Self });
var selection = marker.SetBinding(PropertyTarget.Opacity,
    new Binding("IsSelected") { RelativeSource = RelativeSource.TemplatedParent });
```

`FindAncestor` 需要指定控件类型。C++ 使用 `.relativeSource(RelativeSource::FindAncestor, "StackPanel")` 或 `.findAncestor("StackPanel")`。C# 使用 `RelativeSource = RelativeSource.FindAncestor, AncestorType = "StackPanel"`，也可以只填 `AncestorType`。同一绑定只能选择一个来源，元素引用不能同时指定模型转换器。替换控件模板或进入另一套编辑模板后，需要重新获取新模板的节点并绑定。复用原节点时，行状态随排序和选择变化更新。

### 嵌套路径与实体绑定

生成的 C++ `user.address.city` 逐层访问字段或 getter，监听各级通知。中间 getter 应返回引用、指针或 `shared_ptr`。可观察属性赋值会通知，普通指针替换后应由所属对象发出对应属性变更。中间对象为空时读取默认值，恢复后重新连接，空对象不接受写回。`user.address.save` 在命令执行时解析所属对象。

```csharp
var fromInput = new Binding("Text") { ElementName = "searchBox" };
var fromPanel = new Binding("FontSize") { AncestorType = "StackPanel" };
var converted = new Binding("Name") { Source = properties, Converter = "Upper" };
var binding = new Binding(nameof(Row.Status)) { Source = row };
var expression = editor.SetBinding(TextBox.TextProperty, binding);
label.SetBinding(TextBlock.TextProperty, binding);
expression.UpdateSource();
editor.ClearBinding(TextBox.TextProperty);
```

C# 的 `Source` 可直接传入实体或已创建的 PropertyModel，省略时使用当前 DataContext。反射绑定在裁剪构建中需要保留实体的公开属性。

## C# 实体与可观察集合

`LoadFleck(xml, model)` 和 `LoadFleckResource(bytes, model)` 可以直接接收实体，返回由调用方持有的 `PropertyModel`。下面使用 .NET 的 `ObservableCollection<T>` 和 CommunityToolkit.Mvvm 8.4.2。根对象提供数据集合和选择集合，行对象负责属性通知。

```csharp
using System.Collections.ObjectModel;
using CommunityToolkit.Mvvm.ComponentModel;

namespace Example;

public sealed class Desktop
{
    public ObservableCollection<Row> Rows { get; } = [];
    public ObservableCollection<Row> Selection { get; } = [];
}

public sealed partial class Row(string initialName) : ObservableObject
{
    [ObservableProperty] private string name = initialName;
}
```

```xml
<Window xmlns="urn:sunfleck:v1" xmlns:vm="clr-namespace:Example" Model="vm:Desktop">
  <DataGrid ItemsSource="{Binding Rows}" ItemModel="vm:Row"
            SelectionMode="Multiple" SelectedItems="{Binding Selection}">
    <DataGrid.Columns>
      <DataGridTextColumn Header="名称" Binding="{Binding Name}"/>
    </DataGrid.Columns>
  </DataGrid>
</Window>
```

在 UI 线程加载以上页面。

```csharp
var desktop = new Example.Desktop();
var row = new Example.Row("数据库");
desktop.Rows.Add(row);
desktop.Rows.Add(new Example.Row("网关"));
using (var page = app.LoadFleck(xml, desktop))
{
    desktop.Selection.Add(row);
    desktop.Rows.Move(0, 1);
    row.Name = "主数据库";
    app.OpenWindow();
    app.Run();
}
```

- `INotifyCollectionChanged` 的增、删、替换、移动和重置会同步到控件。移动保留行标识。多个集合引用同一个实例时，共享行适配器和属性订阅。最后一个引用退出后自动解绑。整体换源时，根模型需为集合属性发出 `PropertyChanged`。
- `SelectedItems` 支持可写的 `ObservableCollection<Row>`。属性本身只需 getter，用户选择会写回原实体。选择对象应来自同一数据集合。只读列表适合作为数据源。普通列表只在连接时读取，后续增删需集合通知。
- 后台查询完成后用 `app.Post` 在 UI 线程修改集合。绑定期间请保留根对象和命令对象。适配器负责管理订阅和原生行上下文，业务实体及其自行创建的 `IDisposable` 资源仍归应用所有。裁剪构建需保留行和嵌套类型的公开属性。
- 手动适配时，可对空的 `PropertyModel` 调用 `ObserveCollection(desktop.Rows, item => item.Name)`。标签在插入时生成，动态显示值应使用模板属性绑定。原有 `ObserveTextCollection` 和 `SpliceModels` 仍可使用。

代码绑定可以用 `label.SetBinding(TextBlock.TextProperty, Binding.From(row, r => r.Name))`。选择器支持公开实例属性路径和常量索引，例如 `r => r.Rows[0].Name`。构造路径时不会执行 getter 或索引器。需要动态路径时仍可创建 `new Binding(path)`。

### 编辑器中的集合类型

VS Code 和 Visual Studio 共用语言服务。显式的 `DataTemplate.Model` 优先于外层 `ItemModel`。省略 `ItemModel` 时，语言服务会尝试从当前作用域的 `ItemsSource` 属性推断元素类型。嵌套模板结束后恢复外层作用域。如果无法确定动态集合的行类型，请显式声明 `ItemModel`。C++ 生成绑定时仍建议声明所有行类型。

C# 的 Roslyn 工程索引和 `PropertyModel.DescribeType<T>()` 导出的 `itemModel` 都能提供集合元素类型。显式行类型与集合类型不符时，诊断代码为 `item_model_mismatch`。使用 `vm:` 补全类型时，候选使用光标所在位置可见的命名空间。按 F12 可跳转至声明类型或成员，项目有多个同名模型时应使用限定名。

### 标准命令与单选行

[Toolkit 示例](https://github.com/wvfeng/sunfleck-samples/tree/v1.3.4/toolkit)直接引用 CommunityToolkit.Mvvm。应用用 `[ObservableProperty]` 生成属性，用 `[RelayCommand]` 生成命令。SDK 通过标准通知接口和 `System.Windows.Input.ICommand` 读取它们。原有 `Sunfleck.Command` 和 C++ 成员函数绑定仍可使用。

```xml
<Window xmlns="urn:sunfleck:v1" xmlns:vm="clr-namespace:Services" Model="vm:Desktop">
  <StackPanel>
    <Button Content="Edit" Command="{Binding EditCommand}"
            CommandParameter="{Binding Selected}"/>
    <DataGrid ItemsSource="{Binding View}" ItemModel="vm:Service"
              SelectedItem="{Binding Selected}">
      <DataGrid.Columns>
        <DataGridTextColumn Header="Service" Binding="{Binding Name}"/>
      </DataGrid.Columns>
    </DataGrid>
  </StackPanel>
</Window>
```

C# 的 `Selected` 是可写的 `Service?`。单选按实例匹配，清空选择写回空值。C++ 使用 `sunfleck::SelectedItem<Service> selected{view}`，通过 `get()`、`select(index)`、`clear()` 读写。多选继续使用 `SelectedItems`，不要在同一表格同时绑定两种选择属性。

XML、编译后的页面和普通样式 Setter 都支持字符串命令参数。写 `CommandParameter="007"` 会保留前导零，`CommandParameter=""` 会传空字符串。若需要以花括号开头的文本，可在控件上写 `CommandParameter="{}{Binding Name}"`。需要保留模型成员的类型时用绑定，C# 中的行参数是原对象，绑定的整数参数按 Int64 传递。参数变化、命令替换或 `CanExecuteChanged` 都会重新判断可用性。控件自身的 `IsEnabled` 仍然有效，激活时会再次检查条件。对于计算条件，C# 可在依赖属性上标注 `[NotifyCanExecuteChangedFor(nameof(EditCommand))]`。

C# 强类型控件的 `CommandParameter` 为 `object?`。字符串仍可直接赋值，读取时请按实际类型处理。整数经原生属性系统往返后为 `long`。传入模型时应使用同一应用的 `PropertyModel`。将命令参数设为 `null` 表示清空，将它设为空字符串仍会传递字符串。

```csharp
var action = new Sunfleck.Elements.Button(app) { CommandParameter = 42 };
if (action.CommandParameter is long id)
{
    Console.WriteLine(id);
}
action.CommandParameter = null;
```

`DataGrid` 的单选模式可将 `SelectedItem` 设为 `null`。多选模式下，清空已绑定的可修改集合可以取消全部选择，给 `SelectedItems` 赋 `null` 则解除与选择集合的关联。直接设置本地属性会替换原有绑定，需要持续同步时请更改模型。

用 Toolkit 异步命令时，在加载页面前注册一次适配器。引入 `CommunityToolkit.Mvvm.Input` 后可这样配置。

```csharp
app.RegisterAsyncCommandAdapter<IAsyncRelayCommand>(
    (command, parameter) => command.ExecuteAsync(parameter),
    command => command.Cancel());
```

任务在 UI 线程发起，由命令决定并发策略。调用命令的 `Cancel()` 请求取消，方法应观察 `CancellationToken`。替换或释放适配器时也会请求取消。未取消的任务异常经应用回调传播。异步代码在窗口关闭后只应做清理。显式切换到后台后，访问控件前要使用 `app.InvokeAsync`。

C++ 1.3.4 使用 `sunfleck::mvvm::RelayCommand<T>` 接收标量或绑定行。可直接绑定异步命令的 `IsRunning`、`Error` 和 `CancelCommand`。见 [C++ MVVM 使用指南](cpp-mvvm.md)。

C++ 的 `RelayCommand` 接收执行函数和可选条件。可通过 `dependsOn(property)` 或 `dependsOn(model, "name")` 建立通知依赖，其他条件变化时调用 `notifyCanExecuteChanged()`。给 `AsyncRelayCommand` 按钮声明 `CommandMode="Async"`，引擎每次只运行一个任务。工作函数接收 `const CommandParameter&` 和 `CancellationToken`，可以调用 `token.throwIfCancelled()` 响应 `cancel()`。模型指针只在 UI 线程借用，异步参数请传字符串或数值等独立值。见 [C++ 命令与选择测试](https://github.com/wvfeng/sunfleck-core/blob/v1.3.5/tests/observable_collection.cpp)。

### 视图与验证

同一个集合可创建多个 `CollectionView<T>`。在 UI 线程设置筛选、稳定排序和分组。C++ 视图自动订阅行通知，独立可观察字段用 `view.observe(&Row::rank, &Row::category)` 声明，普通字段改动后调用源集合的 `notify(index)`。C# 修改行内筛选键或排序键后显式刷新。分组按键排序，并提供每组的起始位置和数量。重排保留仍可见行的身份与选择，移出视图的选中行会取消选择。分组信息可用于自行绘制分组标题。

```csharp
using (view.DeferRefresh())
{
    view.Filter = service => service.Name.Length > 0;
    view.Sort = (a, b) => string.CompareOrdinal(a.Name, b.Name);
    view.GroupBy = service => service.Name[..1];
}
```

C# 通过 `Groups` 读取分组，视图用完后调用 `Dispose()` 退订。C++ 使用 `view.deferRefresh([&] { ... })` 包裹 `setFilter`、`setSort`、`setGroupBy`，通过 `groups()` 读取分组。C++ 比较器返回前一项是否排在后一项之前。源集合的生命周期应覆盖视图和选择对象。

C# 的 `INotifyDataErrorInfo.ErrorsChanged` 会更新对应属性的错误。Toolkit 模型可继承 `ObservableValidator` 并同时标注 `[ObservableProperty, NotifyDataErrorInfo, Required]`。C++ 在 `sunfleck::ObservableValidator` 子类中通过 `addRule("name", name, rule)` 注册自动验证规则，提交前可调用 `validateAll()`。手动错误使用 `setError("name", message)`，传空字符串清除。控件沿用 `ValidationStates`，可通过 `GetValidation(PropertyTarget.Text)` 或 C++ 的 `validation` 读取结果。输入限制和业务验证可分别处理。

信任并还原项目后，语言服务通过 Roslyn 获取 Toolkit 生成的符号。F12 可从 Fleck 跳到原字段或方法，在绑定路径上查找引用可查看同一项目中相同模型作用域的匹配项。未保存的 Fleck 和编辑器同步的 C# 文本优先于磁盘内容。项目无法加载时，生成成员的信息可能不完整。

### 集合的当前项

`CollectionView<T>` 初始指向第一项。通过 `CurrentItem` 和 `CurrentPosition` 读取当前项及其从零开始的位置。调用 `MoveCurrentTo(item)`、`MoveCurrentToPosition(index)`、`MoveCurrentToFirst()`、`MoveCurrentToLast()`、`MoveCurrentToPrevious()` 或 `MoveCurrentToNext()` 导航。移出边界时返回 `false`，可用 `IsCurrentBeforeFirst` 和 `IsCurrentAfterLast` 区分位置。空视图的两个标志均为真。

~~~xml
<StackPanel>
  <ListView ItemsSource="{Binding Rows}" IsSynchronizedWithCurrentItem="True"/>
  <TextBlock Text="{Binding Rows.CurrentPosition}"/>
  <TextBox Text="{Binding Rows/Name, Mode=TwoWay}"/>
</StackPanel>
~~~

`Rows/Name` 等价于 `Rows.CurrentItem.Name`。`Rows/` 读取当前项本身，适用于数字、字符串等标量。数据上下文本身为视图时可直接写 `/Name` 或 `/`。导航会断开旧项并连接新项。当前项为空时按未解析路径处理，重新进入视图后自动恢复。

升级旧版 C++ 代码时，请移除在已创建的集合视图上手工注册 `CurrentItem` 的逻辑。视图已经提供此属性，重复注册会失败。用 `view.moveCurrentToPosition(index)` 代替手工更改索引并发送 `CurrentItem` 通知。

默认关闭选择同步。开启后，单选控件与视图可互相驱动。同一 App 内的普通 `IList` 共享默认位置，需要独立位置时创建不同的 `CollectionView<T>`。在 `CurrentChanging` 中检查 `IsCancelable` 后可设置 `Cancel = true` 阻止导航。排序、筛选及集合变更导致的强制调整不能取消。导航完成后触发 `CurrentChanged`。

### C# 构建期检查和生成适配器

.NET 10 应用可以按页面启用强类型绑定。将入口页面用相对项目路径列在项目文件中，在声明后导入 SDK 的 `Sunfleck.props`。示例工程已经由 `Directory.Build.targets` 导入。多个入口可分别声明，重复使用的资源可用 `SunfleckBindingResource` 指定。

```xml
<ItemGroup>
  <SunfleckBindingPage Include="MainWindow.fleck" />
</ItemGroup>
```

在 Fleck 中声明 CLR 模型和行模型。引入 `Sunfleck.Generated` 后，在创建任何模型或加载页面前调用一次注册方法。

```csharp
using (var app = new App(Renderer.Software, true))
{
    app.RegisterFleckBindings();
    using (var page = app.LoadFleck(xml, model))
    {
        app.OpenWindow();
        app.Poll();
        Console.WriteLine(app.GetBindingStatistics());
    }
}
```

构建时，SDK 的 fleckc 写出中间二进制页面和作用域映射。生成器据此产生直接访问 C# 属性的委托，使用现有的原生订阅、选择与命令适配。Toolkit 继续生成 ViewModel 成员。对同一类型使用多个页面时，应一起声明所有使用该类型的页面。注册后该类型仅导出映射里的路径，不会逐个属性回退反射。未注册类型仍可通过旧的动态接口适配。编译器和运行库要使用同一套 SDK。

| 构建诊断 | 应检查的内容 |
|---|---|
| FLK101 | 模型限定名、行作用域及公开可读属性路径 |
| FLK102 | 双向目标是否有公开且非 init 的 setter |
| FLK103 | 命令属性是否实现 ICommand 或使用 Sunfleck.Command |

诊断来自 Roslyn 最终编译结果，包含 Toolkit 生成属性。错误会指向 Fleck 绑定，编译器也可能报告生成的 C# 访问语句有误。修改原始页面或模型后重新构建。

`GetBindingStatistics()` 在 UI 线程读取当前 App 的累计数据。比较两次快照可检查重排期间 `RowCreations`、`RowReleases` 和 `Reconciliations` 的增量。释放页面后检查 `ActiveModels`、`ActiveRows` 是否回到加载前的值。重复对象按引用及出现次序保留各自的行身份。视图顺序、对象和分组均不变时，显式 Refresh 不再发送 Reset。

### 从 Fleck 安全重命名

将光标放在绑定路径的目标段上，在编辑器发起重命名并检查预览。例如，在 `Editor.Caption` 上选择 `Caption`，同一类型的 `Alias.Caption` 和 `DataContext="{Binding Editor}"` 内的 `Caption` 会跟随改名。其他类型上的同名字段保持原样。服务也会解析组件继承的上下文。语言服务器读取当前 Fleck 缓冲区，保留打开页面的版本，只返回编辑建议。请先保存相关的 C# 和 C++ 源码。源码在分析期间变化、绑定接收者不明确或项目编译失败时，服务会拒绝生成预览。

- C# 在受信任的工作区作用域内沿显式 `ProjectReference` 双向查找，覆盖模型工程及其调用方。要求每个工程目录只有一个项目文件。普通属性使用 Roslyn 重命名，Toolkit 的 `[ObservableProperty]` 字段和 `[RelayCommand]` 方法会同步更新原始声明、生成成员的手写引用、`nameof` 及属性变化钩子。例如 `SaveCommand` 改为 `ApplyCommand` 时，`OnSaveAsync` 变为 `OnApplyAsync`。服务在内存中重新生成并校验各项目，不会编辑生成文件。
- C++ 需要 libclang 和完整的 `compile_commands.json`。服务逐个分析当前工程的翻译单元，按声明标识区分同名字段和方法，在内存中试编改名后的代码。支持公开字段和能唯一确定的非虚、非静态成员函数。命令按 `fleckc` 的调用顺序选择重载，默认同步模式优先匹配单个 `sunfleck::Node` 参数，异步优先匹配单个 `sunfleck::CancellationToken` 参数，其次才考虑无参方法。服务用规范声明的位置和 libclang USR 匹配定义及调用点。存在多个候选时拒绝重命名。若新名称在源码中已出现，或注释、宏、字符串、未启用分支等存在无法归属的同名词，服务会保守地拒绝操作。
- CMake 工程应在 `fleck.project.json` 指明 `compileCommands`。当生成的 `.hpp` 与编译数据库同目录时，服务会对可识别的 `fleckc` 模板行模拟改名，试编结果不写回生成文件。应用预览后请重新生成页面。独立子工程未列入当前数据库时，未解析的同名词仍会阻止操作。
- 跨工作区调用方、动态拼接的属性名和其他构建配置需要单独核对。无法解析的接收者、带独立 setter 的 C++ 方法、复杂模板和一个方法生成多个命令的情况请先使用查找引用。

### 裁剪和 Native AOT

[服务示例](https://github.com/wvfeng/sunfleck-samples/tree/v1.3.4/toolkit)使用 win-x64 自包含发布验证。已为所有根模型、嵌套模型和行类型注册编译绑定的应用，可以在应用项目文件中关闭反射回退。

```xml
<ItemGroup>
  <RuntimeHostConfigurationOption Include="Sunfleck.BindingReflectionEnabled" Value="false" Trim="true" />
</ItemGroup>
```

在每个 `App` 上先调用 `RegisterFleckBindings()` 再加载页面。关闭回退后，缺失注册会抛出含模型类型的异常。集合元素类型由注册的属性类型提供。需要动态发现属性的应用可保持默认设置并保留相应元数据。

Toolkit 的验证仍通过 DataAnnotations 读取元数据。示例的密封类 `Service` 只有一个验证属性，构造器使用 `DynamicDependency(nameof(Name), typeof(Service))` 保留它。`OnNameChanged` 调用 `ValidateProperty`。只在这两处说明 IL2026 的保留依据并局部抑制该警告。新增验证属性或自定义规则时应重新审查保留范围，并运行裁剪和 AOT 两组验证错误出现与消失。

### C# 绑定源与文本转换

公开可读的实例属性可以作为绑定源。普通对象和接口可用于点分路径，例如 `Config.Invoice.Price`。读取属性无需实现通知接口。要自动刷新界面，请在发生变化的对象上实现 `INotifyPropertyChanged`。没有通知时，可以调用绑定表达式的 `UpdateTarget()` 重新读取。

`Config` 和 `Invoice` 在加载时都可以为 `null`。以 `Text="{Binding Config.Invoice.Price}"` 为例，框架会监听当前可访问的各级属性。页面通知 `Config` 变更后，框架会订阅新对象的 `Invoice`。再收到 `Invoice` 变更通知时，界面会显示 `Price`，并开始监听它的变化。替换或清空任意中间对象都会断开旧分支。只读的中间属性也可以使用，双向绑定要求最后一级可写。

路径中断时，文本等目标恢复样式值或默认值，单选清空。此时的编辑不会写入旧对象，也不会在路径恢复后提交给新对象。路径恢复时以新对象的当前值为准。`OneTime` 不跟踪后续通知。属性确实不存在时仍会报告路径错误。

```xml
<StackPanel>
  <TextBlock Text="{Binding Config.Invoice.Price, StringFormat='合计 {0}'}"/>
  <TextBox Text="{Binding Config.Invoice.Price, UpdateSourceTrigger=LostFocus}"/>
  <TextBox Text="{Binding Deadline}"/>
  <ListView ItemsSource="{Binding Codes}">
    <ListView.ItemTemplate>
      <DataTemplate><TextBlock Text="{Binding Value}"/></DataTemplate>
    </ListView.ItemTemplate>
  </ListView>
</StackPanel>
```

这里的 `Price` 可以是 `decimal`，`Deadline` 可以是 `DateTime?`，`Codes` 可以是 `List<int>`。反射绑定、生成绑定和 `PropertyModel.Add<T>` 共用转换规则。

| CLR 属性类型 | 行为 |
|---|---|
| `decimal`、`decimal?` | 默认映射为 `UI_VALUE_DECIMAL`。普通文本框按当前区域性解析，需要舍入才能写回的输入会触发验证错误 |
| `Sunfleck.Decimal128` 及其可空类型 | 默认映射为 `UI_VALUE_DECIMAL`，最多保留 34 位有效数字。普通文本编辑使用点号和无分组的规范文本 |
| `ulong`、`Guid` | 以文本跨越原生接口 |
| `DateTime`、`DateTimeOffset`、`DateOnly`、`TimeOnly`、`TimeSpan` | 默认采用可往返的日期时间文本，支持编辑，保留时间精度和偏移量 |
| `int?`、`DateTime?` 等可空值 | 空值默认显示为空文本，清空输入写回 null。`bool?` 仅在三态复选框上使用 0、1、2 编码 |
| 常规整数、浮点数和布尔值 | 数值文本按当前区域性显示和解析，布尔文本接受 `True`、`False`，忽略大小写 |
| 普通对象、接口、枚举和 Sunfleck 结构 | 保留对象路径、模板或强类型目标。枚举名称支持双向文本编辑 |
| 自定义值类型、带 `TypeConverterAttribute` 的文本类型 | 开启反射时使用 `TypeConverter`，可用 `ToString()` 显示。双向编辑需要能从字符串转换 |

文本转换失败时，编辑器保留尚未完成的输入，源值保持不变。通过 `GetValidation(PropertyTarget.Text)` 查看 `invalid_source_value`，改正后错误会自动清除。表格提交和显式 `UpdateSource()` 仍会报告失败。

三种语言默认共享十进制数值比较。C 用 `ui_model_add_decimal_value` 注册 `ui_decimal`，C++ 使用 `sunfleck::decimal` 或 `std::optional<sunfleck::decimal>`。原有 C 接口 `ui_model_add_decimal_property` 为兼容已有程序仍使用 `UI_VALUE_STRING`。在普通文本框中，C 和 C++ 可通过 `ui_model_set_decimal_separator` 或 `setDecimalSeparator` 为单个属性指定点号或逗号。需要步进或显示舍入时，见 [NumericBox 十进制编辑](#numericbox-十进制编辑)。

`Decimal128.Parse("1e-29")` 能精确保留该数。转换到 `System.Decimal` 时，`1e-28` 可写回，`1e-29` 会被拒绝。可用 `TryToDecimal(out var value)` 检查是否可精确转换。比较两个 `Decimal128` 的数值用 `CompareTo`，`==` 比较原始位。清空可空字段得到 null，输入 `0` 得到数值零。

滑块的 `Value`、`Minimum`、`Maximum` 和 `SmallChange` 使用 `double`，可绑定 `float`、`double`、`decimal` 及对应可空类型。向整数源写回时舍入到最接近的整数，中点取偶。滑块精度受 `double` 限制。C# 使用 `Sunfleck.Elements.Slider.Value` 或 `node.GetProperty(PropertyTarget.Value)` 读取小数。兼容接口 `Node.Value` 仍返回无符号整数。

~~~xml
<Slider Minimum="-2.5" Maximum="2.5" SmallChange="0.125" Value="{Binding Gain}"/>
~~~

需要应用自定义格式时，在创建模型前注册专用的转换器。两个委托分别负责显示和回写，省略第二个委托时仅支持读取。这样也可以在关闭反射的 Native AOT 应用中使用自定义类型。

```csharp
app.RegisterBindingTextConverter<InvoiceNumber>(
    value => value.ToString(),
    text => InvoiceNumber.Parse(text));
```

省略文本解析委托时仍能用 `SelectedItem` 写回原值。迁移已有代码时请检查命令和转换器的参数类型。绑定 C# 属性时，`CommandParameter`、`AddConverter` 和 `MultiBinding` 可收到原始 CLR 值，包括 `decimal`、枚举和 null。已有的 `AddConverter<decimal>` 继续按当前区域性输出显示文本。若转换结果要提供给原生十进制属性，请返回 `Decimal128`。

泛型和非泛型集合都可以作为集合源。标量行模板用只读的 `Value`，字典行用 `Key` 和 `Value`。支持 `ObservableCollection<T>` 和 `BindingList<T>` 的变更通知。同一实例通过两个接口公开同名但实现不同的属性时，按声明接口分开访问。

### 当前对象、空路径与手动提交

```xml
<TextBlock Text="{Binding}"/>
<TextBlock Text="{Binding Customer.Name, FallbackValue='未加载', TargetNullValue='未填写'}"/>
<TextBox Id="price" Text="{Binding Customer.Price, Mode=TwoWay, UpdateSourceTrigger=Explicit}"/>
```

当 `Customer` 为 null 时显示“未加载”。给它赋值并通知后，如果 `Name` 为 null，显示“未填写”。调用 `app.FindFleckNode("price").UpdateSource(PropertyTarget.Text)` 提交编辑。切换接收对象会放弃旧草稿，避免把前一位客户的输入写给后一位。

反射模式可以沿装箱对象、结构体和字符串读取属性，例如 `Current.Name`、`Date.Year` 和 `Title.Length`。索引路径会跟随列表增删和行对象更换重新订阅。关闭反射后，使用生成的成员注册或手工注册具体路径。编译器不能推断的动态成员需要显式声明类型。

### PriorityBinding

按声明顺序使用首个能读取并转换为目标类型的候选。高优先级路径重新可用时自动切回。有效的空值会使用 `TargetNullValue`，所有候选都不可用时才使用外层 `FallbackValue`。双向编辑只写入当前候选，切换源时会丢弃针对旧对象的未提交输入。

~~~xml
<TextBlock>
  <TextBlock.Text>
    <PriorityBinding FallbackValue="暂不可用" TargetNullValue="未命名">
      <Binding Path="Rows/Name"/>
      <Binding Path="SavedName"/>
    </PriorityBinding>
  </TextBlock.Text>
</TextBlock>
~~~

也可以调用 `node.SetBinding(PropertyTarget.Text, new PriorityBinding { Bindings = { new Binding("Rows/Name"), new Binding("SavedName") } })`。返回的 `BindingExpression.ActivePath` 标明实际路径。Fleck 子绑定使用同一数据上下文。C# 可以为各子绑定单独指定 `Source`，混合不同源时只支持普通属性路径。子绑定不接受 `ElementName` 和 `RelativeSource`。

### BindingGroup

在表单容器声明组，默认纳入同一数据上下文中最近作用域的双向绑定。用 `BindingGroupName` 指定祖先组。省略 `UpdateSourceTrigger` 时，组内输入等到统一提交才写回。显式指定的 `PropertyChanged` 或 `LostFocus` 继续按各自时机更新。

~~~xml
<StackPanel Id="form">
  <StackPanel.BindingGroup><BindingGroup Name="Edit"/></StackPanel.BindingGroup>
  <TextBox Text="{Binding Start}"/>
  <TextBox Text="{Binding End, BindingGroupName=Edit}"/>
</StackPanel>
~~~

~~~csharp
var group = app.FindFleckNode("form").BindingGroup!;
group.ValidationRules.Add(g =>
    (decimal?)g.GetValue(range, "Start") > (int)g.GetValue(range, "End")!
        ? "起点不能大于终点" : null);
group.BeginEdit();
// 用户按保存时执行
if (!group.CommitEdit())
{
    Console.WriteLine(string.Join(Environment.NewLine, group.ValidationErrors));
}
~~~

`range` 是表单的源对象。规则通过 `GetValue` 或 `TryGetValue` 读取已转换的候选值和未编辑字段的原值。`IsDirty` 表示有未提交的输入。`ValidateWithoutUpdate()` 只校验，`UpdateSources()` 写回并保留编辑会话，`CommitEdit()` 写回并结束会话，`CancelEdit()` 撤销会话并刷新目标。支持 `IEditableObject` 的模型会收到相应的编辑通知。

转换或规则校验失败时所有草稿保留。写入时出现异常或同步的字段验证错误，组会尝试按相反顺序恢复源属性。业务 setter 产生的外部副作用、异步返回的错误和跨对象事务须由应用处理。DevTools 的属性面板显示实际组名、触发器、待提交状态和优先级路径。

需要整组校验时，保存操作应调用组的提交接口。逐个调用 `UpdateSource` 或 `ui_node_update_source` 只提交对应的字段，后一个字段失败时不会撤销前一个字段。若同一属性有多个编辑器，组会比较转换后的提议值，遇到冲突时拒绝写入。切换优先级候选或替换路径中的对象会使旧草稿失效。

### C、C++ 与 C# 共用的绑定行为

原生层负责解析路径、选择可用候选、追踪编辑对象、处理写回时机和执行分组提交。各语言适配器把源属性映射到原生值。C 使用读写回调，C++ 支持模板访问器和 `std::optional<T>`，C# 负责 CLR 的类型转换、通知订阅和 `IEditableObject` 生命周期。滑块通过 `UI_VALUE_DOUBLE` 传递小数。写回 C++ 的 `float` 时，超出范围或非零值转换成零会被拒绝。

在 C 中，普通绑定与优先级绑定共用 `ui_binding_candidate`。以下示例假定 `label` 和模型 `model` 属于同一个应用。

~~~c
ui_binding_candidate inputs[2] = {0};
inputs[0].path = "Rows/Name";
inputs[1].path = "SavedName";
ui_priority_binding_options priority = {
    sizeof(priority), 1, UI_PROPERTY_TEXT, 2, inputs, NULL, "暂无数据", "未命名", NULL
};
ui_result status = ui_node_bind_priority_options(label, model, &priority);
~~~

普通绑定调用 `ui_node_bind_model_options`。显式选择 `UI_UPDATE_PROPERTY_CHANGED` 时将 `flags` 设为 `UI_BIND_TRIGGER_SPECIFIED`，以便在组内立即写回。用 `ui_node_binding_state` 查询当前生效的路径。C 的展平路径可在 getter 中调用 `ui_model_set_property_state`，用 `UI_PROPERTY_STATE_NULL` 表示末端空值，用 `UI_PROPERTY_STATE_UNRESOLVED` 表示中间对象不可用。替换末端属性的所属对象时应更新接收者版本并发送属性通知，避免旧输入写入新对象。

C++ 使用 `<sunfleck/binding.hpp>`。下面的 `root` 是包含两个整数字段编辑器的表单节点。保留 `group` 以便多次调用同一组规则。

~~~cpp
using namespace sunfleck;
auto expression = label.setBinding(UI_PROPERTY_TEXT,
    PriorityBinding{Binding("Rows/Name"), Binding("SavedName")}.source(model));
auto active = expression.activePath();
auto group = root.setBindingGroup("Edit");
group.addValidationRule([&](const BindingGroup& values) -> std::string {
    if (values.getValue<int>(model, "Start") > values.getValue<int>(model, "End")) {
        return "起点不能大于终点";
    }
    return {};
});
group.beginEdit();
// 保存时调用 group.commitEdit()，取消时调用 group.cancelEdit()。
~~~

C 从 `ui_binding_group_begin_edit` 开始会话。可通过 `ui_binding_group_validate_without_update`、`ui_binding_group_update_sources`、`ui_binding_group_commit_edit`、`ui_binding_group_cancel_edit` 操作整组。在 `UI_GROUP_VALIDATING` 回调中调用 `ui_binding_group_get_value` 读取提议值，返回的字符串在本次操作期间有效。用 `ui_binding_group_set_error` 提供错误说明并返回失败码。没有跨字段规则时可将回调和上下文均传入 `NULL`。单个属性可以通过 `ui_model_set_property_validator` 注册无副作用的预校验，校验期间不会调用业务 setter。

### 标量集合的单选

原生 C 的 `ListView`、`ComboBox` 可从纯文本集合按字符串选择。通过 `ui_collection_splice_models` 提供行模型时，标量 `SelectedItem` 默认匹配行的 `Value` 属性，指定 `ui_binding_candidate.selected_value_path` 或 C++ 的 `Binding::selectedValuePath` 可改为按行键匹配。相同键出现多次时保留已选中的那一项。清空选择时原生 setter 收到 `UI_VALUE_MODEL` 和空的 `model`，C++ 的 `std::optional<T>` 会还原为空。不可空源可以通过属性校验拒绝空值。

#### C# 示例

例如，页面的 `Numbers` 为 `ObservableCollection<int>`，`Config` 为允许延迟赋值的配置对象，`Config.SelectedNumber` 为可读写的 `int?`。以下控件默认双向同步选中值。

```xml
<ComboBox ItemsSource="{Binding Numbers}"
          SelectedItem="{Binding Config.SelectedNumber}"/>
```

- `SelectedItem` 绑定元素的原始 CLR 值。标量 `T` 和 `T?` 可以互相匹配，`object` 可以接收装箱后的值。不会按标签或格式化文本匹配，也不会在不同数值类型之间隐式转换。
- `null` 表示未选择。需要清空选择时，建议使用可空属性。清空不会把不可空整数改成 `0`。空字符串仍是可选的字符串值。
- 初次按值选择时取第一个相等项。用户选中其他相等项后，刷新和移动会尽量保留该行。需要在模型中区分相同值的不同位置时，可在支持索引的控件上绑定 `SelectedIndex`，或改用具有独立身份的对象行。
- 集合暂时没有匹配项时，通知集合后续加入匹配值可恢复选择。删除已选项且没有相等项时，双向绑定会清空可空属性。只读属性可用 `Mode=OneWay`。

### 按行属性选择与反向转换

```xml
<ComboBox ItemsSource="{Binding Cities}" SelectedValuePath="Id"
          SelectedValue="{Binding CityId, Mode=TwoWay}"/>
<TextBox Text="{Binding Price, Converter=PriceText, Mode=TwoWay}"/>
```

`CityId` 保存所选行的 `Id`。键按原始类型和值匹配，清空选择时可空属性收到 null。一个控件选择使用 `SelectedItem` 或 `SelectedValue`。为单输入转换器注册正向和反向委托后，在页面显式指定 `TwoWay`。

```csharp
model.AddConverter<decimal, string>("PriceText",
    price => price.ToString("N2"),
    text => decimal.Parse(text));

combo.SetBinding(Sunfleck.Elements.ComboBox.SelectedValueProperty,
    new Binding("CityId") { Source = model, SelectedValuePath = "Id" });
```

### 手工创建属性适配器

```csharp
using (var properties = app.CreatePropertyModel(viewModel))
{
    app.LoadFleck(xml, properties);
    app.OpenWindow();
    app.Run();
}
```

适配器导出可读取且可装箱的公开非索引属性。双向写入要求公开且非 `init` 的 setter。通知空名称时跳过未使用的属性，通知未导出的属性会忽略。调试快照和 `Describe()` 都提供 `clrType`、`itemModel`、`itemValueType` 等声明信息，暂时断开的路径列在 `unresolvedPaths` 中。

也可不使用反射：`app.CreatePropertyModel().Add("Count", () => count)`，为可写属性传入 setter；AddCommand 注册命令。需要手动刷新时调用 NotifyPropertyChanged。getter/setter 异常沿现有托管回调桥接，在同步调用或 Poll 返回后传播，不穿过 C ABI。

适配器保活委托并管理事件订阅，Dispose 自动退订；App.Dispose 会释放未手动释放的适配器。创建、绑定和释放在 UI 线程执行。完整实现见 [C# 计数器](https://github.com/wvfeng/sunfleck-samples/blob/v1.3.4/counter/csharp/fleck/Program.cs)。

## 线程、批量更新与异步命令

模型通知和控件访问在 UI 线程执行。后台任务（包括原生 Async 命令）通过 `ui_app_post`、C++ `app.post`／`app.invokeAsync` 或 C# `app.Post`／`app.InvokeAsync` 投递更新。命令使用原业务对象，不复制模型。C# 普通模型的后台 PropertyChanged 仍自动排队，在 UI 线程读取属性；这不保证业务模型本身线程安全，推荐把模型修改和通知一起投递到 UI 线程。

队列最多 1024 项，Poll 单次平台等待上限 16 ms。投递成功后队列接管上下文，执行或取消时在 UI 线程释放；投递失败仍由调用方释放。应用销毁前必须停止并等待后台投递者，不能使用已经失效的 App 句柄。C# 对 Post 与 Dispose 的本地互斥不能代替业务任务取消。

BeginUpdate/EndUpdate 可嵌套，在最外层 EndUpdate 合并重复通知。通知不会自动发现计算属性依赖，例如修改 Count 后应显式通知依赖它的 CanIncrement。无变化的值不会重复设置目标。单个目标转换失败时保留其原值并返回错误；通知批次不是业务数据事务，其他有效目标可以更新。setter 应先校验再修改数据。

### Async 命令与中途通知

[Toolkit 异步命令](#标准命令与单选行)在 UI 线程发起并直接跟踪返回的任务。无需再包一层 `App.CreateAsyncCommand`。下面的后台调度规则适用于 C、C++ 及 C# 的 `Sunfleck.Command`。

Fleck 的 CommandMode 支持 Sync（省略时的默认值）和 Async；同步命令在 UI 线程执行，异步命令在后台执行。Async 必须绑定异步命令；异步命令也不能显式切换为 Sync，以免 UI 线程等待后台任务时阻塞 UI 投递。纯代码节点可调用 `ui_node_set_command_mode`、`Node.setCommandMode` 或 C# `Node.SetCommandMode`，其 Default 模式遵循注册命令的类型。

同一命令实例默认 SingleFlight：运行期间重复触发会忽略；同一模型的其他命令、UI 属性通知和 TwoWay 写回仍然可用。不同命令同时访问同一资源时由业务层协调。`ui_model_is_running`／C++ `PropertyModel::running` 仅观察该模型绑定的命令，不锁住整个模型。

UI 回调直接修改原模型并通知绑定。已完成的修改不会因后续异常或取消自动回滚；需要事务语义时由业务自行实现。OneTime 不接收后续通知；已经解绑的目标也不接收。短于一帧的中间状态可能合并。包含正在执行命令的 Fleck 页面暂缓热刷新，命令结束后继续应用排队的页面变更。

**C# 原生命令**可以用返回 Task 的委托创建。

```csharp
using (var command = app.CreateAsyncCommand(async cancellationToken =>
{
    await Task.Delay(100, cancellationToken); // 可替换为实际 I/O
    await app.InvokeAsync(() =>
    {
        model.Count++;
        properties.NotifyPropertyChanged(nameof(model.Count));
    });
}))
{
    properties.AddCommand("Increment", command);
    app.LoadFleck(xml, properties);
    app.OpenWindow();
    app.Run();
}
```

委托从后台开始，框架不安装 UI SynchronizationContext，`await` 后不会自动回到 UI 线程。`InvokeAsync(Action, CancellationToken)` 在 UI 线程调用时立即执行，否则排队；返回的 Task 表示 UI 回调完成，回调异常通过该 Task 传播。命令内的 `InvokeAsync`／`Post` 自动继承当前命令的取消信号（跨 await 有效），也可以显式传入额外令牌。取消尚未开始的回调会跳过它；已开始执行的回调不会被强行中断。不要在 UI 线程同步等待后台命令。

`Command.Cancel()` 在 UI 线程请求取消，`Command.IsRunning` 查询状态。未处理的业务异常在 Poll 的 UI 线程传播；被命令捕获处理的异常不会再次上报。完整最小案例见 [tests/development/fixtures/legacy-demos/counter](https://github.com/wvfeng/sunfleck-core/blob/v1.3.5/tests/development/fixtures/legacy-demos/counter/README.md)。

**C++** 生成绑定调用原模型的方法，支持无参数或接受 `sunfleck::CancellationToken`；模型可以不可复制并持有系统资源。例如模型保存 `App& app_`：

```cpp
void increment(sunfleck::CancellationToken token)
{
    // 执行耗时操作，并在适当位置检查 token.cancelled()。
    token.throwIfCancelled();
    app_.invokeAsync([this] {
        ++count_;
        changed_.notify("count");
    }, token).get(); // 这里只能在后台线程等待
}
```

`invokeAsync` 返回 `std::future<void>`，取消未执行回调时以 `Error(UI_CANCELLED)` 结束；不能在 UI 线程对它 `.get()`。`post` 不等待。当前原生命令执行线程的投递默认继承取消信号，额外工作线程应显式传递 token；token 是借用句柄，仅在本次 execute 回调返回前有效，子任务须在返回前结束。页面保持原通知订阅，TextSource 也可使用，但必须在 UI 线程访问。异常由 `page.takeError()` 获取。

**C** 使用 `ui_command_create_async` 和 **version=2** 的 `ui_async_command_options`：`execute(context, token)` 在后台操作原对象；可选 `cancel(context)` 和 `completed(context, result)` 在 UI 线程执行。通过 `ui_app_post_cancellable` 投递 UI 更新，`ui_cancellation_requested` 检查取消，`ui_command_cancel` 请求取消。完成回调可以处理正常结果、错误或取消；销毁命令时不再调用 completed。投递的 release 回调即使取消也会执行，负责释放上下文。C 回调不得抛出异常。完整示例见 [C 计数器](https://github.com/wvfeng/sunfleck-samples/blob/v1.3.4/counter/c/fleck/main.c)。

销毁命令、绑定模型、页面或 App 会请求取消相关工作、取消待执行的 UI 回调，再等待工作结束。最后一个窗口关闭时也请求取消；独立窗口仍存活时不会关闭整个 App 的调度。业务应把 CancellationToken 传入可取消的 I/O，或检查取消标记；框架不会强行终止不配合取消的线程，也不会自动替换按钮文案。原模型／资源必须活到命令结束；未绑定模型的独立命令须在释放其业务资源前显式销毁。`App.CreateAsyncCommand` 将 Task 的生命周期桥接到原生工作线程，每次活动命令占用一个原生工作线程。标准 Toolkit 适配器直接跟踪 Task。

这是一次破坏性 API 调整：删除旧 prepare/read/commit/release 快照协议和 `PropertyModel.CreateAsyncCommand`，不保留兼容入口。C# 改用 `App.CreateAsyncCommand`；C 使用 v2 结构；C++ 模型不再要求复制／赋值。旧二进制与托管绑定不能混用，必须一起重新编译；原生入口拒绝 v1 结构。

## 文本集合

在 UI 线程上给属性模型启用文本集合后，Fleck 可通过 `{Binding Count}` 显示项数，通过 `{Binding Revision}` 观察内容或顺序变化。集合还提供 `CurrentItem`、`CurrentPosition`、`IsCurrentBeforeFirst` 和 `IsCurrentAfterLast`。C 用 `ui_collection_get_current` 读取位置和稳定的项标识，用 `ui_collection_move_current_to_position` 按位置导航，也可按标识或前后顺序导航。返回码表示操作是否成功，输出参数 `on_item` 表示导航是否到达有效项。C++ 使用 `currentPosition()` 和 `moveCurrentToPosition(index)`。导航到边界时，首项之前的位置为 -1，末项之后的位置为 Count。空集合的两个边界标志均为真。

```csharp
using (var rows = app.CreatePropertyModel())
{
    var names = new System.Collections.ObjectModel.ObservableCollection<string> { "甲", "乙" };
    rows.ObserveTextCollection(names);
    app.LoadFleck("<Window xmlns='urn:sunfleck:v1'><TextBlock Text='{Binding Count}'/></Window>", rows);
    names.Add("丙");  // 页面显示 3
    names.Move(2, 0); // 丙保留项目 ID，Revision 增加
    app.OpenWindow();
    app.Run();
}
```

C 使用 `ui_model_enable_text_collection`、`ui_collection_splice`、`ui_collection_move`，C++ 对应 `enableTextCollection`、`spliceItems`、`moveItems`。移动目的索引按移除原区段后的列表计算。每个新增项获得独立 ID，包括同名项和替换项。无效索引或 UTF-8 会拒绝整批修改。集合提交后，绑定刷新错误仍会报告给调用方。C# 观察源的增删、替换、移动和重置须在 UI 线程发出，模型释放时解除订阅。

文本集合可用作 ItemsControl、ListView、ComboBox、TabView、NavigationView、MenuBar 和 ToolBar 的 ItemsSource。模型属性 `Rows` 返回已启用集合的模型时，页面可写 `<ListView ItemsSource="{Binding Rows}"/>`。Fleck 绑定在下一轮 Poll 呈现更新。ListView 使用等高文本行，根据视口和滚动位置生成容器。检查器的 `items.count`、`firstRealized` 和 `realized` 分别表示项目总数、首个容器索引和当前容器数量。C/C++ 生成行句柄在该行离开实现范围、删除或换源后失效，业务层应保存项目 ID。选择跟随同一项目，删除选中项后选取原索引处的后继，删除末项则选取前一项。

使用 `SpliceModels` 可为每个项目附加同一 App 内的属性模型。下面的模板绑定项目模型上的 `Caption`，项目属性通知会更新已经呈现的行。

```xml
<ListView ItemsSource="{Binding Rows}">
  <ListView.ItemTemplate>
    <DataTemplate><Border><TextBlock Text="{Binding Caption}"/></Border></DataTemplate>
  </ListView.ItemTemplate>
</ListView>
```

需要独立的显示顺序时，可在另一个属性模型上调用 C# `view.SetCollectionView(rows, CollectionSort.Ascending, "in")`。筛选按标签执行区分大小写的子串匹配，排序按 UTF-8 字节序，标签相同的项目保留源顺序。源模型继续接受编辑，视图只读，筛选和排序保留项目 ID。

若排序键是行模型的十进制属性，C 可用 `ui_collection_set_decimal_view(view, rows, "Reading", UI_COLLECTION_ASCENDING, "")`，C++ 可用 `view.setDecimalView(rows, "Reading")`。视图仍按标签筛选，按 `Reading` 的数值稳定排序。通知排序键变更后，同一项目会移动到新位置并保留身份。

可编辑选择器 `EditableChoice` 使用独立的筛选视图。输入文字时保留上次确认的选择，按方向键高亮候选，按 Enter 确认。限定选择模式下，重名候选需要明确选择。允许自由输入时，可确认不对应任何行的文本。按 Esc 或把焦点移出组件会取消草稿。

只读视图支持按完整标签分组。调用 `SetGroupByLabel(true)` 后，`GroupCount` 和 `GetGroup(i)` 给出各组标签、起始索引和项数。组的顺序按筛选、排序后的首次出现位置决定。组内维持原相对顺序，源集合变更后重算范围。

ItemsPanel 控制项目排列。ItemsControl 可以在 ItemsControl.ItemsPanel 中放置一个空的 StackPanel 或 WrapPanel，Orientation 支持 Horizontal 和 Vertical。StackPanel 默认纵向，WrapPanel 默认横向。间距 Spacing 设置在 ItemsControl 上。ItemsControl 会创建全部项目，适合短列表。

ListView 默认纵向排列。下面的 UniformGrid 把数据项按行排成三列，最后一行允许留空。Columns 取值为 1 到 1024。滚动按固定行高计算，视口只创建可见行及少量缓冲行。选择索引仍按集合顺序计算。UniformGrid 只用在 ListView.ItemsPanel 内。

ItemContainerStyle 设置集合生成的容器外观。ListView 和 ComboBox 的 TargetType 为 ListItem，DataGrid 为 DataGridRow，TreeView 为 TreeItem，ItemsControl 为 TextBlock，TabView 和 NavigationView 为 TabItem，MenuBar 和 ToolBar 为 ContentPresenter。静态子元素可直接设置 Style。容器样式支持外观 Setter、BasedOn、DynamicResource 和触发器。容器上的本地值优先。

ItemContainerStyleSelector 的 Path 指向字符串属性，省略 Path 时使用项目标签。StyleCase 按 Value 精确匹配。Value 最长为 128 个 UTF-8 字节，不能为空、重复或包含斜杠。未命中时采用 ItemContainerStyle，未设默认样式时清除旧样式。字段发生变化后，模型应发送属性通知。下例中的文件夹和普通文件使用不同的容器透明度和内容模板。

ListView、ItemsControl、TreeView、ComboBox、TabView、NavigationView、MenuBar 和 ToolBar 的 `ItemTemplateSelector` 接受带 `Key` 的 DataTemplate。省略 `Path` 时按项目标签精确匹配。指定 `Path="Kind"` 后，框架读取每项数据上下文中的字符串属性 Kind，同名文件和目录也能使用不同模板。

```xml
<Window xmlns="urn:sunfleck:v1">
  <ListView Id="files" ItemContainerStyle="{StaticResource NormalRow}">
    <ListView.Resources>
      <Style Key="NormalRow" TargetType="ListItem">
        <Setter Property="Opacity" Value="0.85"/>
      </Style>
      <Style Key="FolderRow" TargetType="ListItem" BasedOn="{StaticResource NormalRow}">
        <Setter Property="Opacity" Value="1"/>
      </Style>
    </ListView.Resources>
    <ListView.ItemContainerStyleSelector Path="Kind">
      <StyleCase Value="Folder" Style="{StaticResource FolderRow}"/>
    </ListView.ItemContainerStyleSelector>
    <ListView.ItemsPanel><UniformGrid Columns="3"/></ListView.ItemsPanel>
    <ListView.ItemTemplateSelector Path="Kind">
      <DataTemplate Key="Folder">
        <TextBlock Text="directory"/>
      </DataTemplate>
    </ListView.ItemTemplateSelector>
    <ListView.ItemTemplate>
      <DataTemplate><TextBlock Text="file"/></DataTemplate>
    </ListView.ItemTemplate>
  </ListView>
</Window>
```

选择器未命中时，依次尝试显式 ItemTemplate、按 DataType 匹配的隐式模板、项目文字。可用 `ui_model_set_data_type(item, "Entry")` 为项目模型设置一次稳定的类型键。框架从宿主向上查找最近的匹配资源。下面的声明可放在 Window 的第一个子元素位置。

```xml
<Window.Resources>
  <DataTemplate DataType="Entry">
    <TextBlock Text="{Binding Name}"/>
  </DataTemplate>
</Window.Resources>
```

C 接口 `ui_node_set_item_template_selector` 和 C++ 方法 `setItemTemplateSelector` 可覆盖声明式选择规则。回调接收用户上下文、项目标识、标签、模型指针和输出键指针。返回 UI_OK 并写入已注册的模板键，空键指针表示未命中。键字符串至少保留到下一次调用。调用方负责保持上下文有效，回调期间禁止重入应用。重新注册可刷新外部条件，传入空回调和空上下文可恢复声明式规则。注册失败时保留原选择器。
没有数据上下文的文本项在指定 Path 时走回退。对象必须提供指定的字符串属性。属性变更后调用 `ui_model_notify_property_changed`，框架在下一次 Poll 时重新选择模板，保留项目容器。选择结果相同时复用已有内容。

C# 使用 `PropertyModel.SetDataType("Entry")` 注册类型。调用 `Node.SetItemTemplateSelector(context => context.Model == folder ? "Folder" : null)` 可以按模型选择模板。回调可读取 Identity、Label、Model。传入 null 注销选择器。C++ 使用 `PropertyModel::setDataType` 和 `Node::setItemTemplateSelector`。

默认情况下，模型任一字段变化都可能重新调用 SDK 选择器。若选择只依赖 Kind 和 Status，可在宿主上调用 C# `node.SetSelectorDependencies("Kind", "Status")`、C++ `node.setSelectorDependencies({"Kind", "Status"})` 或 C 的 `ui_node_set_selector_dependencies(node, paths, 2)`。同一宿主请列出所有相关回调依赖的字段，传空列表恢复默认。普通绑定仍按自己的路径更新。声明式选择器直接使用 Path，无需重复登记。

回调可以读取注册选择器的宿主。C 在回调内调用 `ui_current_template_selector_context()`，C++ 使用 `Node::currentTemplateSelectorContext()`。返回的指针只在本次回调期间有效，`host` 是宿主，`column` 是表格中从零开始的绝对列索引，普通项目使用 `UINT32_MAX`。C# 通过 `context.Host` 和 `context.ColumnIndex` 读取，非表格回调的列索引为 null。

### ItemsControl 的外观与项目位置

在目标为 ItemsControl 的 ControlTemplate 里放置一个空的 `<ItemsPresenter/>`。框架把生成的容器或手写子项放在此处。标题和外框只出现在视觉树中，逻辑树仍从 ItemsControl 直接访问各项。呈现器不能带属性或内容，需要设置边距或行列时，用 Border 或其他布局容器包裹它。

将下面的外观保存为 ItemsFrame.fleck，注册为模板资源。

```xml
<ControlTemplate xmlns="urn:sunfleck:v1" Namespace="urn:demo" Class="Demo.ItemsFrame" TargetType="ItemsControl">
  <Border Padding="8" CornerRadius="8" Background="#14788898">
    <StackPanel Spacing="6">
      <TextBlock Text="处理步骤" FontWeight="Bold"/>
      <ItemsPresenter/>
    </StackPanel>
  </Border>
</ControlTemplate>
```

在页面上用 Template 引用外观。ItemsPanel 和 Spacing 仍由 ItemsControl 设置。使用数据时，移除手写子项并绑定 ItemsSource。

```xml
<Window xmlns="urn:sunfleck:v1" xmlns:demo="urn:demo">
  <ItemsControl Template="demo:ItemsFrame" Spacing="10">
    <ItemsControl.ItemsPanel><WrapPanel/></ItemsControl.ItemsPanel>
    <TextBlock Text="构建"/>
    <TextBlock Text="校验"/>
    <TextBlock Text="发布"/>
  </ItemsControl>
</Window>
```

### 容器样式触发器

下面的文件列表用动态资源 RowOpacity 设置普通行的透明度。行模型的 Busy 为 true 时，透明度变为 0.6。禁用列表或单独禁用某一行后，该行的透明度变为 0.3。恢复启用后，框架根据当前 Busy 和资源值重新显示。

```xml
<Window xmlns="urn:sunfleck:v1">
  <ListView ItemsSource="{Binding Files}" ItemContainerStyle="{StaticResource FileRow}">
    <ListView.Resources>
      <Resource Key="RowOpacity" Value="1"/>
      <Resource Key="BusyOpacity" Value="0.6"/>
      <Style Key="FileRow" TargetType="ListItem">
        <Setter Property="Opacity" Value="{DynamicResource RowOpacity}"/>
        <Style.Triggers>
          <DataTrigger Binding="{Binding Busy}" Value="true">
            <Setter Property="Opacity" Value="{DynamicResource BusyOpacity}"/>
          </DataTrigger>
          <Trigger Property="IsEnabled" Value="false">
            <Setter Property="Opacity" Value="0.3"/>
          </Trigger>
        </Style.Triggers>
      </Style>
    </ListView.Resources>
  </ListView>
</Window>
```

DataTrigger 从每个项目的模型读取属性。修改 Busy 后要发送属性通知。Trigger 检查容器属性，MultiTrigger 要求所有 Condition 同时成立。多个触发器同时设置同一属性时，后声明的规则优先。基础 Setter 和触发器中的 Setter 都可以使用固定外观值或 `{DynamicResource 键名}`。例如更新 BusyOpacity 会立即影响忙碌的行。资源不存在时跳过这一项，继续采用其他生效的规则或基础值。切换样式时会移除旧规则和资源引用，滚动回来的项目会读取当前值。

### SDK 容器样式选择器

在声明了容器样式的控件上，可以分别注册内容模板和容器样式回调。上面的文件列表示例中，下面的 C# 回调让标签以斜杠结尾的项目使用 FolderRow 样式。

```csharp
var files = app.FindFleckNode("files");
files.SetItemContainerStyleSelector(context =>
    context.Label.EndsWith("/", StringComparison.Ordinal) ? "Folder" : null);
```

返回值对应 StyleCase 的 Value（Folder），样式资源键为 FolderRow。注册期间由回调决定匹配值，返回 null 或未声明的值时使用 ItemContainerStyle。调用 files.SetItemContainerStyleSelector(null) 恢复 Path 或标签匹配。回调抛出异常导致注册失败时，原回调仍然有效。

C 使用 ui_node_set_item_container_style_selector，C++ 使用 Node::setItemContainerStyleSelector。回调参数、字符串生命周期和 UI 线程约束与项目模板选择器相同。两种选择器可独立替换或移除。外部条件变化时，重新注册回调即可刷新已显示项目。

### 选中项、页签和工具栏模板

以下模板用于 ItemsSource 生成的项目。静态页面可以继续直接声明 ListItem、TabItem 或按钮。

| 控件 | ItemTemplate | 独立模板 | ItemContainerStyle 的 TargetType |
| --- | --- | --- | --- |
| ComboBox | 下拉选项 | SelectionBoxItemTemplate 显示当前选中项 | ListItem |
| TabView | 页签标题 | ContentTemplate 显示当前页正文 | TabItem |
| NavigationView | 导航项标题 | ContentTemplate 显示当前页正文 | TabItem |
| MenuBar、ToolBar | 菜单或工具的完整内容 | 在模板内放置可交互控件并绑定命令 | ContentPresenter |

```xml
<StackPanel>
  <ComboBox ItemsSource="{Binding Projects}">
    <ComboBox.ItemTemplate>
      <DataTemplate><TextBlock Text="{Binding FullName}"/></DataTemplate>
    </ComboBox.ItemTemplate>
    <ComboBox.SelectionBoxItemTemplate>
      <DataTemplate><TextBlock Text="{Binding Name}"/></DataTemplate>
    </ComboBox.SelectionBoxItemTemplate>
    <ComboBox.SelectionBoxItemTemplateSelector Path="Kind">
      <DataTemplate Key="Draft"><TextBlock Text="草稿"/></DataTemplate>
    </ComboBox.SelectionBoxItemTemplateSelector>
  </ComboBox>
  <TabView ItemsSource="{Binding Projects}" Height="180">
    <TabView.ItemTemplate>
      <DataTemplate><TextBlock Text="{Binding Name}"/></DataTemplate>
    </TabView.ItemTemplate>
    <TabView.ContentTemplate>
      <DataTemplate><TextBlock Text="{Binding Description}"/></DataTemplate>
    </TabView.ContentTemplate>
    <TabView.ContentTemplateSelector Path="Kind">
      <DataTemplate Key="Draft"><TextBlock Text="尚未发布"/></DataTemplate>
    </TabView.ContentTemplateSelector>
  </TabView>
  <ToolBar ItemsSource="{Binding Actions}">
    <ToolBar.ItemTemplate>
      <DataTemplate><Button Text="{Binding Name}" Command="{Binding Execute}"/></DataTemplate>
    </ToolBar.ItemTemplate>
  </ToolBar>
</StackPanel>
```

ComboBox 的选中项和下拉项使用独立的视觉对象。选择顺序为 SelectionBoxItemTemplateSelector、SelectionBoxItemTemplate、下拉项已匹配的模板，最后显示项目文字。收起区域作为预览，点击它会打开下拉框。

TabView 与 NavigationView 共用页签模型。将示例中 TabView 标签和属性元素的前缀一同换成 NavigationView 即可使用左侧导航布局。切换页面保留标题，只实例化当前页的正文。需要跨页保留的编辑状态应放在项目模型中。正文选择器未命中时使用 ContentTemplate，再查找按数据类型注册的隐式模板。

五个控件均支持 ItemTemplateSelector 和 ItemContainerStyleSelector。C# 可使用 SetItemTemplateSelector、SetSelectionBoxItemTemplateSelector 和 SetContentTemplateSelector 选择相应的模板键。传入 null 可恢复声明式选择。C 与 C++ 分别使用 ui_node_set_selection_box_item_template_selector 和 setSelectionBoxItemTemplateSelector 设置收起区域的选择器。

### 单内容模板

ContentControl、ContentPresenter、Button 和 Expander 可以呈现一个对象。下面的 Selected 是页面模型上的对象属性。文件夹显示带边框的名称，其他对象使用默认模板。将 Selected 设为空并通知属性变化后，框架会移除旧内容。

```xml
<Window xmlns="urn:sunfleck:v1">
  <ContentControl Id="details" Content="{Binding Selected}">
    <ContentControl.ContentTemplateSelector Path="Kind">
      <DataTemplate Key="Folder">
        <Border Padding="8"><TextBlock Text="{Binding Name}"/></Border>
      </DataTemplate>
    </ContentControl.ContentTemplateSelector>
    <ContentControl.ContentTemplate>
      <DataTemplate><TextBlock Text="{Binding Name}"/></DataTemplate>
    </ContentControl.ContentTemplate>
  </ContentControl>
</Window>
```

Content 使用单向绑定。模板内的 Name 和选择器的 Kind 都从 Selected 对象读取。Kind 必须是字符串。省略 Path 时，选择器按内容文本匹配。普通文本和单个静态子节点仍可直接使用，静态子节点不能和内容模板同时声明。

选择器未命中时，优先采用 ContentTemplate。没有默认模板时，框架按模型的 DataType 从当前控件向外查找隐式模板。仍未命中时显示原文本，没有文本的对象显示为空。模型身份和模板都没有改变时，框架保留原有可视节点。

C# 使用 details.SetContentTemplateSelector(context => context.Label == "Folder" ? "Folder" : null) 覆盖声明式匹配。回调返回已声明的 Key，返回 null 使用回退规则。传入空回调恢复声明式选择。C++ 和 C 对应的接口为 setContentTemplateSelector 和 ui_node_set_content_template_selector。回调中的 Identity 是内容模型的调试标识，没有模型时为零。

### 组合控件模板与内容模板

Button、ContentControl 和 Expander 可以同时使用 Template 和 ContentTemplate。先将下面的 ControlTemplate 注册为独立 Fleck 资源。模板中的 ContentPresenter 决定内容位置。需要显示动态模板内容时，控件模板必须包含一个空的 ContentPresenter。

```xml
<ControlTemplate xmlns="urn:sunfleck:v1" Namespace="urn:demo" Class="Demo.ActionFace" TargetType="Button">
  <Grid>
    <Border Background="#D8EAF8" Opacity="{TemplateBinding IsMouseOver}" IsHitTestVisible="false"/>
    <Border Background="#95C6EB" Opacity="{TemplateBinding IsPressed}" IsHitTestVisible="false"/>
    <ContentPresenter/>
  </Grid>
</ControlTemplate>
```

在页面中引用已注册的 ActionFace。使用 fleckc 编译页面时，通过 `--resource ActionFace.fleck` 传入上面的模板文件。切换 Selected 时，框架只更新呈现器中的内容。按钮的点击和键盘交互仍由 Button 处理。

```xml
<Window xmlns="urn:sunfleck:v1" xmlns:demo="urn:demo">
  <Button Template="demo:ActionFace" Content="{Binding Selected}">
    <Button.ContentTemplate>
      <DataTemplate><TextBlock Text="{Binding Name}"/></DataTemplate>
    </Button.ContentTemplate>
  </Button>
</Window>
```

内置控件模板使用 `TemplateBinding` 单向读取宿主的属性或状态。模板中的本地值优先，清除本地值后恢复宿主的最新值。

| 来源 | 可用状态 |
| --- | --- |
| 支持控件模板的内置控件 | IsEnabled、IsMouseOver、IsFocused、IsKeyboardFocusWithin |
| 支持按下交互的控件 | IsPressed |
| CheckBox、RadioButton、ToggleButton、Switch | IsChecked |
| Expander | IsExpanded |
| ListItem | IsSelected |

`IsFocused` 表示焦点在宿主本身，`IsKeyboardFocusWithin` 也包括焦点在其子元素内的情况。这些布尔状态可绑定到 Visibility、Opacity、IsEnabled 或 IsHitTestVisible。Visibility 在 Visible 和 Hidden 间切换，Opacity 取 1 或 0。

宿主和模板子元素都支持某项外观属性时，可在同名属性间传值。当前支持 Padding、CornerRadius、Opacity、Visibility、IsHitTestVisible、ClipToBounds、Foreground 和 FontSize。下面的选中背景读取宿主的圆角，透明度随选中状态切换。

```xml
<ControlTemplate xmlns="urn:sunfleck:v1" Namespace="urn:demo" Class="Demo.ToggleFace" TargetType="ToggleButton">
  <Grid>
    <Border Background="#332688B0" CornerRadius="{TemplateBinding CornerRadius}"
            Opacity="{TemplateBinding IsChecked}" IsHitTestVisible="false"/>
    <ContentPresenter/>
  </Grid>
</ControlTemplate>
```

Expander 的 Template 只定义正文外观，标题和展开方向仍由原生控件处理。折叠时保留正文节点，重新展开时可以继续使用原内容。

### TreeView 层级模板

HierarchicalDataTemplate 使用 ItemsSource 绑定子集合。复合标题可以包含布局和多个绑定。节点展开后才生成子项，折叠后保留标题。标题中的 `{TemplateBinding IsExpanded}` 读取所属节点的展开状态。遍历树数据时使用逻辑树，复合标题只出现在视觉树中。

```xml
<TreeView ItemsSource="{Binding Roots}">
  <TreeView.ItemTemplate>
    <HierarchicalDataTemplate ItemsSource="{Binding Children}">
      <StackPanel Orientation="Horizontal">
        <TextBlock Text="{Binding Name}"/>
        <TextBlock Text="{Binding Status}"/>
      </StackPanel>
    </HierarchicalDataTemplate>
  </TreeView.ItemTemplate>
</TreeView>
```

### DataGrid 行与单元格

DataGrid 为数据源中的可见记录生成 DataGridRow。它只能由表格生成，不能直接写成子元素或用 CreateNode 创建。迁移旧页面时，将表格行样式的 TargetType 从 ListItem 改为 DataGridRow。若该样式也供 ListView 使用，请为表格单独定义样式。

行模板使用单格 Grid，直接子元素中必须有且只有一个空的 DataGridCellsPresenter。它代表框架生成的可见列。装饰可放在呈现器前后。DataGridTemplateColumn.CellTemplate 读取行模型，列上的 Binding 指定排序字段。没有 Binding 的模板列不提供排序。此处示例使用模型集合，纯文字 provider 不提供模型字段。

```xml
<StackPanel>
  <StackPanel.Resources>
    <Style Key="TaskRow" TargetType="DataGridRow">
      <Setter Property="Opacity" Value="0.95"/>
    </Style>
  </StackPanel.Resources>
  <DataGrid SelectionMode="Multiple" ItemsSource="{Binding Rows}" ItemContainerStyle="{StaticResource TaskRow}">
    <DataGrid.RowTemplate>
      <Grid>
        <Border Width="3" HorizontalAlignment="Left" Background="#1682A7"
                Visibility="{TemplateBinding IsSelected}" IsHitTestVisible="false"/>
        <DataGridCellsPresenter/>
      </Grid>
    </DataGrid.RowTemplate>
    <DataGrid.Columns>
      <DataGridTextColumn Header="名称" Width="180" Binding="{Binding Name}"/>
      <DataGridTemplateColumn Header="状态" Width="120" Binding="{Binding Status}">
        <DataGridTemplateColumn.CellTemplateSelector Path="Status">
          <DataTemplate Key="Failed"><TextBlock Text="失败" Foreground="#C43228"/></DataTemplate>
        </DataGridTemplateColumn.CellTemplateSelector>
        <DataGridTemplateColumn.CellTemplate>
          <DataTemplate><Border><TextBlock Text="{Binding Status}"/></Border></DataTemplate>
        </DataGridTemplateColumn.CellTemplate>
        <DataGridTemplateColumn.CellEditingTemplate>
          <DataTemplate><TextBox Text="{Binding Status, Mode=TwoWay}"/></DataTemplate>
        </DataGridTemplateColumn.CellEditingTemplate>
        <DataGridTemplateColumn.CellEditingTemplateSelector Path="Status">
          <DataTemplate Key="Failed">
            <Border Background="#FFE9E6">
              <TextBox Text="{Binding Status, Mode=TwoWay}"/>
            </Border>
          </DataTemplate>
        </DataGridTemplateColumn.CellEditingTemplateSelector>
      </DataGridTemplateColumn>
    </DataGrid.Columns>
  </DataGrid>
</StackPanel>
```

### 动态列、选中集合和层级行

`Header` 和 `Width` 从 DataGrid 的数据上下文读取，列上的 `Binding`、单元格模板和 `RowDepthPath` 从每行的模型读取。以下示例中 `Rows` 和 `Chosen` 是两个独立的模型集合，行模型导出字符串 `Name`、`Status` 和整数 `Depth`。

```xml
<DataGrid ItemsSource="{Binding Rows}" SelectionMode="Multiple"
          SelectedItems="{Binding Chosen, Mode=TwoWay}" RowDepthPath="Depth">
  <DataGrid.Columns>
    <DataGridTemplateColumn Header="{Binding View.NameTitle}"
                            Width="{Binding NameWidth, Mode=TwoWay}" Binding="{Binding Name}">
      <DataGridTemplateColumn.CellTemplate>
        <DataTemplate><TextBlock Text="{Binding Name}"/></DataTemplate>
      </DataGridTemplateColumn.CellTemplate>
    </DataGridTemplateColumn>
    <DataGridTextColumn Header="状态" Binding="{Binding Status}" Width="Auto"/>
    <DataGridTextColumn Header="说明" Binding="{Binding Name}" Width="*"/>
  </DataGrid.Columns>
</DataGrid>
```

- 语言切换时通知表头字段变化，或调用 C++ `grid.setColumnHeader(0, caption.c_str())`。单独改表头保留单元格模板、编辑模板和选择器。使用 `setGridColumns` 会替换整组列。
- 固定宽度为逻辑像素，最小 16，0 表示隐藏。`Auto` 测量标题和已实现的可见单元格，滚动时可能改变。`*` 和 `2*` 按权重分配剩余宽度。运行时用 `setColumnSize(1, "2*")` 切换。宽度绑定接受整数、数值、长度或字符串，默认单向。拖动列边界改为固定宽度，显式 TwoWay 会写回可写字段。
- `grid.onGridChanged(handler, context)` 同步通知列宽、排序和选择变化。列索引从 0 开始。回调只读取事件参数，修改控件请延后执行。C# 使用 `OnGridChanged`，C 使用 `ui_data_grid_set_changed_handler`。
- `SelectedItems` 默认双向同步可修改的集合内容，可以绑定只读的集合引用。按行模型实例匹配，纯文本行按标签匹配。要区分同名行，请为每行提供不同模型实例。C++ `selectedItems()` 和 `setSelectedItems(ids)` 使用源集合内的行身份，与排序后的索引无关。
- 普通表格省略 `RowDepthPath`。层级行使用先序排列的扁平集合，首行深度 0，往下最多增加一级，最大深度 128。点击箭头或调用 `setRowExpanded(identity, false)` 折叠子树。排序只重排同级行，折叠时多选集合保留隐藏行。

动态行默认使用 Single 单选。示例设置 SelectionMode="Multiple"，初始没有选中行。点击一行切换该行的选中状态，其他行保持原样。排序和滚动保留选择，移出集合的行会取消选择，更换数据源会清空选择。C# 使用 grid.IsRowSelected(identity)，C++ 使用 grid.isRowSelected(identity)，C 使用 ui_data_grid_is_selected。传入当前集合中的行身份，不能传显示位置。

状态列按字符串字段 Status 选择模板。Failed 使用红色文字，其他值使用 CellTemplate。字段变更后由模型通知刷新。选中行通过 TemplateBinding 显示左侧色条。IsSelected、IsMouseOver、IsEditing、IsEnabled、IsFocused 和 IsKeyboardFocusWithin 可以单向绑定到 Visibility、Opacity、IsEnabled 或 IsHitTestVisible。布尔值映射到 Visible 或 Hidden、1 或 0。使用 Hidden 可以保持行内布局不变。

在声明了带键模板的列上，也可以通过 SDK 覆盖字段选择规则。C 调用 `ui_data_grid_set_cell_template_selector` 和 `ui_data_grid_set_cell_editing_template_selector`，C++ 调用 `setCellTemplateSelector` 和 `setCellEditingTemplateSelector`。列索引不会因横向滚动或隐藏而改变。下面的 C# 写法假设第 2 列分别声明了 Special 和 Custom 两个模板键。

```csharp
grid.SetSelectorDependencies("Kind");
grid.SetCellTemplateSelector(1, context => context.Model == specialRow ? "Special" : null);
grid.SetCellEditingTemplateSelector(1, context => context.Model == specialRow ? "Custom" : null);
```

返回空键时继续查找该列的默认模板。传入 null 回调恢复 Path 规则。更改编辑选择器仅影响下一次编辑。用 `Width="0"` 隐藏列，或调用 `grid.SetColumnWidth(1, 0)`。恢复时指定至少 16 的宽度。隐藏正在使用模板编辑器的列前请先提交或取消。

### 单元格提交与取消

点击带编辑模板的单元格可进入编辑。行获得焦点后按 Enter 进入第一个可见的可编辑模板列。`CellEditingTemplateSelector` 在进入编辑时匹配字符串字段，未命中时使用 `CellEditingTemplate`。每个编辑模板必须有且只有一个显式声明 `Mode=TwoWay` 的可写绑定。文本使用 `TextBox.Text`，布尔值使用 `CheckBox.Value` 或 `ToggleButton.Value`，数值使用 `SpinBox.Value` 或 `Slider.Value`。其他绑定默认只读。

| 触发方式 | 写回行为 |
|---|---|
| 编辑器失焦 | 可编辑的 `DataGridTextColumn` 和普通编辑模板在失焦时提交。模板中声明了 `UpdateSourceTrigger=Explicit` 的编辑器保留草稿，单纯切换焦点不会写回 |
| 按 Enter 或显式提交单元格 | 校验待提交的草稿并写回。已提交的值不会因后续失焦或 `Poll` 再次写回 |
| 触发按钮命令、快捷键命令或指针命令 | 执行命令前先提交当前窗口及模态范围内可见单元格的待写回值，包括 `Explicit` 草稿。直接触发按钮也能读取最新值，无需先手动移焦或调用 `Poll` |
| 按 Esc 或显式取消单元格 | 丢弃待提交的草稿，从模型重新读取当前值，清除该次输入的转换错误。取消不会撤销已经成功写入模型的值 |

例如，整数源值为 `11` 时输入 `12x` 并触发保存，命令不会执行，模型仍为 `11`，编辑器保留 `12x` 供修正。再次提交仍会失败。改成 `12` 再保存，命令读到 `12`，属性只写入一次。C# 可用 `input.GetValidation(PropertyTarget.Text)` 查看状态、错误代码 `invalid_source_value` 和消息。提交多个单元格时，某项失败会阻止命令执行，先前已经写回的其他单元格仍保留已提交的值。

对已生成的行可调用 C 的 `ui_data_grid_begin_edit`、C++ 的 `beginCellEdit` 或 C# 的 `BeginCellEdit` 进入模板编辑，传入从零开始的绝对列索引。对返回的编辑器调用 `ui_data_grid_finish_edit(input, 1)`、`input.finishCellEdit(true)` 或 `input.FinishCellEdit(true)` 提交，传入 `0` 或 `false` 取消。转换失败时 C 返回 `UI_ERROR_INVALID_ARGUMENT`，编辑器仍可用。成功提交或取消后，下一次 `Poll` 恢复显示模板，旧编辑器句柄随之失效。

`DataGrid` 通过 `DataGrid.Columns` 中的 `DataGridTextColumn` 配置 `Binding`、`Header` 和 `Width`。省略列定义时从对象模型的标量属性生成列。可写字符串、整数、浮点数、十进制数和布尔值支持单元格提交或取消。十进制列按数值排序，升序将空值排在最前，`2` 排在 `10` 前，相等的 `1.00` 与 `1` 保留源顺序。排序键通知会在 `Poll` 时更新行序。

### 定位尚未生成的单元格

`ListView` 和 `DataGrid` 绑定 `ItemsSource` 后，可以先保存目标的集合身份，再请求滚动。下例的 `rows` 是表格使用的 `PropertyModel`，第 21 列允许编辑。

```csharp
var identity = rows.GetItem(900).Identity;
grid.RevealItem(identity, 20, RevealMode.Edit);
```

列号是从零开始的绝对序号。只需滚动时用 `RevealMode.Only`，给可交互的行或单元格设置焦点用 `RevealMode.Focus`。定位整行时省略列号或传 `uint.MaxValue`。同一个宿主只保留最后一次请求。

请求发出后，`RevealStatus` 为 `Pending`。下一次可见布局按最新排序查找身份，生成目标后再聚焦。移除或筛掉目标时返回 `Unavailable`。成功后用 `GetRealizedItem(identity, 20)` 读取当前单元格，布局和集合变化后请重新查找。C 和 C++ 的请求入口分别为 `ui_node_reveal_item` 和 `revealItem`。

`OnScrollChanged` 可监听偏移、视口和内容范围的变化。回调中直接读取 `change.Metrics` 快照。判断是否到达底部时，比较逻辑像素值 `Top` 和 `MaxTop`。若只关心用户滚动，可检测 `change.Changes.HasFlag(ScrollChange.User)`，避免把程序定位或内容缩短后的偏移修正当作用户操作。

## 反向绑定与多字段编辑

需要让输入框保留自己的初始值、只在提交时更新模型时，可以用 `OneWayToSource`。

```xml
<TextBox Id="quantity" Text="{Binding Quantity, Mode=OneWayToSource, UpdateSourceTrigger=Explicit}"/>
```

页面初始化或切换 DataContext 时不会把默认值写进模型。提交时调用 `UpdateSource`。要将一段输入拆回多个字段，可使用双向 `MultiBinding`，由反向转换器给出每个字段的值。测试时应覆盖其中一个字段校验失败时的整体回滚。详见[写回规则与示例](https://github.com/wvfeng/sunfleck-core/blob/v1.3.5/docs/reverse-binding.md)。

## 格式、范围与验证

页面资源保留组件、模板、多文件位置、布局和显式默认值；版本迁移见 [SDK 迁移](https://github.com/wvfeng/sunfleck-core/blob/v1.3.5/docs/sdk-migration.md)。TextBinding、独立 BindingMode/TextFormat 和裸命令名不再解析。旧文本源 API 仍可用于纯代码控件或作为新属性模型的数据源适配。

普通子节点继承有效 DataContext。子树可绑定父模型的模型引用作为新上下文，再用子模型的属性名绑定叶子节点。显式设置空上下文会截断继承，清除局部值后恢复继承。组件还支持 Self 和 TemplatedParent。内建属性可绑定到点分模型路径，例如 `Selected.Caption`。`Selected` 为空时保留订阅，收到赋值通知后再解析 `Caption`。C# 可用下面的模型注册代码声明多输入转换，页面通过 `{Binding Display}` 读取结果。这里使用的单向转换结果只读。任一输入路径中断时暂停调用转换器，路径恢复后重新计算。见 [DataContext 与属性继承](property-system.md)。

```csharp
model.AddConverter("Label", values => $"{values[0]}: {values[1]}")
     .AddMultiBinding("Display", "Label", "Prefix", "Selected.Caption");
```

C 使用 `ui_model_add_converter` 和 `ui_model_add_multi_binding` 注册相同计算。输入顺序与注册时一致，一个输入可以用于单值转换。Fleck 的单值形式是 `{Binding Caption, Converter=Label}`，所注册的转换器须接受一个输入。多个输入按声明顺序传入同一模型注册的转换器。

```xml
<TextBlock.Text>
  <MultiBinding Converter="Label">
    <Binding Path="Prefix"/>
    <Binding Path="Selected.Caption"/>
  </MultiBinding>
</TextBlock.Text>
```

使用 `{Binding Text, ElementName=input}` 可读取同一名称作用域内的内建属性，使用 `{Binding FontSize, RelativeSource=FindAncestor, AncestorType=StackPanel}` 可读取最近匹配祖先的属性。C++ 生成页面可在业务模型的 `configureConverters(PropertyModel&)` 中注册转换器。

[属性专项测试](https://github.com/wvfeng/sunfleck-core/blob/v1.3.5/tests/property_bindings.cpp) 对照 XML、生成 C/C++、二进制页面的模型结果与 Headless 像素，覆盖多属性、格式、TwoWay、失焦提交、通知合并、不可复制模型的异步执行、跨线程投递、解绑及错误输入。[托管属性测试](https://github.com/wvfeng/sunfleck-devtools/blob/v1.3.4/tests/csharp/PropertyBindingTests.cs) 验证标准通知接口、后台事件、委托保活、异常与退订；[异步命令测试](https://github.com/wvfeng/sunfleck-devtools/blob/v1.3.4/tests/csharp/AsyncCommandTests.cs) 覆盖原资源、独立命令、异常重试、取消与关闭。


### 组件绑定

组件公开属性支持字符串、布尔、整数、浮点数、命令和模型引用。`DataContext` 默认继承调用方，清空或替换后会重新连接内部绑定；双向绑定使用 `RelativeSource=TemplatedParent` 访问模板所属控件。模型和命令由所属 App 管理，组件解绑时不会销毁业务对象。

组件公开属性的绑定按声明类型匹配。`StringFormat` 和 `UpdateSourceTrigger=LostFocus` 用于内部视觉节点的文本绑定；直接绑定自定义属性时不支持这两个选项，校验器会报告错误。需要格式化显示或失焦编辑时，将绑定写在 UserControl 或 ControlTemplate 的 TextBlock/TextBox 上。

C++ `UserControl::Subscription` 和 C# `Subscribe` 返回的订阅对象可在页面刷新或 App 销毁后安全释放。C 的普通数字订阅标识随组件失效；需要独立释放时使用 `ui_component_subscribe_scoped` 和 `ui_component_subscription_destroy`。仍在使用的控件、模型和节点句柄必须遵守各自的所属 App 与 UI 线程约束。
