"""Documentation-specific examples and interactive settings for the native Fleck previews."""
import xml.etree.ElementTree as xml
from pathlib import Path

FAMILIES = {
    "ComboBox": ["ComboBoxItem"],
    "ListView": ["ListViewItem", "ListItem"],
    "TreeView": ["TreeViewItem", "TreeItem"],
    "TabView": ["TabItem"],
    "TextBlock": ["Run", "Span"],
    "ContentControl": ["ContentPresenter"],
    "DockHost": ["DockGroup", "DockSplit", "DockDocument", "DockTool"],
}
OWNERS = {child: parent for parent, children in FAMILIES.items() for child in children}
EXAMPLES = xml.parse(Path(__file__).resolve().parents[1] / "content/examples.xml").getroot()

# Text in the inspector is localized; Fleck and the native setters use the literal value.
PROPERTIES = {
    "OverlayOpacity": ("遮罩强度", None, "DOUBLE"),
    "Severity": ("状态", None, "STRING"),
    "StrokeThickness": ("线宽", None, "DOUBLE"),
    "X1": ("起点 X", None, "DOUBLE"),
    "Y1": ("起点 Y", None, "DOUBLE"),
    "X2": ("终点 X", None, "DOUBLE"),
    "Y2": ("终点 Y", None, "DOUBLE"),
    "Data": ("路径", None, "STRING"),
    "IsEnabled": ("可用", "IS_ENABLED", "BOOL"),
    "IsChecked": ("选中", "VALUE", "BOOL"),
    "IsExpanded": ("展开", "VALUE", "BOOL"),
    "ExpandDirection": ("展开方向", "EXPAND_DIRECTION", "ENUM"),
    "SelectedIndex": ("选中索引", "VALUE", "INT"),
    "Minimum": ("最小值", "MINIMUM", "INT"),
    "Maximum": ("最大值", "MAXIMUM", "INT"),
    "SmallChange": ("步长", "SMALL_CHANGE", "INT"),
    "IsClearButtonEnabled": ("清除按钮", "IS_CLEAR_BUTTON_ENABLED", "BOOL"),
    "AcceptsReturn": ("允许换行", "ACCEPTS_RETURN", "BOOL"),
    "Width": ("宽度", "WIDTH", "LENGTH"),
    "Height": ("高度", "HEIGHT", "LENGTH"),
    "Spacing": ("间距", "SPACING", "DOUBLE"),
    "FontSize": ("字号", "FONT_SIZE", "DOUBLE"),
    "CornerRadius": ("圆角", "CORNER_RADIUS", "CORNER_RADIUS"),
    "Foreground": ("文字颜色", "FOREGROUND", "COLOR"),
    "Background": ("背景", "BACKGROUND", "COLOR"),
    "Value": ("预设值", "VALUE", "INT"),
    "PlaceholderText": ("占位文字", "PLACEHOLDER_TEXT", "STRING"),
    "Text": ("文字", "TEXT", "STRING"),
    "Orientation": ("排列方向", "VALUE", "ENUM"),
}

# Add settings only where the preview has an actual target, never to a placeholder.
SETTINGS = {
    "Button": "IsEnabled Width:104,144,200 Height:32,40,48 CornerRadius:4,12,20",
    "NumericBox": "IsEnabled Width:180,210,260 Height:32,36,46",
    "TextBox": "IsEnabled IsClearButtonEnabled PlaceholderText:搜索组件,输入项目名称,按回车提交 Width:180,220,260",
    "ComboBox": "IsEnabled SelectedIndex:0,1,2 Width:160,210,260",
    "PasswordBox": "IsEnabled Width:180,220,260 Height:32,36,46",
    "CheckBox": "IsEnabled IsChecked:false,true,null Height:36,72,108 FontSize:14,16,20",
    "Switch": "IsEnabled IsChecked Height:36,54,72",
    "RadioButton": "IsEnabled IsChecked Height:36,54,72 FontSize:14,16,20",
    "ToggleButton": "IsEnabled IsChecked:false,true,null Width:108,140,196",
    "Slider": "IsEnabled Minimum:-10,0,10 Maximum:100,200,400 SmallChange:0.125,1,5 Value:-1.25,45,85 Height:36,54,72 Width:160,200,240",
    "SpinBox": "IsEnabled Minimum:0,1 Maximum:48,96,120 SmallChange:1,3,6 Value:1,13,25 Width:120,150,200",
    "ProgressBar": "Minimum:0,10,20 Maximum:100,200,400 Value:25,62,100 Width:160,220,260 Height:36,54,72",
    "Spinner": "IsEnabled Width:24,32,48,72 Height:24,32,48,72",
    "InfoBar": "Severity:Information,Success,Warning,Error Text:正在同步更改,设置已保存,请检查网络连接 FontSize:14,16,18",
    "Dialog": "OverlayOpacity:0,0.25,0.5,1",
    "TextBlock": "FontSize:14,20,28 Foreground:#17334D,#087995,#B54708",
    "Hyperlink": "IsEnabled FontSize:14,18,22",
    "Label": "FontSize:14,18,22 Foreground:#17334D,#087995,#B54708",
    "Border": "CornerRadius:0,12,24 Background:#E3F3F6,#E8ECFF,#FEF0D8",
    "StackPanel": "Orientation:Horizontal,Vertical Spacing:4,10,20",
    "Flex": "Spacing:4,10,18",
    "WrapPanel": "Spacing:4,8,18 Width:160,240,280",
    "ScrollView": "Height:80,115,180",
    "ListView": "IsEnabled Height:112,188,232",
    "ItemsControl": "Spacing:4,10,18",
    "TreeView": "IsEnabled Height:130,178,224",
    "TreeItem": "IsExpanded",
    "TreeViewItem": "IsExpanded",
    "TabView": "IsEnabled SelectedIndex:0,1 Height:132,176,210",
    "NavigationView": "IsEnabled SelectedIndex:0,1",
    "DataGrid": "IsEnabled Height:156,220,280",
    "Expander": "IsEnabled IsExpanded ExpandDirection:Down,Up,Left,Right",
    "DocumentView": "Height:100,130,200",
    "DockPanel": "Spacing:4,8,16 Height:112,160,210",
    "Canvas": "Height:96,112,164",
    "ToolBar": "Spacing:4,8,14",
    "Viewbox": "Width:140,200,260 Height:84,112,160",
    "DockHost": "Height:190,248,320",
    "Image": "Width:140,200,260",
    "Grid": "Height:36,48,64",
    "Rectangle": "Width:96,128,180 Height:48,64,90",
    "Ellipse": "Width:72,120,180 Height:48,72,120",
    "Line": "X1:8,60,120 Y1:8,48,88 X2:120,180,232 Y2:8,48,88 StrokeThickness:1,3,6",
    "Path": "Data:折线,二次曲线,三次曲线,闭合图形 StrokeThickness:1,3,6",
}
PATHS = {
    "折线": "M 8 80 L 64 22 L 132 64 L 232 12",
    "二次曲线": "M 8 80 Q 120 0 232 80",
    "三次曲线": "M 8 80 C 56 0 176 96 232 16",
    "闭合图形": "M 8 80 L 120 8 L 232 80 Z",
}
CAPTIONS = {**{data: caption for caption, data in PATHS.items()},
            "false": "未选中", "true": "已选中", "null": "半选",
            "Information": "信息", "Success": "成功", "Warning": "警告", "Error": "错误",
            "Down": "向下", "Up": "向上", "Left": "向左", "Right": "向右",
            "Horizontal": "横向", "Vertical": "纵向", "#17334D": "深蓝", "#087995": "湖蓝",
            "#B54708": "琥珀", "#E3F3F6": "浅青", "#E8ECFF": "淡紫", "#FEF0D8": "杏色"}


def settings(name, demo, element, label, legacy_inputs=False):
    if name not in SETTINGS:
        return None, []
    target = next(demo.iter(name))
    ident = target.get("Id", "preview-target")
    target.attrib = {"Id": ident, **target.attrib}
    panel = element("StackPanel", Spacing=8, Width=204, Id="settings-fields")
    header = element("DockPanel", Height=28, Spacing=6)
    header.append(element("Hyperlink", Id="settings-reset", Text="恢复默认", Dock="Right", Width=78))
    header.append(label("配置", VerticalAlignment="Center", FontWeight="SemiBold", Foreground="#164C65"))
    panel.append(header)
    records = []
    for spec in SETTINGS[name].split():
        key, _, choices = spec.partition(":")
        caption, prop, kind = PROPERTIES[key]
        if name == "Slider" and key in ("Value", "Minimum", "Maximum", "SmallChange"):
            if legacy_inputs:
                choices = {"Minimum": "0,5,10", "SmallChange": "1,5,10", "Value": "15,45,85"}.get(key, choices)
            else:
                kind = "DOUBLE"
        if name == "Expander" and key == "IsExpanded":
            prop = "IS_EXPANDED"
        values = choices.split(",") if choices else ["false", "true"]
        if key == "Data":
            values = [PATHS[value] for value in values]
        initial = target.get(key, "true" if key == "IsEnabled" else values[0])
        if initial not in values:
            raise ValueError(f"{name}.{key} default {initial} missing in {values}")
        index = values.index(initial)
        target.set(key, initial)
        ident_control = "setting-" + key
        if kind == "BOOL" and not choices:
            control = element("Switch", Id=ident_control, Text=caption, Height=32, IsChecked=initial)
        else:
            control = element("Grid", ColumnDefinitions="72,*", Height=36)
            control.append(label(caption, FontSize=14, VerticalAlignment="Center", Foreground="#435D72"))
            combo = element("ComboBox", Id=ident_control, SelectedIndex=index, **{"Grid.Column": 1})
            for value in values:
                combo.append(element("ListItem", Text=CAPTIONS.get(value, value)))
            control.append(combo)
        panel.append(control)
        if key == "Value":
            panel.append(label(f"当前值 {initial}", Id="preview-current-value", Height=22, Foreground="#435D72", FontSize=14))
        records.append((name, ident, key, prop, kind, values, index))
    return panel, records
