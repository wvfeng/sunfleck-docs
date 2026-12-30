# Sunfleck 组件文档

文档应用使用 C++ Wasm SDK，正文和界面使用 Fleck。左侧按用途分组，每个内置组件都有实时示例、可复制的 Fleck 和 API。快速开始分别提供 C、C++ 和 C# SDK 的 Fleck 与纯代码教程。

## 独立构建

本站与 Makers 使用 Core 1.3.4。请准备同一版本的 Wasm SDK 和桌面版 `fleckc`。

DatePicker 和 Calendar 的星期标题由 Core 提供。已发布的 v1.3.4 Wasm SDK 显示英文缩写。验证中文星期标题时，请使用包含该改动的 Core 源码重新构建 Wasm SDK，再构建站点。

在站点中搜索 NumericBox、EditableChoice、DatePicker 或 Calendar，可进入相应控件页。四页均提供实时预览、API 和指南。NumericBox 展示 Fleck 写法，另外三页提供预览所用的 C++ 挂载函数。详见[示例操作指南](../guides/development-samples.md)。

使用 1.3.4 系列 Wasm SDK。准备已激活且与 Wasm SDK 匹配的 Emscripten、Ninja、CMake 3.25+、Python 3.9+，以及同版本桌面 SDK 的 `fleckc`。字体放置方法见 [字体说明](assets/fonts/README.md)。

在 `docs/site` 目录运行以下命令。SDK 和工具链从工作区的 `sdk/local` 读取。

```powershell
$sdk = (Resolve-Path '../../sdk/local').Path
$python = "$sdk/emsdk/python/3.9.2-nuget_64bit/python.exe"
$env:EM_CONFIG = (Resolve-Path "$sdk/emsdk/.emscripten").Path
$env:EM_CACHE = (Resolve-Path "$sdk/emscripten-cache").Path
$env:PATH = "$sdk/bin;$(Split-Path $python);$env:PATH"

./build.ps1 -SdkRoot "$sdk/web-wasm32" -FleckCompiler "$sdk/windows-x64/bin/fleckc.exe" -EmsdkRoot "$sdk/emsdk" -Python $python
& $python -m http.server 8790 --bind 127.0.0.1 --directory out/web
```

打开 [本地预览](http://127.0.0.1:8790/#/Button)。输出目录 `out/web` 可静态部署，ZIP 为 `out/sunfleck-docs.zip`。站点支持 `#/Button` 和 `#/quick` 等深链接。

按 Ctrl+K 或 ⌘K 聚焦搜索框，可输入组件英文名、中文名或分类。窄屏上输入关键词会自动打开目录。API 页在窄屏下只列出属性名，点选属性后可在列表上方查看类型、默认值、声明类型和说明。

可在站点打开 [Icon](http://127.0.0.1:8790/#/Icon)、[Button](http://127.0.0.1:8790/#/Button) 和 [CommandBar](http://127.0.0.1:8790/#/CommandBar) 验证图文命令及溢出菜单。分发站点时请保留 `licenses/Microsoft-Fluent-System-Icons-LICENSE.txt`，打包检查会核对该文件是否存在。

## 加载与更新

首次加载时会显示动画和下载进度。Wasm、中文界面字体和等宽字体并行下载，每个压缩分片最多 512 KiB。浏览器按顺序合并每组分片，通过 `DecompressionStream` 解压，请使用支持该接口的现代浏览器。图片在访问 Image 示例时请求，输入子集以外的文字时才下载完整中文字体。

失败的分片会自动重试一次，再次失败后取消同一资源的其余下载。启动失败时点击「重新加载」，页面保留当前路由和原有参数，并用新的 `_retry` 参数重新请求脚本和资源。请让 CDN 保留这个参数作为缓存键的一部分，以便绕过损坏的缓存。

构建时用 fontTools 生成字体子集。Python 环境缺少固定版本时，CMake 使用 `python -m pip` 将它安装到构建目录内。离线构建见[字体准备和复核](assets/fonts/README.md#构建和校验)。

`index.html` 引用按内容摘要命名的模块目录。脚本、Wasm、字体或图片发生变化后，入口会引用新目录，未变的分片仍可复用。部署时先上传 `assets/` 再切换入口，保留旧页面仍需要的资源。首次从旧站升级时清除 CDN 的首页和 `/index.html` 缓存。请保留 `licenses/`，不要把构建中间目录 `out/runtime` 上传到站点。

- 根路径和 `index.html` 不缓存，`resources.json` 使用前重新验证。只有带摘要的 `assets/` 适合长期缓存。
- `.bin` 分片按原始字节发送，使用 `application/octet-stream`。不要手工标成 `Content-Encoding: gzip`，单片并非独立的 gzip 文件。脚本和 HTML 的 `.gz` 副本仍按正常 HTTP 压缩规则发送。参见 [Nginx 示例](deploy/nginx.conf)。
- `resources.json` 记录入口、各资源解压后的大小、分片文件及 SHA-256。计算首屏二进制下载量时，累加 `payloads` 中 `wasm`、`font`、`mono` 的 `parts[].bytes`。完整分发包还包含后备字体和许可文件。

## EdgeOne Makers 部署

关联 `sunfleck-docs` 仓库后，将 Makers 的根目录设为 `site`，框架预设选「其他」或「自定义」。[edgeone.json](edgeone.json) 指定安装命令 `true`、编译命令 `npm run build` 和输出目录 `out/makers/site/web`。如果控制台要求填写这些字段，使用相同的值。

构建命令在 Linux x86_64 上运行，需要 Bash、curl、tar、Node.js 和带 pip 的 Python 3.9+。运行前需确保 GitHub 上已有对应标签和 `Sunfleck-SDK-web-wasm32.tar.gz`。脚本下载 Core `v1.3.4` 的 Wasm SDK，并安装指定版本的 CMake、Ninja、Emscripten 和字体。Emscripten 由 CMake 解包，使用 Makers 提供的 Node.js。构建时，文档站和 Node.js 版 `fleckc` 都链接 SDK 中已编译的 Core 库。`fleckc` 只编译同一标签下的工具入口 `tools/fleckc.cpp`，然后校验各个文档页面。站点输出包含 HTML、JavaScript、Wasm、字体数据和许可证。[Core v1.3.4 Release](https://github.com/wvfeng/sunfleck-core/releases/tag/v1.3.4)

## 示例维护

- [组件总览](content/overview.fleck) 中的每个 `Tile` 放置一个可操作的 Fleck 根节点。`Name` 对应组件路由，生成器只为标题添加详情入口。
- [playground.py](tools/playground.py) 中的 `FAMILIES` 将子组件归入父组件，保留各自的深链接、API 和指南。`SETTINGS` 指定预览中第一个同名控件的可调属性和候选值。组件的初始值必须在候选值中。两态开关使用 `false` 和 `true`，支持半选的组件还可配置 `IsChecked:false,true,null`。索引和数值应明确列出候选值，如 `Value:0,1,2`。
- 直接操作主示例的目标控件时，选中状态、选中索引、展开状态和数值会同步到示例代码。滑块和数字步进框可以停在预设值之外，此时以“当前值”和代码中的 `Value` 为准。“恢复默认”将配置项还原为页面声明的初始值。
- [examples.xml](content/examples.xml) 为同一组件追加不同场景。每个场景包含标题、说明和一个 Fleck 根节点。配置面板的改动会同步写入主示例代码。复制内容为 Fleck 片段，数据绑定和事件仍需应用提供相应模型或处理函数。
- 示例集合 `Tasks` 由 [application.inc](application.inc) 按页面创建，字段为 `Name`、`Owner`、`Status` 和 `Kind`。树节点另有 `Children`。同页的示例共享数据，编辑负责人时可以对照不同列模板的结果。

启动本地预览后，在 docs 根目录执行 `node tests/browser.cjs http://127.0.0.1:8790/`。将 `SUNFLECK_BROWSER_TEST_MODULES` 指向安装了 playwright-core 的工程目录。测试使用本地 Edge，巡检各组件，分别检查 Canvas 2D 与 WebGL 2 下的预览、三态和范围语义、复制、导航、API 和窄屏交互。完整的 API 测试会核对属性所属基类，构建时请保留 SDK 的 `share/sunfleck/types/csharp.json`。子目录部署验证见[文档站维护](../guides/documentation-site.md)。

## 内容维护

- 组件页在 `content/components/<分类>/<组件>.fleck`，分别声明用途、实时示例、指南，以及需要重点解释的 API。普通控件的属性类型和默认值来自 SDK schema。NumericBox 复用 TextBox 的属性，额外字段通过 API 条目的 `Type` 和 `Default` 补充。
- EditableChoice、DatePicker 和 Calendar 在 `input-host` 容器内挂载。各自同名的 C++ 文件同时用于编译和代码展示，API 表列出构造参数与成员。
- 需要交互模型的组件页可在根 `Window` 写 `Model="EllipseModel"`，并在同目录提供 `EllipseModel.cpp`。模型类接受 `sunfleck::App&`，构建时会扫描并生成绑定，页面加载时将模型设为实时预览区域的 `DataContext`。
- 快速开始的六个工程在 [tutorials](tutorials)。说明和终端命令在 `content/quickstart/`，其中的 `<Slot Name="Program.cs"/>` 从与面板 Id 同名的工程目录读取源码。修改示例时直接改工程文件，CMake 会重新生成页面。教程与站点统一使用 1.3.4 SDK。参见[构建与运行](../guides/mvvm.md)。下载入口统一在 [sdk-links.json](sdk-links.json) 配置，空值显示为不可点击。
- 卡片、代码块、API 列表和 Tab 模板封装在 `components/`。API 列表通过 `ItemsSource` 绑定，`VisualElement` 和 `LayoutElement` 的属性行由其派生组件共享。生成器展开项目内的槽位并用 SDK 的 `fleckc` 校验每页。[pages.py](tools/pages.py)
- Image 示例使用随站点打包的阿波罗 17 号地球照片，原图来自 [NASA 图库](https://images.nasa.gov/details/as17-148-22727)。
