"""Compose the project's Fleck pages and check them against the installed SDK."""
import argparse
import copy
from itertools import count
import json
import re
import subprocess
import tempfile
import xml.etree.ElementTree as xml
from pathlib import Path
from api_zh import DESCRIPTIONS, TYPES
from playground import FAMILIES, OWNERS, EXAMPLES, settings

ROOT = Path(__file__).resolve().parents[1]
FLECK = "{urn:sunfleck:v1}"
COMPOSITES = {"EditableChoice", "DatePicker", "Calendar"}
INPUT_PAGES = COMPOSITES | {"NumericBox"}
CATEGORIES = {
    "basic": "基础与文本",
    "layout": "布局",
    "input": "表单与输入",
    "data": "数据展示",
    "navigation": "导航",
    "feedback": "反馈与浮层",
    "drawing": "绘图",
    "dock": "停靠工作区",
}


def read(path):
    node = xml.parse(path).getroot()
    for child in node.iter():
        child.tag = child.tag.removeprefix(FLECK)
    return node


def markup(node):
    return xml.tostring(node, encoding="unicode", short_empty_elements=True)


def element(tag, **attrs):
    return xml.Element(tag, {key: str(value) for key, value in attrs.items()})


def label(text, **attrs):
    return element("TextBlock", Text=text, TextWrapping="Wrap", **attrs)


def component(name, replacements, **slots):
    node = read(ROOT / "components" / f"{name}.fleck")
    for parent in list(node.iter()):
        for index, child in reversed(list(enumerate(parent))):
            if child.tag == "Slot":
                parent.remove(child)
                parent.insert(index, slots[child.attrib["Name"]])
        for key, value in parent.attrib.items():
            if value in replacements:
                parent.set(key, replacements[value])
            elif value.endswith("-KEY"):
                parent.set(key, value.replace("KEY", replacements["KEY"]))
    return node


def code_block(key, title, source):
    return component("CodeBlock", {"KEY": key, "LABEL": title, "SOURCE": source.strip()})


def api_row(value, owner, description=None):
    name = value["name"]
    default = value.get("defaultValue", "")
    if default is None:
        default = "空"
    elif isinstance(default, bool):
        default = "真（true）" if default else "假（false）"
    elif not isinstance(default, str):
        default = json.dumps(default, ensure_ascii=False)
    custom_description = description
    description = description or DESCRIPTIONS.get(name)
    if not description or not re.search(r"[\u3400-\u9fff]", description):
        raise ValueError(f"{owner}.{name}: missing Chinese description")
    if not custom_description and not value.get("description") and value["type"] not in ("bool", "model"):
        options = value.get("values", [])
        if options:
            description += "可用值为 " + "、".join(options) + "。"
    type_name = TYPES[value["type"]]
    if value["type"] == "bool" and "null" in value.get("values", []):
        type_name = "可空布尔值"
    return (name, type_name, default or "—", description, owner)


def tab_strip(tabs):
    strip = element("WrapPanel", Spacing=8, Height=36)
    for key, caption in tabs:
        strip.append(component("Tab", {"KEY": key, "LABEL": caption}))
    return strip


def section(body, tabs, title, description, group):
    body.append(label(group, FontSize=14, Height=28, Foreground="#0D7896", FontWeight="SemiBold"))
    body.append(label(title, Id="selectable-page-heading", Height="Auto", FontSize=34, FontWeight="Bold", Foreground="#112F45"))
    body.append(label(description, Height="Auto", FontSize=16, Foreground="#506A7E"))
    body.append(tab_strip(tabs))


def selectable_text(node, indices):
    if node.get("Id", "").startswith("example-preview") or node.tag in ("Button", "ListView"):
        return
    if node.tag == "TextBlock":
        if not node.get("Id"):
            node.set("Id", f"selectable-{next(indices)}")
        return
    for child in node:
        selectable_text(child, indices)


def example_card(key, title, demo, panel=None, model=False, code=None, readout=False):
    snippet = copy.deepcopy(demo)
    xml.indent(snippet, space="  ")
    box = element("Border", Id="example-preview-" + key, Padding=18, MinHeight=106)
    if model:
        box.set("DataContext", "{Binding ExampleModel}")
    if readout:
        content = element("StackPanel", Spacing=12)
        content.extend((demo, label("", Id="input-result", FontSize=14, Foreground="#0D6781")))
        box.append(content)
    else:
        box.append(demo)
    preview = box
    if panel is not None:
        preview = element("DockPanel", Id="preview-layout", Spacing=0)
        controls = element("Border", Id="settings", Dock="Right", Padding=14, Background="#F7FAFC")
        controls.append(panel)
        preview.extend((controls, box))
    return component("ExampleCard", {"KEY": key, "LABEL": title, "SOURCE": code or markup(snippet)}, Preview=preview)


def family_tabs(name):
    owner = OWNERS.get(name, name)
    strip = element("WrapPanel", Spacing=6, Height="Auto" if owner in ("DockHost", "ContentControl") else 36)
    # Keep all three item tabs on one row within a 320px viewport. An auto-height
    # strip reserves extra space even on desktop and hides the last API rows.
    compact = owner in ("ListView", "TreeView")
    for member in [owner, *FAMILIES[owner]]:
        item = component("Tab", {"KEY": member, "LABEL": member})
        width = 16 + len(member) * 8 if compact else 20 + len(member) * 9
        item.set("Width", str(max(60, width)))
        item[0].set("Id", "open-" + member)
        if member == name:
            item.set("Background", "#CDEAF3")
        strip.append(item)
    return strip


def component_page(name, source, schema, category, base_attributes, parent, options, owners, legacy_inputs):
    title = source.attrib["Title"]
    summary, demo, guide, descriptions = source.find("StackPanel")
    assert [item.get("Id") for item in (summary, demo, guide, descriptions)] == ["summary", "demo", "guide", "api"]
    body = element("StackPanel", Spacing=12)
    section(body, [("example", "示例"), ("api", "API"), ("guide", "指南")],
            f"{name} {title}", summary.attrib["Text"], category)

    owner = OWNERS.get(name, name)
    if owner in FAMILIES:
        body.insert(3, family_tabs(name))
        if name != owner:
            body[0].set("Text", category + "  /  " + owner)
    live_demo = copy.deepcopy(demo)
    live_demo.attrib.pop("Id")
    if len(live_demo) == 1:
        live_demo = live_demo[0]
    example = element("StackPanel", Id="panel-example", Spacing=16)
    panel, records = settings(name, live_demo, element, label, legacy_inputs)
    options.extend(records)
    code = None
    if name in COMPOSITES:
        if live_demo.tag != "StackPanel" or live_demo.get("Id") != "input-host":
            raise ValueError(f"{name}: missing host for the native preview")
        implementation = ROOT / "content/components/input" / f"{name}.cpp"
        code = f"// Fleck   {markup(live_demo).strip()}\n" + implementation.read_text(encoding="utf-8").strip()
    example.append(example_card("demo", "实时预览", live_demo, panel, "Model" in source.attrib,
                                code=code, readout=name in INPUT_PAGES))
    if any("Binding Tasks" in value for node in live_demo.iter() for value in node.attrib.values()):
        example.append(label("数据源   Tasks 为任务集合。每一行提供 Name、Owner、Status 和 Kind，树节点另有 Children 子集合。",
                             Height="Auto", Foreground="#536A81", FontSize=14))
    for i, case in enumerate(EXAMPLES.findall(name)):
        if len(case) != 1:
            raise ValueError(f"{name}: a case requires one Fleck root")
        example.append(label(case.attrib["Description"], Height="Auto", Foreground="#486477", FontSize=15))
        example.append(example_card(f"case{i}", case.attrib["Title"], copy.deepcopy(case[0])))
    body.append(example)

    api = element("StackPanel", Id="panel-api", Visibility="Collapsed", Spacing=6)
    if name in COMPOSITES:
        api.append(label(f"{name} · C++ 参数与成员", FontSize=22, FontWeight="Bold"))
        api.append(tab_strip([("api-component", "组件接口"), ("api-common", "根节点属性")]))
    else:
        api.append(label(f"{name} 属性", FontSize=22, FontWeight="Bold"))
        api.append(tab_strip([("api-component", "组件属性"), ("api-common", "通用属性")]))
    # Alias-specific fields and code-created controls aren't in fleckc's schema.
    rows = [(row.attrib["Id"], row.attrib["Type"], row.get("Default", "—"), row.attrib["Text"], name)
            for row in descriptions if "Type" in row.attrib]
    if schema is not None:
        props = {row.attrib["Id"]: row.attrib["Text"] for row in descriptions if "Type" not in row.attrib}
        attributes = {attr["name"]: attr for attr in schema["attributes"] if attr["name"] != "Icon" or name in ("Button", "ToggleButton", "CheckBox")}
        for prop in schema.get("propertyElements", []):
            attributes[prop["name"]] = prop
        if props.keys() - attributes.keys():
            raise ValueError(f"{name}: unknown properties {sorted(props.keys() - attributes.keys())}")
        if not any(node.tag == name for node in live_demo.iter()):
            raise ValueError(f"{name}: example must contain the component")
        template_fields = [field["name"] for field in schema.get("propertyElements", [])]
        primary = ["ItemsSource", *template_fields] if template_fields and "ItemsSource" in attributes else template_fields
        custom = {row[0] for row in rows}
        rows.extend(api_row(attributes[attr], owners.get((name, attr), name), props.get(attr))
                    for attr in dict.fromkeys((*primary, *props, *attributes))
                    if attr not in custom and (attr not in base_attributes or attributes[attr] != base_attributes[attr]))
    elif not rows or len(rows) != len(descriptions):
        raise ValueError(f"{name}: expected typed C++ API entries")
    if rows:
        specific = component("ApiList", {"PANEL": "panel-api-component", "LIST": "api-component-rows", "HEADER": "api-component-header",
                                          "ROWS": "{Binding ComponentRows}", "HEIGHT": str(min(len(rows), 8) * 36 + 8)})
        if name in COMPOSITES:
            specific.find("Grid/TextBlock").set("Text", "参数或成员")
    else:
        specific = element("StackPanel", Id="panel-api-component", Spacing=4)
        specific.append(label("此组件的属性均来自通用属性。"))
    common = component("ApiList", {"PANEL": "panel-api-common", "LIST": "api-common-rows", "HEADER": "api-common-header",
                                   "ROWS": "{Binding InheritedRows}", "HEIGHT": "296"})
    common.set("Visibility", "Collapsed")
    api.append(label("{Binding PropertyDetail}", FontSize=14, MinHeight=44, IsTextSelectionEnabled="true"))
    api.extend((specific, common))
    children = schema.get("children", []) if schema else []
    if children and all(isinstance(value, str) for value in children):
        allowed = label("允许的子元素为 " + "、".join(children), IsTextSelectionEnabled="true")
        if len(children) > 12:
            more = element("Expander", Header=f"允许的子元素（{len(children)}）")
            more.append(allowed)
            api.append(more)
        else:
            api.append(allowed)
    body.append(api)
    guide.set("Id", "panel-guide")
    guide.set("Visibility", "Collapsed")
    guide.insert(0, label("使用指南", FontWeight="Bold", FontSize=22))
    body.append(guide)
    return body, rows, parent


def tutorials():
    page = read(ROOT / "content/quickstart.fleck")
    body = page.find("StackPanel")
    links = json.loads((ROOT / "sdk-links.json").read_text(encoding="utf-8"))
    languages = {"c": "C", "cpp": "C++", "csharp": "C#"}
    if links.keys() != languages.keys():
        raise ValueError("sdk-links.json must contain c, cpp, and csharp")
    slot = body.find("Slot")
    body.insert(list(body).index(slot), tab_strip(languages.items()))
    body.remove(slot)
    for key, language in languages.items():
        tutorial = read(ROOT / f"content/quickstart/{key}.fleck")
        panel = tutorial.find("StackPanel")
        panel.set("Id", f"panel-{key}")
        if key != "c":
            panel.set("Visibility", "Collapsed")
        panel.insert(1, element("Hyperlink", Id=f"sdk-{key}", Text=f"{language} SDK 下载", Height=30,
                                IsEnabled="true" if links[key] else "false"))
        for mode in panel.findall("StackPanel"):
            for index, source in reversed(list(enumerate(mode))):
                if source.tag == "Slot":
                    filename = source.attrib["Name"]
                    path = ROOT / "tutorials" / mode.attrib["Id"] / filename
                    text = path.read_text(encoding="utf-8").rstrip()
                elif source.tag == "TextBox" and source.get("AcceptsReturn") == "true":
                    filename = source.attrib["Id"].partition("-")[2]
                    text = source.attrib["Text"]
                else:
                    continue
                mode.remove(source)
                mode.insert(index, code_block(f"{mode.attrib['Id']}-{index}", filename, text))
        body.append(panel)
    return body, links


def property_owners(path):
    """Resolve API declaration owners from the matching SDK's generated type catalog."""
    if not path:
        return {}
    types = json.loads(Path(path).read_text(encoding="utf-8"))["types"]
    return {(item["name"], prop["name"]): prop["declaringType"].rsplit(".", 1)[-1]
            for item in types if not item["group"] for prop in item["properties"]}


def catalog(schema, types=None, legacy_inputs=False):
    owners = property_owners(types)
    builtins = {item["name"]: item for item in schema["elements"]}
    attributes = [{attr["name"]: attr for attr in item["attributes"]} for item in builtins.values()]
    visual = {key: value for key, value in attributes[0].items()
              if all(item.get(key) == value for item in attributes)}
    layout = {**visual, **{key: attributes[0][key] for key in ("Spacing", "Padding")}}
    overview = read(ROOT / "content/overview.fleck").find("StackPanel")
    options = []
    quick, links = tutorials()
    pages = [("overview", "组件总览", "开始", overview, [], "", None),
             ("quick", "快速开始", "开始", quick, [], "", None)]
    covered = set()
    for directory, category in CATEGORIES.items():
        for source in sorted((ROOT / "content/components" / directory).glob("*.fleck")):
            name = source.stem
            if legacy_inputs and name in INPUT_PAGES:
                continue
            if name in covered or (name not in builtins and name not in INPUT_PAGES):
                raise ValueError(f"Invalid component page {source}")
            covered.add(name)
            page = read(source)
            # Button exposes Spacing directly. Padding is inherited from ButtonBase.
            schema_entry = None if name in COMPOSITES else builtins["TextBox" if name == "NumericBox" else name]
            has_layout = owners.get((name, "Spacing")) == "LayoutElement" if owners else (
                schema_entry and name != "Button" and any(attr["name"] == "Spacing" for attr in schema_entry["attributes"]))
            base = layout if has_layout else visual
            parent = "LayoutElement" if has_layout else "VisualElement"
            pages.append((name, f"{name} {page.attrib['Title']}", category,
                          *component_page(name, page, schema_entry, category, base, parent, options, owners, legacy_inputs),
                          source if "Model" in page.attrib else None))
    for case in EXAMPLES:
        if case.tag not in covered:
            raise ValueError(f"Unknown example owner: {case.tag}")
    titles = {page[0]: page[1] for page in pages}
    if not legacy_inputs:
        inputs = element("WrapPanel", Spacing=12)
        for route in ("NumericBox", "EditableChoice", "DatePicker", "Calendar"):
            inputs.append(element("Hyperlink", Id="catalog-" + route, Text=titles[route], Height=32))
        overview.insert(list(overview).index(overview.find("Slot")) + 1, inputs)
    for group in overview.findall("Slot"):
        group.tag = "WrapPanel"
        group.set("Spacing", "14")
        for tile in group:
            route = tile.attrib.pop("Name")
            tile.tag = "Border"
            tile.attrib.update(Width="292", Height="158", Padding="14", CornerRadius="10",
                               BorderBrush="#DBE6F0", BorderThickness="1", Background="#FFFFFF")
            stack = element("DockPanel", Spacing=10)
            stack.append(element("Hyperlink", Id="catalog-" + route, Dock="Top", Text=titles[route],
                                 FontSize=14, FontWeight="SemiBold", Height=24))
            surface = element("Border", Background="#F5F8FC", CornerRadius=6, Padding=10)
            demo = tile[0]
            tile.remove(demo)
            demo.set("VerticalAlignment", "Center")
            surface.append(demo)
            stack.append(surface)
            tile.append(stack)
    if builtins.keys() - covered:
        raise ValueError(f"Missing component pages: {sorted(builtins.keys() - covered)}")
    missing = read(ROOT / "content/not-found.fleck").find("StackPanel")
    pages.append(("not-found", "页面不存在", "", missing, [], "", None))
    return pages, links, options, [api_row(value, "VisualElement") for value in visual.values()], [
        api_row(layout[key], "LayoutElement") for key in ("Spacing", "Padding")]


def cpp_text(text):
    if ')FLECK"' in text:
        raise ValueError("Unexpected C++ raw string delimiter")
    return f'R"FLECK({text})FLECK"'


def cpp_rows(name, rows):
    return [f"constexpr ApiProperty {name}[] = {{",
            *("    {{" + ", ".join(map(cpp_text, row)) + "}}," for row in rows), "};"]


def compile_model(command, folder, route, source):
    name = read(source).get("Model", "")
    if not re.fullmatch(r"[A-Za-z_][A-Za-z_0-9]*", name):
        raise ValueError(f"{source}: Model must name a C++ class")
    implementation = source.with_name(f"{name}.cpp")
    if not implementation.is_file():
        raise ValueError(f"{source}: expected model implementation {implementation.name}")
    symbol = f"docs_model_{route}"
    local_source = folder / source.name
    local_source.write_bytes(source.read_bytes())
    header = folder / f"{symbol}.hpp"
    subprocess.run([*command, "--format", "cpp", "--symbol", symbol,
                    "--source-uri", source.relative_to(ROOT).as_posix(),
                    local_source.name, header.name], cwd=folder, check=True)
    include = f'#include "{implementation.relative_to(ROOT).as_posix()}"'
    factory = f"docs::make_example<{name}, sunfleck::generated::{symbol}::bind<{name}>>"
    return include, header.read_text(encoding="utf-8"), factory


def build(fleckc, output, node=None, types=None, legacy_inputs=False):
    output = output.resolve()
    with tempfile.TemporaryDirectory(dir=output.parent) as scratch:
        folder = Path(scratch)
        schema_file = folder / "schema.json"
        command = [fleckc]
        button_template = ROOT / "components/NavigationButton.fleck"
        if node:
            command.insert(0, node)
            # The Node build mounts the temporary directory as its working directory.
            local_template = folder / button_template.name
            local_template.write_bytes(button_template.read_bytes())
            button_template = local_template
        subprocess.run([*command, "--schema", schema_file.name], cwd=folder, check=True)
        pages, links, options, visual, layout = catalog(json.loads(schema_file.read_text(encoding="utf-8")), types, legacy_inputs)
        shell = (ROOT / "shell.fleck").read_text(encoding="utf-8")
        # The native host can swap row templates on resize without rebuilding the page.
        row = read(ROOT / "components/ApiList.fleck").find(".//DataTemplate")[0]
        def row_template(content):
            window = element("Window", xmlns="urn:sunfleck:v1")
            window.append(content)
            return cpp_text(markup(window))

        compact_row = label("{Binding Name}", IsTextSelectionEnabled="true", Margin="8,3", FontWeight="SemiBold")
        generated = [f"constexpr auto shell = {cpp_text(shell)};",
                     f"constexpr std::string_view api_row_full = {row_template(row)};",
                     f"constexpr std::string_view api_row_compact = {row_template(compact_row)};",
                     f"constexpr std::string_view navigation_button = {cpp_text(button_template.read_text(encoding='utf-8'))};",
                     *cpp_rows("visual_properties", visual), *cpp_rows("layout_properties", layout)]
        generated.append("constexpr Setting settings[] = {")
        for name, target, key, prop, kind, values, index in options:
            literals = ", ".join(map(cpp_text, values))
            native = "UI_PROPERTY_" + prop if prop else "std::nullopt"
            generated.append(f'    {{"{name}", "{target}", "{key}", {native}, UI_VALUE_{kind}, '
                             f'{{{literals}}}, {index}}},')
        generated.append("};")
        model_headers = []
        model_includes = set()
        for route, _, _, _, rows, _parent, _source in pages:
            if rows:
                generated.extend(cpp_rows(f"properties_{route}", rows))
        generated.append("constexpr Page pages[] = {")
        for route, title, group, body, rows, parent, model_source in pages:
            factory = "nullptr"
            if model_source is not None:
                include, header, factory = compile_model(command, folder, route, model_source)
                model_includes.add(include)
                model_headers.append(header)
            selectable_text(body, count())
            source = markup(body)
            page_file = folder / f"{route}.fleck"
            page_file.write_text(shell.replace("<!--content-->", source), encoding="utf-8")
            resource = button_template.name if node else button_template
            subprocess.run([*command, "--format", "binary", "--resource", resource,
                            page_file.name, "page.flkb"], cwd=folder, check=True)
            ids = [node.attrib["Id"] for node in body.iter() if "Id" in node.attrib]
            if len(ids) != len(set(ids)) or any(not re.fullmatch(r"[\w.-]+", value) for value in ids):
                raise ValueError(f"{route}: invalid or duplicate Id")
            keywords = " ".join(item[1] for item in pages if OWNERS.get(item[0]) == route)
            keywords += " " + {
                "TextBox": "选区",
                "NumericBox": "十进制 小数 步长",
                "EditableChoice": "筛选 自动补全",
                "DatePicker": "日期输入",
                "Calendar": "日期网格 月历",
                "DataGrid": "虚拟定位 提交",
            }.get(route, "")
            components = (route, title, group, source, " ".join(ids), OWNERS.get(route, ""), keywords)
            row_data = f"properties_{route}" if rows else "{}"
            generated.append("    {" + ", ".join(map(cpp_text, components)) + f", {row_data}, {cpp_text(parent)}, {factory}" + "},")
        generated.append("};")
        for language, link in links.items():
            if link and not link.startswith("https://"):
                raise ValueError(f"{language}: SDK download must use HTTPS")
            generated.append(f"constexpr auto sdk_{language} = {cpp_text(link)};")
        models = ["#pragma once", *sorted(model_includes), *model_headers]
        output.with_name("example-models.inc").write_text("\n".join(models) + "\n", encoding="utf-8")
        output.write_text("\n".join(generated) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("fleckc", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("node", nargs="?")
    parser.add_argument("--types", type=Path)
    parser.add_argument("--legacy-inputs", action="store_true", help="Use controls available in the released 1.3.3 SDK")
    args = parser.parse_args()
    build(str(args.fleckc.resolve()), args.output, args.node, args.types, args.legacy_inputs)
