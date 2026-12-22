# 属性绑定与变更通知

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
| Path | 区分大小写的导出名称；允许字母、数字、下划线及点分隔路径，每段不能以数字开头，最长 128 字节 |
| Mode | Default、OneWay、OneTime、TwoWay；默认 Default，由目标属性决定 |
| UpdateSourceTrigger | PropertyChanged（默认）或 LostFocus；只适用于可回写属性 |
| StringFormat | 空或恰好一个 `{0}`；仅用于单向文本显示，格式属于目标绑定 |

字符串选项可用单引号或双引号包围，内部的逗号不分隔选项；反斜杠转义下一个字符。XML 引号还需遵守 XML 实体规则。文本以 `{}` 开头表示后续按字面量处理，例如 `Content="{}{Binding Name}"` 显示 `{Binding Name}`。

| 目标 | 源类型 | 默认模式 |
|---|---|---|
| Button.Content | 字符串、布尔、整数、浮点数，转换为显示文本 | OneWay |
| 支持文字的控件 Text | 同上；TwoWay 要求字符串 | 编辑器 TwoWay，其余 OneWay |
| IsEnabled | 布尔；父容器禁用会同时阻止子控件交互 | OneWay |
| Slider、SpinBox、SplitView 的 Value | 整数或数值为整数的浮点数，0–100 | TwoWay |
| ProgressBar.Value | 同上 | OneWay |
| CheckBox、RadioButton、Switch、ToggleButton 的 Value | 布尔或 0/1 数值 | TwoWay |
| 可交互控件 Command | 同 App 的 Command 引用 | OneWay |

Value 沿用控件已有的整数精度，不会静默截断浮点数。Button.Content 当前只表示文本，不承载任意对象或子控件。TwoWay 需要可写源属性；只读属性可显式指定 OneWay。命令的执行方式与绑定方向独立，C++ 生成页面可保留 `CommandMode="Async"`。

OneWay 已支持“模型变更 → 控件更新”，无需 TwoWay。TwoWay 在此基础上增加“用户编辑控件 → 写回模型”，当前只适用于可编辑的 Text/Value；Button.Content、TextBlock.Text 等显示属性不支持 TwoWay。例如按钮文案应写 `Content="{Binding buttonText, Mode=OneWay}"`，也可省略 Mode。可编辑文本使用 `TextBox.Text="{Binding name, Mode=TwoWay}"`，C++ 模型同时提供 `name()` getter 和 `name(std::string)` setter。

1.1.0 已移除 `SearchBox`。将原有的 Id、Text 绑定和 Command 迁移到单行 `TextBox`，并按需启用提示和清除按钮。旧的 Fleck 二进制资源需要重新编译。

```xml
<TextBox Id="query" PlaceholderText="搜索文件" IsClearButtonEnabled="true"
         Text="{Binding Query, Mode=TwoWay, UpdateSourceTrigger=PropertyChanged}"
         Command="{Binding Search}"/>
```

`PlaceholderText` 默认为空字符串，提示文字不会写入 Text。清除按钮默认关闭，启用后在有内容且空间足够时显示。点击清除会保留输入焦点，遵循 Text 的更新时机，不触发提交命令。两项属性均支持数据绑定和样式。C 使用 `ui_node_set_placeholder_text` 和 `ui_node_set_is_clear_button_enabled`，C++ 使用 `setPlaceholderText` 和 `setIsClearButtonEnabled`，C# 强类型属性与 Fleck 同名。

多行输入统一使用 `<TextBox AcceptsReturn="true" TextWrapping="Wrap"/>`。AcceptsReturn 默认关闭，TextWrapping 只控制排版。若现有内容包含换行，关闭 AcceptsReturn 会失败并保留原文。与单行编辑器共享同一模型字段或文本源时，多行编辑器也不能写入换行。

从 1.0.x 迁移时，将 `TextArea` 改为 `TextBox` 并先设置 AcceptsReturn，再写入多行文本。C 使用 `ui_node_set_accepts_return(editor, 1)`，C++ 使用 `editor.setAcceptsReturn(true)`，C# 强类型 TextBox 使用 `editor.AcceptsReturn = true`，通用 Node 使用 `editor.SetProperty(PropertyTarget.AcceptsReturn, true)`。请重新编译原来的 Fleck 二进制资源。

相同源可使用不同 StringFormat；同一目标属性不能重复声明。Button.Text 与 Button.Content 指向同一内部属性。对节点调用普通 setter 会解除该属性的绑定，其他属性绑定保留；修改源属性才能持续驱动 UI。ClearBinding 解除绑定并保留当前值，UpdateSource 可立即提交等待 LostFocus 的输入。

## Model 的命名空间

在 Window 根节点上，用 XML 前缀声明带命名空间的模型类型。下面两个根节点分别对应 C++ 的 `Example::ViewModels::Desktop` 和 C# 的 `Example.ViewModels.Desktop`。

```xml
<Window xmlns="urn:sunfleck:v1" xmlns:vm="cpp-namespace:Example::ViewModels" Model="vm:Desktop"/>
<Window xmlns="urn:sunfleck:v1" xmlns:vm="clr-namespace:Example.ViewModels" Model="vm:Desktop"/>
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

XML 使用 `ui_app_load_fleck_with_model`，二进制使用 `ui_app_load_fleck_resource_with_model`，生成 C 提供 `<symbol>_with_model`。不使用 Fleck 时可直接调用 `ui_node_bind_property`。完整 C 示例见 [计数器](../../samples/counter/c/fleck/main.c)。

## C++：契约、属性适配与连接

生成器以 Path 对应同名公开字段或无参数 getter；TwoWay 字段自动写回，getter 属性使用同名单参数 setter。绑定字段／方法由 Fleck 声明确定，不需要业务模型重复注册。可读写接口示例：

```cpp
std::string name() const { return name_; }
void name(std::string value)
{
    name_ = std::move(value);
    changed_.notify("name");
}
auto subscribePropertyChanged(sunfleck::PropertyChangedHandler handler)
{
    return changed_.subscribe(std::move(handler));
}
```

模型成员包含 `sunfleck::PropertyChangedEvent changed_`。`NotifiesPropertyChanged` concept 要求 subscribePropertyChanged 接收 handler 并返回 PropertyChangedConnection。模型可以自行实现契约，连接析构必须退订；无需继承框架基类。

`FleckPage` 自动持有连接并在析构时退订。普通模型仍可调用 `page.refresh()` 或 `page.notifyPropertyChanged(path)`。生成器也支持 getter 返回 TextSource 引用；普通属性无需使用 TextSource。通知仅描述属性名称，读取由原生 getter 完成。

构建时运行 `fleckc --format cpp --symbol load_counter main.fleck counter_bindings.hpp`，在模型定义之后包含生成头。生成的 `sunfleck::generated::load_counter::bind(app, model)` 自动创建页面所需的属性适配器及命令，不加载页面或读取 getter，可通过 `bindings->properties().describe("CounterModel")` 导出元数据。`bindings->load(xml)` 加载原始 XML；生成的 `load(app, model, xml)` 合并这两步。原有 `load(app, model)` 继续加载生成的 C 页面。

同步命令方法可以无参数或接受 `sunfleck::Node`；异步方法可以无参数或接受 `sunfleck::CancellationToken`，由 Fleck 的 `CommandMode` 选择。命令所有权、异常桥接、取消和销毁由 `FleckPage` 管理，业务通过 `takeError()` 读取异常。模型必须活到绑定对象销毁后。自动生成只负责适配和命令创建；字段赋值后仍需通知。新增绑定名称或改变命令模式需要重新构建，已有绑定的布局和文本可继续实时刷新。完整用法见 [C++ 独立计数器](../../core/tests/development/fixtures/legacy-demos/counter-cpp/README.md)。

不使用生成器时，PropertyModel 接收类型化 getter/setter：

```cpp
sunfleck::PropertyModel properties(app);
properties.property("name", [&] { return model.name(); },
                    [&](std::string value) { model.name(std::move(value)); });
properties.bind(editor, UI_PROPERTY_TEXT, "name");
properties.notify("name");
```

生成器要求 Path 是 C++ 成员名。点分路径可在 PropertyModel 中按完整名称显式注册，不会自动遍历对象。生成加载器、模型及属性适配器必须早于 App 析构。

## C#：INotifyPropertyChanged

```csharp
using (var properties = app.CreatePropertyModel(viewModel))
{
    app.LoadFleck(xml, properties);
    app.OpenWindow();
    app.Run();
}
```

viewModel 可直接实现 System.ComponentModel.INotifyPropertyChanged。适配器导出支持类型的公开、非索引属性；公开 setter 用于 TwoWay。支持 string、bool、常见有符号整数及 byte/ushort/uint、float/double 和 Sunfleck.Command。通知空名称刷新全部，通知未导出的属性会忽略。

也可不使用反射：`app.CreatePropertyModel().Add("Count", () => count)`，为可写属性传入 setter；AddCommand 注册命令。需要手动刷新时调用 NotifyPropertyChanged。getter/setter 异常沿现有托管回调桥接，在同步调用或 Poll 返回后传播，不穿过 C ABI。

适配器保活委托并管理事件订阅，Dispose 自动退订；App.Dispose 会释放未手动释放的适配器。创建、绑定和释放在 UI 线程执行。完整实现见 [C# 计数器](../../samples/counter/csharp/fleck/Program.cs)。

## 线程、批量更新与异步命令

模型通知和控件访问在 UI 线程执行。后台任务（包括 Async 命令）通过 `ui_app_post`、C++ `app.post`／`app.invokeAsync` 或 C# `app.Post`／`app.InvokeAsync` 投递更新。命令使用原业务对象，不复制模型。C# 普通模型的后台 PropertyChanged 仍自动排队，在 UI 线程读取属性；这不保证业务模型本身线程安全，推荐把模型修改和通知一起投递到 UI 线程。

队列最多 1024 项，Poll 单次平台等待上限 16 ms。投递成功后队列接管上下文，执行或取消时在 UI 线程释放；投递失败仍由调用方释放。应用销毁前必须停止并等待后台投递者，不能使用已经失效的 App 句柄。C# 对 Post 与 Dispose 的本地互斥不能代替业务任务取消。

BeginUpdate/EndUpdate 可嵌套，在最外层 EndUpdate 合并重复通知。通知不会自动发现计算属性依赖，例如修改 Count 后应显式通知依赖它的 CanIncrement。无变化的值不会重复设置目标。单个目标转换失败时保留其原值并返回错误；通知批次不是业务数据事务，其他有效目标可以更新。setter 应先校验再修改数据。

### Async 命令与中途通知

C、C++、C# 共用原生异步命令调度。Fleck 的 CommandMode 支持 Sync（省略时的默认值）和 Async；同步命令在 UI 线程执行，异步命令在后台执行。Async 必须绑定异步命令；异步命令也不能显式切换为 Sync，以免 UI 线程等待后台任务时阻塞 UI 投递。纯代码节点可调用 `ui_node_set_command_mode`、`Node.setCommandMode` 或 C# `Node.SetCommandMode`，其 Default 模式遵循注册命令的类型。

同一命令实例默认 SingleFlight：运行期间重复触发会忽略；同一模型的其他命令、UI 属性通知和 TwoWay 写回仍然可用。不同命令同时访问同一资源时由业务层协调。`ui_model_is_running`／C++ `PropertyModel::running` 仅观察该模型绑定的命令，不锁住整个模型。

UI 回调直接修改原模型并通知绑定。已完成的修改不会因后续异常或取消自动回滚；需要事务语义时由业务自行实现。OneTime 不接收后续通知；已经解绑的目标也不接收。短于一帧的中间状态可能合并。包含正在执行命令的 Fleck 页面暂缓热刷新，命令结束后继续应用排队的页面变更。

**C#** 通过 App 创建异步命令，只需一个返回 Task 的委托：

```csharp
using var command = app.CreateAsyncCommand(async cancellationToken =>
{
    await Task.Delay(100, cancellationToken); // 可替换为实际 I/O
    await app.InvokeAsync(() =>
    {
        model.Count++;
        properties.NotifyPropertyChanged(nameof(model.Count));
    });
});
```

委托从后台开始，框架不安装 UI SynchronizationContext，`await` 后不会自动回到 UI 线程。`InvokeAsync(Action, CancellationToken)` 在 UI 线程调用时立即执行，否则排队；返回的 Task 表示 UI 回调完成，回调异常通过该 Task 传播。命令内的 `InvokeAsync`／`Post` 自动继承当前命令的取消信号（跨 await 有效），也可以显式传入额外令牌。取消尚未开始的回调会跳过它；已开始执行的回调不会被强行中断。不要在 UI 线程同步等待后台命令。

`Command.Cancel()` 在 UI 线程请求取消，`Command.IsRunning` 查询状态。未处理的业务异常在 Poll 的 UI 线程传播；被命令捕获处理的异常不会再次上报。完整最小案例见 [tests/development/fixtures/legacy-demos/counter](../../core/tests/development/fixtures/legacy-demos/counter/README.md)。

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

**C** 使用 `ui_command_create_async` 和 **version=2** 的 `ui_async_command_options`：`execute(context, token)` 在后台操作原对象；可选 `cancel(context)` 和 `completed(context, result)` 在 UI 线程执行。通过 `ui_app_post_cancellable` 投递 UI 更新，`ui_cancellation_requested` 检查取消，`ui_command_cancel` 请求取消。完成回调可以处理正常结果、错误或取消；销毁命令时不再调用 completed。投递的 release 回调即使取消也会执行，负责释放上下文。C 回调不得抛出异常。完整示例见 [C 计数器](../../samples/counter/c/fleck/main.c)。

销毁命令、绑定模型、页面或 App 会请求取消相关工作、取消待执行的 UI 回调，再等待工作结束。最后一个窗口关闭时也请求取消；独立窗口仍存活时不会关闭整个 App 的调度。业务应把 CancellationToken 传入可取消的 I/O，或检查取消标记；框架不会强行终止不配合取消的线程，也不会自动替换按钮文案。原模型／资源必须活到命令结束；未绑定模型的独立命令须在释放其业务资源前显式销毁。C# 当前将 Task 的完整生命周期桥接到原生工作线程，每次活动命令占用一个原生工作线程。

这是一次破坏性 API 调整：删除旧 prepare/read/commit/release 快照协议和 `PropertyModel.CreateAsyncCommand`，不保留兼容入口。C# 改用 `App.CreateAsyncCommand`；C 使用 v2 结构；C++ 模型不再要求复制／赋值。旧二进制与托管绑定不能混用，必须一起重新编译；原生入口拒绝 v1 结构。

## 文本集合

在 UI 线程上给属性模型启用文本集合后，Fleck 可通过 `{Binding Count}` 显示项数，通过 `{Binding Revision}` 观察内容或顺序变化。这两个路径由集合保留，均为只读整数。启用前已注册同名路径会报错。

```csharp
using var rows = app.CreatePropertyModel();
var names = new System.Collections.ObjectModel.ObservableCollection<string> { "甲", "乙" };
rows.ObserveTextCollection(names);
app.LoadFleck("<Window xmlns='urn:sunfleck:v1'><TextBlock Text='{Binding Count}'/></Window>", rows);
names.Add("丙");  // 页面显示 3
names.Move(2, 0); // 丙保留项目 ID，Revision 增加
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

动态行默认使用 Single 单选。示例设置 SelectionMode="Multiple"，初始没有选中行。点击一行切换该行的选中状态，其他行保持原样。排序和滚动保留选择，移出集合的行会取消选择，更换数据源会清空选择。C# 使用 grid.IsRowSelected(identity)，C++ 使用 grid.isRowSelected(identity)，C 使用 ui_data_grid_is_selected。传入当前集合中的行身份，不能传显示位置。

状态列按字符串字段 Status 选择模板。Failed 使用红色文字，其他值使用 CellTemplate。字段变更后由模型通知刷新。选中行通过 TemplateBinding 显示左侧色条。IsSelected、IsMouseOver、IsEditing、IsEnabled、IsFocused 和 IsKeyboardFocusWithin 可以单向绑定到 Visibility、Opacity、IsEnabled 或 IsHitTestVisible。布尔值映射到 Visible 或 Hidden、1 或 0。使用 Hidden 可以保持行内布局不变。

在声明了带键模板的列上，也可以通过 SDK 覆盖字段选择规则。C 调用 `ui_data_grid_set_cell_template_selector` 和 `ui_data_grid_set_cell_editing_template_selector`，C++ 调用 `setCellTemplateSelector` 和 `setCellEditingTemplateSelector`。列索引不会因横向滚动或隐藏而改变。下面的 C# 写法假设第 2 列分别声明了 Special 和 Custom 两个模板键。

```csharp
grid.SetSelectorDependencies("Kind");
grid.SetCellTemplateSelector(1, context => context.Model == specialRow ? "Special" : null);
grid.SetCellEditingTemplateSelector(1, context => context.Model == specialRow ? "Custom" : null);
```

返回空键时继续查找该列的默认模板。传入 null 回调恢复 Path 规则。更改编辑选择器仅影响下一次编辑。用 `Width="0"` 隐藏列，或调用 `grid.SetColumnWidth(1, 0)`。恢复时指定至少 16 的宽度。隐藏正在使用模板编辑器的列前请先提交或取消。

点击带编辑模板的单元格可进入编辑。行获得焦点后按 Enter 进入第一个可见的可编辑模板列。CellEditingTemplateSelector 在进入编辑时匹配字符串字段，未命中时使用 CellEditingTemplate。每个编辑模板必须有且只有一个显式 Mode=TwoWay 的可写绑定。文本使用 TextBox.Text，布尔值使用 CheckBox.Value 或 ToggleButton.Value，数值使用 SpinBox.Value 或 Slider.Value。其他绑定默认只读。框架将写回延迟到提交或失焦。按 Esc 取消，按 Enter 提交。校验失败时保留编辑器并恢复原值。

也可以对已生成的行调用 C 接口 `ui_data_grid_begin_edit`、C++ 的 `beginCellEdit` 或 C# 的 `BeginCellEdit`，传入从零开始的绝对列索引。对返回的输入框调用 `FinishCellEdit(true)` 提交或 `FinishCellEdit(false)` 取消。下一次 Poll 恢复显示模板，旧输入框句柄随之失效。

DataGrid 通过 DataGrid.Columns 中的 DataGridTextColumn 配置 Binding、Header 和 Width。省略列定义时从对象模型的标量属性生成列。可写字符串、整数、浮点数和布尔值支持单元格提交或取消。非法输入恢复原值，`GetValidation(PropertyTarget.Text)` 提供状态、错误代码和消息。行列按视口生成。排序键通知会在 Poll 时更新行序。

## 格式、范围与验证

页面资源保留组件、模板、多文件位置、布局和显式默认值；版本迁移见 [SDK 迁移](../../core/docs/sdk-migration.md)。TextBinding、独立 BindingMode/TextFormat 和裸命令名不再解析。旧文本源 API 仍可用于纯代码控件或作为新属性模型的数据源适配。

普通子节点继承有效 DataContext。子树可绑定父模型的模型引用作为新上下文，再用子模型的属性名绑定叶子节点。显式设置空上下文会截断继承，清除局部值后恢复继承。组件还支持 Self 和 TemplatedParent。内建属性可绑定到点分模型路径，例如 `Selected.Caption`。首次连接时需要能解析叶子类型，替换上级模型后重新订阅。C# 可用下面的模型注册代码声明多输入转换，页面通过 `{Binding Display}` 读取结果。转换结果只读。见 [DataContext 与属性继承](property-system.md)。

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

[属性专项测试](../../core/tests/property_bindings.cpp) 对照 XML、生成 C/C++、二进制页面的模型结果与 Headless 像素，覆盖多属性、格式、TwoWay、失焦提交、通知合并、不可复制模型的异步执行、跨线程投递、解绑及错误输入。[托管属性测试](../../devtools/tests/csharp/PropertyBindingTests.cs) 验证标准通知接口、后台事件、委托保活、异常与退订；[异步命令测试](../../devtools/tests/csharp/AsyncCommandTests.cs) 覆盖原资源、独立命令、异常重试、取消与关闭。


### 组件绑定

组件公开属性支持字符串、布尔、整数、浮点数、命令和模型引用。`DataContext` 默认继承调用方，清空或替换后会重新连接内部绑定；双向绑定使用 `RelativeSource=TemplatedParent` 访问模板所属控件。模型和命令由所属 App 管理，组件解绑时不会销毁业务对象。

组件公开属性的绑定按声明类型匹配。`StringFormat` 和 `UpdateSourceTrigger=LostFocus` 用于内部视觉节点的文本绑定；直接绑定自定义属性时不支持这两个选项，校验器会报告错误。需要格式化显示或失焦编辑时，将绑定写在 UserControl 或 ControlTemplate 的 TextBlock/TextBox 上。

C++ `UserControl::Subscription` 和 C# `Subscribe` 返回的订阅对象可在页面刷新或 App 销毁后安全释放。C 的普通数字订阅标识随组件失效；需要独立释放时使用 `ui_component_subscribe_scoped` 和 `ui_component_subscription_destroy`。仍在使用的控件、模型和节点句柄必须遵守各自的所属 App 与 UI 线程约束。
