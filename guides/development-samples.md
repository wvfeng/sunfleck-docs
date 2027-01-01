# 1.3.5 示例操作指南

以下路径相对于 Samples 仓库。请先安装 Core SDK 1.3.5，设置 `SunfleckSdkRoot`。使用 CMake 构建根工程后，从构建目录启动 C++ 程序。C# 用 `dotnet run --project 项目目录`。所有程序均支持 `--test` 无窗口检查。

## 报价单

启动 `form_editor` 或 `dotnet run --project form_editor`。C++ 和 C# 使用同一份 MainWindow.fleck。

1. 输入 Compute，按 Enter 确认。EditableChoice 只接受列表内的选项。输入文字时仍保留上次选择，方向键移动高亮，Esc 取消。若有重名项，请明确选中其中一项。
2. 用 DatePicker 选起始日期，用内嵌 Calendar 选结束日期。手动输入采用 yyyy-MM-dd，按 Enter 确认。日期不带时区，两端都计费。
3. 将日期设为 2024-02-28 至 2024-02-29，日价输入 0.10，数量取 2。点 Save quote，合计应为 USD 0.40。结束日期早于开始日期时无法覆盖已保存的报价。点 Revert 恢复上次保存的值。

页面用命名容器挂载这三个代码控件。NumericBox 则可直接写入 Fleck。显示位数不限制原值精度，示例在保存时另行检查最多两位小数。金额只在内存中保存。另见[数值与日期](bindings.md#numericbox-十进制编辑)。

## 服务编辑器与库存

`toolkit` 的顶部名称修改立即同步。选中服务后，PriorityBinding 优先显示所选服务名，取消选择后回到编辑对象。底部容量限制是单独的 BindingGroup。将最小值改到 20，最大值保留 10，点击 Save，应保留输入并阻止保存。再把最大值改到 30 即可一起提交。Revert 丢弃本次修改。存在未提交的限制时关闭窗口，程序会提示先保存或撤销。

`mvvm-cpp` 和 `mvvm-csharp` 展示 62 行服务。编辑 Unit price 后按 Enter 写回或按 Esc 撤销。点击 Sort by unit price，确认数值 2 排在 10 之前。清空原选择，选择靠下的行，滚动回顶部后点击 Find first selection。程序使用行身份和绝对列号定位，重新排序不会把目标改成索引处的另一行。参考[单元格编辑](bindings.md#单元格提交与取消)。

## 桌面交互

启动 `desktop_interaction` 或 `dotnet run --project desktop_interaction`。

| 操作 | 预期行为 |
|---|---|
| 按 F8，再按 Tab | 预览阶段拦截 F8，焦点移入文本框并全选。移焦时提示更新。 |
| 按住拖动按钮移出边界再松开 | 指针捕获期间继续显示坐标，释放后清除捕获。 |
| 拖入文本或文件，先离开再重新投放 | 进入时预览是否可复制。离开清除反馈，最终投放才显示文本或首个路径。示例不读取文件内容。 |
| Windows 桌面调整窗口尺寸或跨屏移动 | 标题下方显示客户区像素尺寸、DPI 和窗口状态。其他平台保留通用输入示例。 |
| 请求关闭 | 先延迟关闭，再选 Keep editing 继续编辑，或选 Discard and close 完成关闭。 |

无窗口测试注入键盘、指针和拖入事件。系统输入法、文件管理器拖放及跨屏 DPI 变化需要在真实桌面检查。浏览器接入见 [Web 支持清单](web-api-support.md)。
