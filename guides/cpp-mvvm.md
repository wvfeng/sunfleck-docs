# C++ MVVM 使用指南

使用 [Core 1.2.1](https://github.com/wvfeng/sunfleck-core/releases/tag/v1.2.1) 的 C++20 头文件、原生库和 `fleckc`。已有 1.2.0 项目升级时请成套替换，并重新生成页面绑定。C++ 异步命令依赖新增的 `ui_command_set_started`。

## 先运行计数器

从 Docs 仓库根目录执行。Windows 请使用 Visual Studio 开发者终端，并将 SDK 路径换成本机解压目录。

```powershell
cmake -S site/tutorials/cpp-fleck -B out/hello -G Ninja -DCMAKE_BUILD_TYPE=Release "-DCMAKE_PREFIX_PATH=D:/SDK/Sunfleck"
cmake --build out/hello
./out/hello/HelloSunfleck.exe
```

点击 **+1**，文字从 `Count: 0` 变为 `Count: 1`。达到 10 后按钮禁用。[工程](../site/tutorials/cpp-fleck/CMakeLists.txt)用 `sunfleck_compile_page` 生成资源和绑定头。[入口](../site/tutorials/cpp-fleck/main.cpp)先定义模型再包含生成头。依次创建 App、模型和页面，让页面先于模型析构。

[页面](../site/tutorials/cpp-fleck/main.fleck)将计数器的两个职责拆开。标题只读，按钮将模型中的整数传给命令。

```xml
<TextBlock Text="{Binding caption}"/>
<Button Content="+1" Command="{Binding increment}" CommandParameter="{Binding step}"/>
```

以下片段使用 `#include <sunfleck/fleck_page.hpp>` 和 `using namespace sunfleck;`。只测试模型时可单独包含 `commands.hpp` 和 `validation.hpp`，见[无窗口契约测试](https://github.com/wvfeng/sunfleck-core/blob/v1.2.1/tests/mvvm_contracts.cpp)。

## 计算属性和批量更新

```cpp
class Order : public ObservableObject {
public:
    ObservableProperty<int> price{3}, quantity{1};
    int total() const { return price.value() * quantity.value(); }
    Order() { dependsOn("total", price, quantity); }

    void load() {
        batchUpdate([&] {
            price = 8;
            quantity = 2;
            quantity = 4;
        });
    }
};
```

`total` 是普通的只读 getter。构造时声明依赖，输入变化时自动通知绑定。若模型自己调用 `setProperty(field, value, "price")`，可以改用 `dependsOn("total", "price")` 监听具名通知。

`batchUpdate` 立即写值，在当前线程最外层回调结束时合并同一属性的重复通知。上例只通知一次 `total`，读取结果为 32。回调抛出异常也会派发已发生的变更，数据不会回滚。集合的结构事件单独处理，批量更改视图条件请用 `deferRefresh`。在最终模型实例上注册依赖和验证规则，复制数据不会复制观察者。

## 强类型命令和选择

原有 `sunfleck::RelayCommand` 继续支持无参函数和 `CommandParameter`。需要类型检查时使用 `sunfleck::mvvm::RelayCommand<T>`。执行和判断可用性共用参数检查。缺少参数、类型不匹配或整数越界时，命令禁用且不执行。

| 参数来源 | 命令类型 |
| --- | --- |
| `CommandParameter="export"` | `mvvm::RelayCommand<std::string>` |
| 绑定整数、布尔、浮点属性 | 对应的 `mvvm::RelayCommand<int>`、`mvvm::RelayCommand<bool>`、`mvvm::RelayCommand<double>` |
| 绑定表格的单选行 | `mvvm::RelayCommand<Product>`，构造时传入表格使用的集合或视图 |

固定字面量 `"1"` 传入字符串。需要数字时请绑定数值属性。下面的模型可同时演示行参数、选择和自动刷新。

```cpp
class Product : public ObservableObject {
public:
    ObservableProperty<int> stock{1};
    ObservableProperty<std::string> category{"Tools"};
};

class Inventory {
public:
    ObservableCollection<Product> products;
    CollectionView<Product> available{products};
    SelectedItem<Product> selected{available};
    mvvm::RelayCommand<Product> sell{
        available,
        [](Product& row) { row.stock = row.stock.value() - 1; },
        [](const Product& row) { return row.stock.value() > 0; }
    };

    Inventory() {
        available.deferRefresh([&] {
            available.observe(&Product::stock, &Product::category);
            available.setFilter([](const Product& p) { return p.stock.value() > 0; });
            available.setSort([](const Product& a, const Product& b) {
                return a.stock.value() < b.stock.value();
            });
            available.setGroupBy([](const Product& p) { return p.category.value(); });
        });
        products.emplaceBack("hammer");
    }
};
```

```xml
<Window xmlns="urn:sunfleck:v1" Model="Inventory">
  <StackPanel>
    <DataGrid ItemsSource="{Binding available}" ItemModel="Product" SelectedItem="{Binding selected}">
      <DataGrid.Columns>
        <DataGridTextColumn Header="Stock" Binding="{Binding stock}"/>
      </DataGrid.Columns>
    </DataGrid>
    <Button Content="Sell" Command="{Binding sell}" CommandParameter="{Binding selected}"/>
  </StackPanel>
</Window>
```

选择一行后点击 **Sell**。库存降至零，行被过滤、选择清空、按钮禁用。命令只接受指定数据源中的行，在回调结束前保留该实体。不要在回调外保存借用引用。额外条件变化时使用 `sell.dependsOn(property)` 或 `sell.notifyCanExecuteChanged()`。多选仍使用 `SelectionCollection<Product>` 和 `SelectedItems`。

## 行变更和增量视图

- 实现 `INotifyPropertyChanged` 的行会被自动订阅。行内独立的 `ObservableProperty` 各自发送事件，请用一次 `observe` 列出影响视图的字段。普通字段改值后调用 `products.notify(index, "stock")`。
- 单行插入、移除、移动和编辑按行更新。排序相同时沿用源顺序。分组键按字符串排序，`groups()` 返回每组的 `key`、`first` 和 `count`。行仍然可见时，移位保留原生行标识和选择。
- 过滤掉的行仍然受监听，满足条件时会重新出现。源集合删除行或视图析构后释放订阅。同一源可以构造多个视图。先声明集合，再声明视图、选择和命令。
- 视图条件依赖外部查询词时，查询词变化后调用 `available.refresh()`。全量重置、复杂范围编辑及多个排序键同时改变时，视图可统一重算并复用匹配的行。比较函数应满足严格弱序，过滤、分组和比较期间不要修改集合。

## 异步执行、取消和错误

```cpp
class Search {
public:
    AsyncRelayCommand run{[](const CommandParameter& value, CancellationToken token) {
        token.throwIfCancelled();
        // 在这里执行后台工作，分段检查 token。用 app.invokeAsync 回到 UI 线程。
    }};
};
```

```xml
<Button Content="Search" Command="{Binding run}" CommandMode="Async"/>
<Button Content="Cancel" Command="{Binding run.CancelCommand}"/>
<TextBlock Text="Working" IsEnabled="{Binding run.IsRunning}"/>
<TextBlock Text="{Binding run.Error}"/>
```

通过 Fleck 发起命令时，原生调度器只启动一个工作任务。在 UI 线程上读取 `run.IsRunning()`、`run.Error()`，或直接绑定以上路径。运行期间同一命令禁止再次启动，取消按钮可用。取消是协作式的，任务退出后才恢复空闲。取消不会产生错误文本，执行失败时 `Error` 显示异常消息，重试时清除。仍可用 `page->takeError()` 取得原异常。

异步参数请使用独立标量，行引用只在同步命令中使用。关闭页面会请求取消并等待工作函数结束。Web 单线程构建不支持这种原生后台工作线程。完整测试见[页面](https://github.com/wvfeng/sunfleck-core/blob/v1.2.1/tests/fixtures/editor.fleck)和[模型](https://github.com/wvfeng/sunfleck-core/blob/v1.2.1/tests/observable_collection.cpp)。

## 声明式验证

```cpp
class Form : public ObservableValidator {
public:
    ObservableProperty<std::string> name;
    Form() {
        addRule("name", name, [](const std::string& text) {
            return text.empty() ? "请输入名称" : "";
        });
    }
};
```

注册规则时立即检查，字段变化后自动验证。按注册顺序展示首条非空错误。将 `TextBox.Text` 双向绑定到 `name`，控件通过 `ValidationStates` 展示反馈。提交前可调用 `validateAll()`，用 `error("name")` 读取提示。保存命令可在条件中检查 `!hasErrors()` 并调用 `save.dependsOn(*this, "hasErrors")`。服务端错误仍可用 `setError` 手动写入或清空。

## 编译诊断

先查看编译器给出的 SFCPP 编号、Fleck 文件位置和模型路径，再修改模型或页面。请重新生成绑定头，不要直接编辑生成文件。

| 编号 | 处理方法 |
| --- | --- |
| SFCPP001 | 检查嵌套路径中间段是否存在且可访问。 |
| SFCPP002 | 为末段提供公开字段或无参 const getter。 |
| SFCPP003 | 双向绑定需要可写字段、同名 setter 或 `setName(value)`。只读控件可显式使用 `Mode=OneWay`。 |
| SFCPP004 | 检查命令对象或成员函数签名。同步方法可接收 `Node`，异步方法可接收 `CancellationToken`，也可以不带参数。 |
