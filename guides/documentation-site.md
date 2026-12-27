# 文档站维护

文档站是独立的 C++ Wasm SDK 消费项目。组件按类别从 Fleck 源文件组织，快速开始通过顶部语言 Tab 和 Fleck 开关切换。构建方式、字体和部署产物见 [文档项目](../site/README.md)。

## 准备 Wasm SDK

使用激活的 Emscripten，单独构建并安装 Sunfleck SDK。以下命令从框架仓库执行。

```powershell
emcmake cmake -S . -B out/wasm-sdk-build -G Ninja -DCMAKE_BUILD_TYPE=Release -DUI_INSTALL_SDK=ON -DUI_BUILD_TOOLS=OFF -DUI_BUILD_DEMOS=OFF -DBUILD_TESTING=OFF
cmake --build out/wasm-sdk-build
cmake --install out/wasm-sdk-build --prefix out/wasm-sdk
```

运行文档仓库的 [site/build.ps1](../site/build.ps1) 时，用 `-SdkRoot` 指向上述安装目录，`-FleckCompiler` 指向配套桌面 SDK 的 `fleckc`，`-EmsdkRoot` 指向已激活的 Emscripten SDK 根目录。详见[安装式 SDK](https://github.com/wvfeng/sunfleck-core/blob/v1.3.1/docs/sdk.md)。

## 验证

构建目标 `check_pages` 使用 SDK schema 核对组件覆盖，并编译每个 Fleck 页面。站点会从匹配的 `share/sunfleck/types/csharp.json` 读取属性声明类型，API 面板可区分共享基类和具体控件。若使用单独的 `fleckc` 且没有该目录，组件属性显示当前标签名。完整的浏览器回归会检查 `CheckBox.IsChecked` 的声明类型为 `ToggleButton`，请用配套 SDK 或框架源码构建。

预览站点运行后，用 Edge 与 playwright-core 检查 Canvas 2D 与 WebGL 2 下的交互。测试会核对复选框的三态和放大高度，检查滑块、数字步进框与进度条的数值范围是否同步到浏览器辅助功能树。执行子目录部署测试前，先将 `sunfleck-docs.zip` 解压到第二个静态站点的 `nested/guide/` 目录。以下命令从 `docs` 仓库根目录执行。

```powershell
$env:SUNFLECK_BROWSER_TEST_MODULES = (Resolve-Path ../sdk/local/test-tools/browser-modules).Path
node tests/browser.cjs http://127.0.0.1:8790/ out/documentation/evidence
node tests/deployment.cjs http://127.0.0.1:8791/nested/guide/
node tests/development/check-doc-links.js
```

子目录部署回归会验证加载动画、并行下载进度、旧版缓存、强制刷新、延迟图片、分片完整性和失败重试。检查网络请求时，应看到带内容摘要的模块地址和二进制分片。未输入子集外文字时，不应出现 `fallback-` 请求。更新发布时，确认 CDN 对首页重新取源，并按[加载与更新](../site/README.md#加载与更新)配置缓存。

若没有工作区的浏览器测试依赖，将 `SUNFLECK_BROWSER_TEST_MODULES` 改为已安装 `playwright-core` 的工程目录。例如，在 Core 仓库完成 `npm --prefix tests/web ci` 后，可使用 `../core/tests/web`。
