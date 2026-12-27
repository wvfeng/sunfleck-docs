# 文档站字体

在本目录放入以下原始字体，也可以通过 CMake 的 `SUNFLECK_DOC_FONT` 和 `SUNFLECK_DOC_MONO` 指定其他路径。构建时保留原文件，另行生成覆盖页面文字的小字体。首次打开文档只需加载这两份子集。

| 文件 | 用途 | 许可 |
| --- | --- | --- |
| NotoSansCJKsc-Regular.otf | 简体中文界面，来自 Noto CJK 的 Sans/OTF/SimplifiedChinese 目录 | [OFL-CJK](OFL-CJK.txt) |
| NotoSansMono.ttf | 代码等宽字体，来自 Google Fonts 的 Noto Sans Mono | [OFL-Mono](OFL-Mono.txt) |

复现发布构建时，请使用 [Noto CJK 的简体中文常规字重](https://github.com/notofonts/noto-cjk/blob/523d033d6cb47f4a80c58a35753646f5c3608a78/Sans/OTF/SimplifiedChinese/NotoSansCJKsc-Regular.otf) 和 [Google Fonts 的 Noto Sans Mono 可变字体](https://github.com/google/fonts/blob/097bc1b8c04c3224087c2ae95f7a923859b778cf/ofl/notosansmono/NotoSansMono%5Bwdth%2Cwght%5D.ttf)。将第二个文件重命名为 `NotoSansMono.ttf`。这两个版本与 [Makers 构建脚本](../../tools/build-makers.sh) 一致。

## 构建和校验

CMake 使用 Python 3.9 或更高版本，优先使用构建环境中符合[固定版本](../../tools/requirements-fonts.txt)的 fontTools。缺少依赖时会安装到构建目录的 `font-deps`。离线构建可预先准备同版本的 Python 包，通过 `PYTHONPATH` 指向其安装目录。

正常构建会自动运行[字体裁剪脚本](../../tools/subset_fonts.py)。默认构建目录为 `site/out` 时，可从 `docs` 仓库根目录运行以下 PowerShell 命令，复核已构建的字体。请使用与构建时一致的 Python 和原始字体路径。

```powershell
$env:PYTHONPATH = (Resolve-Path site/out/font-deps).Path
python site/tools/subset_fonts.py --check `
  --pages site/out/pages.inc `
  --cjk site/assets/fonts/NotoSansCJKsc-Regular.otf `
  --mono site/assets/fonts/NotoSansMono.ttf `
  --output-dir site/out/runtime
```

如果构建时从已有 Python 环境导入 fontTools，可省略设置 `PYTHONPATH` 的一行。去掉 `--check` 可重新生成子集。修改页面、示例或模型后，先重新构建文档站，让 `pages.inc` 和分发资源同步更新。

脚本收集 `pages.inc` 中的组件示例、教程与 API 文案，并读取宿主和示例模型里的动态文本。还会保留可打印 ASCII、全角数字、常用标点、密码圆点、截断省略号和缺字符号。输出为静态 OpenType 字体，保留字形提示和排版信息。等宽字体固定在原始字体的默认字重和字宽。校验会重新打开 `font.otf` 和 `mono.ttf`，检查字符映射、字形前进宽度、授权信息与 `coverage.json` 中的文件摘要。缺字时会报告 Unicode 码位。

## 中文输入与分发

页面代码里的汉字由界面字体补齐。用户输入超出界面子集的文字时，站点会按需加载原始中文字体。原始字体也不包含的字符仍可能显示为方框。部署时请保留全部后备字体分片。

两份子集分别使用 `Sunfleck Docs UI` 和 `Sunfleck Docs Mono` 名称，保留原作者版权和 OFL 信息。部署时须一并保留 `licenses/OFL-CJK.txt` 与 `licenses/OFL-Mono.txt`。更换原始字体时，请同时核对字体许可及随包的版权说明。
