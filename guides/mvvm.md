# Sunfleck 强类型绑定入门

使用 1.3.4 SDK 时，可在计数器入门后继续试用[报价单、服务编辑器、库存表格与桌面交互](development-samples.md)。下方带版本标签的链接保留发布时的示例。

从计数器开始，再按需要添加行模型、选择、命令和验证。以下命令从 `docs` 根目录运行，使用同一套 1.3.4 桌面 SDK 和 `fleckc`。Windows 下使用带 C++ 工具链的开发者 PowerShell。C# 需要 .NET 10，C++ 需要 C++20、CMake 3.25+ 和 Ninja。

## 运行第一个页面

```powershell
$env:SunfleckSdkRoot = (Resolve-Path ../sdk/local/windows-x64).Path
dotnet run --project site/tutorials/csharp-fleck -c Release
```

关闭窗口后可运行 C++ 版。

```powershell
cmake -S site/tutorials/cpp-fleck -B out/hello -G Ninja -DCMAKE_BUILD_TYPE=Release "-DCMAKE_PREFIX_PATH=$env:SunfleckSdkRoot"
cmake --build out/hello
./out/hello/HelloSunfleck.exe
```

两个窗口都从 `Count: 0` 开始。点击 **+1** 后应显示 `Count: 1`。网页的「快速开始」直接读取这两个项目的源文件。

- **C#** 在 [项目文件](../site/tutorials/csharp-fleck/HelloSunfleck.csproj) 里引用 CommunityToolkit.Mvvm，声明 `SunfleckBindingPage` 后导入 SDK 的 `Sunfleck.props`。在 [模型](../site/tutorials/csharp-fleck/Program.cs) 上使用 `partial`、`[ObservableProperty]` 和 `[RelayCommand]`。[页面](../site/tutorials/csharp-fleck/main.fleck) 绑定生成的 `Count` 和 `IncrementCommand`。加载前调用一次 `app.RegisterFleckBindings()`，页面适配器要保留到窗口关闭。
- **C++** 在 [CMake 工程](../site/tutorials/cpp-fleck/CMakeLists.txt) 用 `sunfleck_compile_page` 同时生成页面和绑定头。在 [模型定义](../site/tutorials/cpp-fleck/main.cpp) 之后包含生成头。[页面](../site/tutorials/cpp-fleck/main.fleck) 绑定计算属性 `caption` 和带整数参数的命令 `increment`。计数达到 10 时按钮禁用。详见 [C++ MVVM 使用指南](cpp-mvvm.md)。按 App、模型、页面的顺序创建对象，析构时页面先退订。
- **C** 可用 [编译页面的示例](../site/tutorials/c-fleck) 直接调用生成的加载函数。需要动态数据时使用 [C 属性接口](bindings.md)。

## 让选中行控制按钮

[服务编辑器](https://github.com/wvfeng/sunfleck-samples/tree/v1.3.4/toolkit) 用上方表格选择一个服务，点击 **Edit selected** 将该对象放入编辑器。清空选择会禁用按钮。下方的多选集合独立保留。运行 `dotnet run --project ../samples/toolkit` 即可试用。

```xml
<Button Content="Edit selected" Command="{Binding EditCommand}"
        CommandParameter="{Binding Selected}"/>
```

1. 在窗口声明 `Model="vm:Desktop"` 和对应的 `xmlns:vm`。表格用 `ItemsSource="{Binding View}"`、`ItemModel="vm:Service"` 和 `SelectedItem="{Binding Selected}"`。列内的 `Name` 属于行模型，选择和命令属于窗口模型。
2. C# 的 `Selected` 是可写的 `Service?`。给 `Edit(Service? service)` 标注 `[RelayCommand(CanExecute = nameof(CanEdit))]`。参数变化时自动重查条件，其他依赖属性可用 `[NotifyCanExecuteChangedFor(nameof(EditCommand))]`。示例通过 `Action` 暴露当前命令，方便演示运行中替换命令，固定命令可直接用上面的写法。
3. C++ 使用 `sunfleck::SelectedItem<Service> selected{view}`。仅需执行时保留普通成员函数。有启用条件时使用 `RelayCommand` 并用 `dependsOn` 声明依赖。多选参见 [C++ 库存](https://github.com/wvfeng/sunfleck-samples/tree/v1.3.4/mvvm-cpp) 和 [C# 库存](https://github.com/wvfeng/sunfleck-samples/tree/v1.3.4/mvvm-csharp)，同一表格只绑定一种选择。
4. 文本框用 `Text="{Binding Editor.Name, Mode=TwoWay}"`。切换 `Editor` 后，绑定会解除旧对象订阅。输入空名称可检查验证状态，再输入有效名称可清除错误。

## 根据任务选择 API

| 任务 | 实现方法 |
| --- | --- |
| 异步执行和取消 | [C# 计数器](https://github.com/wvfeng/sunfleck-samples/tree/v1.3.4/counter/csharp/fleck) 在首次加载前注册 `IAsyncRelayCommand` 适配器，任务从 UI 线程开始，令牌传给 I/O。[C++ 计数器](https://github.com/wvfeng/sunfleck-samples/tree/v1.3.4/counter/cpp/fleck) 使用 `AsyncRelayCommand`、`CommandMode="Async"`，后台完成后经 `app.invokeAsync` 更新模型。两版计数达到 10 时都会禁用按钮。 |
| 排序、过滤、分组 | 为同一数据源创建独立 `CollectionView<T>`。批量更改用 `DeferRefresh()` 或 `deferRefresh`，C++ 行通知自动更新视图，独立属性用 `observe` 声明。普通字段需显式通知或刷新。选择跟随仍可见的行对象。参见[视图与验证](bindings.md#视图与验证)。 |
| 表单验证 | C# 使用 `INotifyDataErrorInfo` 或 Toolkit 的 `ObservableValidator`。C++ 使用 `addRule` 自动校验，也可用 `setError` 手动设置。控件用 `ValidationStates` 展示反馈。裁剪项目按[服务模型](https://github.com/wvfeng/sunfleck-samples/blob/v1.3.4/toolkit/Program.cs)保留参与验证的属性元数据。 |
| 定位错误 | C++ 见 [SFCPP 编译诊断](cpp-mvvm.md#编译诊断)。C# 先看 [FLK101、FLK102、FLK103](bindings.md#c-构建期检查和生成适配器)，依次检查路径、可写性和命令类型。对注册类型应把所有相关页面纳入构建。动态页面可继续使用未注册的反射模型。 |
| 修改成员名 | 在路径目标段上执行 F12 或查找引用，再预览重命名。Toolkit 会定位到字段或方法。C++ 需要编译数据库，重载不唯一时会拒绝修改。详见[安全重命名](bindings.md#从-fleck-安全重命名)。 |
| 检查性能与发布 | [绑定统计和 Native AOT](bindings.md#裁剪和-native-aot) 用于核对反射回退、行复用和发布结果。运行 `dotnet run --project ../samples/toolkit -- --test` 可查看统计。 |

## 资源和热更新

[展厅](https://github.com/wvfeng/sunfleck-samples/tree/v1.3.4/showcase/csharp) 在构建时检查绑定，运行时加载 `showcase.flkb`。XML 和二进制页面均可用 `CommandParameter="dialog"` 传固定字符串。使用 `CommandParameter="{Binding Selected}"` 可传选中的行对象。旧版运行库如报告 `Invalid component declaration`，请更新原生运行库并使用配套的 `fleckc`。

[计数器宿主](https://github.com/wvfeng/sunfleck-samples/blob/v1.3.4/counter/csharp/fleck/CounterHost.cs) 常规运行时读取构建生成的 `.flkb` 和源码映射。使用 `--watch-fleck` 时直接读页面源文件并允许动态解析成员。新增绑定路径后，重新构建再验证发布版本。
