#include <deque>

namespace docs {
struct ExampleModel {
    virtual ~ExampleModel() = default;
    ui_model* data = nullptr;
};

template<class Model, auto Bind>
std::unique_ptr<ExampleModel> make_example(sunfleck::App& app)
{
    struct BoundModel final : ExampleModel {
        Model model;
        std::unique_ptr<sunfleck::FleckPage<Model>> bindings;

        explicit BoundModel(sunfleck::App& app) : model(app), bindings(Bind(app, model))
        {
            data = bindings->properties().nativeHandle();
        }
    };
    return std::make_unique<BoundModel>(app);
}
}

#include "example-models.inc"
#ifdef DOCS_INPUT_CONTROLS
#include <sunfleck/numeric_box.hpp>
#include "content/components/input/EditableChoice.cpp"
#include "content/components/input/DatePicker.cpp"
#include "content/components/input/Calendar.cpp"
#endif

namespace docs {
struct ApiProperty { std::array<const char*, 5> fields; };
struct Page {
    std::string_view id, title, group, content, ids, owner, keywords;
    std::span<const ApiProperty> properties;
    std::string_view parent_type;
    std::unique_ptr<ExampleModel> (*make_example)(sunfleck::App&);
};
struct Setting {
    std::string_view route;
    const char *target, *name;
    std::optional<ui_property> property;
    ui_value_kind kind;
    std::array<const char*, 4> values;
    uint32_t initial;
};
#include "pages.inc"

constexpr char sample_key[] = "blue-marble";
std::vector<uint8_t> sample_pixels;
unsigned sample_width = 0, sample_height = 0;

struct PageModel {
    ui_model* data = nullptr;
    ui_text_source* detail = nullptr;
    ui_text_source* image = nullptr;
};

#ifdef DOCS_INPUT_CONTROLS
struct InputPreview {
    std::optional<sunfleck::PropertyModel> source;
    std::optional<sunfleck::EditableChoice> choice;
    std::optional<sunfleck::DatePicker> date;
    std::optional<sunfleck::NumericBox> number;
    ui_node* result = nullptr;
    std::string previous;
    std::optional<std::string> rejected;

    void mount(sunfleck::App& host, std::string_view route, ui_node* readout)
    {
        if (route == "EditableChoice") {
            choice = mountChoice(host, source.emplace(host));
        } else if (route == "DatePicker") {
            date = mountDatePicker(host);
        } else if (route == "Calendar") {
            date = mountCalendar(host);
        } else if (route == "NumericBox") {
            number.emplace(host.findFleckNode("amount"));
        }
        result = readout;
        sync();
    }

    void sync()
    {
        if (!result) { return; }
        std::string text = "已确认  ";
        if (choice) {
            auto state = choice->state();
            text += state.text;
            if (state.invalid) { text += "  ·  请从候选列表中选择一项"; }
        } else if (date) {
            auto state = date->state();
            auto value = state.value;
            if (value.year) {
                char buffer[32];
                std::snprintf(buffer, sizeof(buffer), "%04u-%02u-%02u", value.year, value.month, value.day);
                text += buffer;
            } else {
                text += "空";
            }
            if (state.invalid) { text += "  ·  日期无效，请检查年月日"; }
        } else if (number) {
            const auto value = number->value();
            text += value ? value->toString() : "空";
            if (rejected && number->editor().text() != *rejected) { rejected.reset(); }
            if (rejected) { text += "  ·  请输入 −10 到 10 之间的数值"; }
        }
        if (text != previous) {
            ui_node_set_text(result, text.c_str());
            previous = std::move(text);
        }
    }
};
#endif

struct ApiModels {
    struct CachedPage {
        PageModel model;
        std::unique_ptr<ExampleModel> example;
    };

    sunfleck::App application{UI_SOFTWARE, true};
    ui_app* owner = application.nativeHandle();
#ifdef DOCS_INPUT_CONTROLS
    InputPreview input;
#endif
    // Page bindings retain the addresses of their models and text sources.
    using Model = sunfleck::PropertyModel;
    std::deque<sunfleck::TextSource> texts;
    std::deque<Model> models;
    std::map<const ApiProperty*, ui_model*> rows;
    std::map<const Page*, CachedPage> pages;
    ui_model* visual = nullptr;
    ui_model* layout = nullptr;

    ui_text_source* field(Model& item, const char* name, const char* text)
    {
        auto& value = texts.emplace_back(application.createTextSource(text));
        item.textSource(name, value);
        return value.nativeHandle();
    }

    Model& list()
    {
        auto& items = models.emplace_back(application);
        items.enableTextCollection();
        return items;
    }

    ui_model* collection(std::span<const ApiProperty> own, std::span<const ApiProperty> inherited = {})
    {
        std::vector<const char*> labels;
        std::vector<ui_model*> contexts;
        for (const auto group : {inherited, own}) {
            for (const auto& row : group) {
                if (!rows.contains(&row)) {
                    auto& item = models.emplace_back(application);
                    constexpr const char* names[] = {"Name", "Type", "Default", "Description"};
                    for (size_t i = 0; i < std::size(names); ++i) {
                        item.property(names[i], [text = row.fields[i]] { return std::string_view(text); });
                    }
                    rows.emplace(&row, item.nativeHandle());
                }
                labels.push_back(row.fields[0]);
                contexts.push_back(rows.at(&row));
            }
        }
        auto& items = list();
        if (!labels.empty()) { items.spliceModels(0, 0, labels, contexts); }
        return items.nativeHandle();
    }

    // Each playground has its own editable rows.
    ui_model* sample_tasks(bool tree)
    {
        struct Task { const char *name, *status, *kind, *person, *child; };
        constexpr Task tasks[] = {
            {"界面设计", "已完成", "Done", "林悦", "整理颜色与字号"},
            {"组件开发", "进行中", "Active", "李明", "实现列表模板"},
            {"交互测试", "待开始", "Pending", "周晴", "验证键盘操作"},
            {"文档发布", "待开始", "Pending", "陈安", "校对示例代码"}
        };
        auto& items = list();
        uint32_t index = 0;
        for (const auto& task : tasks) {
            auto& row = models.emplace_back(application);
            field(row, "Name", task.name);
            field(row, "Status", task.status);
            field(row, "Kind", task.kind);
            field(row, "Owner", task.person);
            if (tree) {
                auto& leaf = models.emplace_back(application);
                field(leaf, "Name", task.child);
                field(leaf, "Owner", task.person);
                leaf.property("Children", [empty = list().nativeHandle()] { return empty; });
                auto& children = list();
                children.spliceModels(0, 0, std::array{task.child}, std::array{leaf.nativeHandle()});
                row.property("Children", [children = children.nativeHandle()] { return children; });
            }
            items.spliceModels(index++, 0, std::array{task.name}, std::array{row.nativeHandle()});
        }
        return items.nativeHandle();
    }

    PageModel for_page(const Page& page)
    {
        if (page.parent_type.empty() && page.id != "overview") { return {}; }
        if (const auto found = pages.find(&page); found != pages.end()) { return found->second.model; }
        if (!visual) { visual = collection(visual_properties); }
        if (page.parent_type == "LayoutElement" && !layout) {
            layout = collection(layout_properties, visual_properties);
        }
        auto& context = models.emplace_back(application);
        auto bind = [&](const char* name, ui_model* data) {
            context.property(name, [data] { return data; });
        };
        bind("ComponentRows", collection(page.properties));
        bind("InheritedRows", page.parent_type == "LayoutElement" ? layout : visual);
        PageModel model{context.nativeHandle(), field(context, "PropertyDetail", "")};
        if (page.content.find("{Binding Tasks}") != std::string_view::npos) {
            bind("Tasks", sample_tasks(page.id == "TreeView"));
        }
        if (page.id == "Image") { model.image = field(context, "SampleImage", sample_key); }
        std::unique_ptr<ExampleModel> example;
        if (page.make_example) {
            example = page.make_example(application);
            bind("ExampleModel", example->data);
        }
        pages.emplace(&page, CachedPage{model, std::move(example)});
        return model;
    }
};

std::unique_ptr<ApiModels> api_models;
PageModel current_model;
struct Action { std::string id; };
std::deque<Action> actions;
std::deque<std::pair<std::string, uint32_t>> activations;
std::string pending_action, action_value, query;
const Page* current = nullptr;
std::string tab = "example", language = "c";
bool common_api = false;
bool compact_api = false;
bool use_fleck = true, menu = false;
unsigned logical_width = 1280;
unsigned render_mode = 0;
std::optional<double> navigation_offset;

ui_node* find(const std::string& id)
{
    ui_node* node = nullptr;
    ui_app_find_fleck_node(app, id.c_str(), &node);
    return node;
}

void visible(ui_node* node, bool show)
{
    if (node) {
        ui_binding_value value{UI_VALUE_ENUM};
        value.integer = show ? UI_VISIBLE : UI_COLLAPSED;
        ui_node_set_property(node, UI_PROPERTY_VISIBILITY, &value);
    }
}

std::string node_text(ui_node* node)
{
    unsigned size = 0;
    if (!node || ui_node_get_text(node, nullptr, &size) != UI_OK || size == 0) { return {}; }
    std::string result(size, '\0');
    if (ui_node_get_text(node, result.data(), &size) != UI_OK) { return {}; }
    result.resize(size - 1);
    return result;
}

std::string lower(std::string text)
{
    for (auto& ch : text) {
        if (ch >= 'A' && ch <= 'Z') { ch = char(ch - 'A' + 'a'); }
    }
    return text;
}

std::string escape(std::string_view text)
{
    std::string out;
    for (auto ch : text) {
        switch (ch) {
        case '&': out += "&amp;"; break;
        case '"': out += "&quot;"; break;
        case '<': out += "&lt;"; break;
        case '>': out += "&gt;"; break;
        default: out += ch; break;
        }
    }
    return out;
}

std::string navigation(const Page& selected)
{
    std::string markup;
    std::string_view group;
    unsigned group_index = 0;
    for (const auto& page : pages) {
        if (page.group.empty() || !page.owner.empty()) { continue; }
        if (group != page.group) {
            if (!group.empty()) { markup += "</StackPanel>"; }
            group = page.group;
            markup += "<StackPanel Id=\"group-" + std::to_string(group_index++) +
                "\" Spacing=\"4\"><TextBlock Text=\"" + escape(group) +
                "\" Height=\"28\" FontSize=\"13\" FontWeight=\"SemiBold\" Foreground=\"#45677D\"/>";
        }
        markup += "<Border Id=\"nav-row-" + std::string(page.id) + "\" MinHeight=\"34\" CornerRadius=\"5\"";
        if (&selected == &page || selected.owner == page.id) { markup += " Background=\"#DCF1F7\""; }
        const auto caption = escape(page.title);
        markup += "><Button Id=\"nav-" + std::string(page.id) + "\" Template=\"docs:NavigationButton\" Content=\"" +
            caption + "\"><ContentControl Content=\"" + caption +
            "\" Foreground=\"#164C65\" Margin=\"6,3\" TextWrapping=\"Wrap\" LineHeight=\"20\" VerticalAlignment=\"Center\"/></Button></Border>";
    }
    markup += "</StackPanel>";
    return markup;
}

void refresh_api_detail();

void layout()
{
    const bool narrow = logical_width < 760;
    const bool small = logical_width < 500;
    ui_node_set_layout(find("site-article"), 16, small ? 10 : 24);
    if (auto* heading = find("selectable-page-heading")) {
        ui_binding_value size{UI_VALUE_DOUBLE};
        size.number = narrow ? 26 : 34;
        ui_node_set_property(heading, UI_PROPERTY_FONT_SIZE, &size);
    }
    if (auto* panel = find("settings")) {
        ui_node_set_dock(panel, logical_width < 990 ? UI_DOCK_BOTTOM : UI_DOCK_RIGHT);
    }
    visible(find("site-menu"), narrow);
    visible(find("site-home"), logical_width >= 360);
    visible(find("site-search-label"), !small);
    visible(find("site-quick"), !small);
    auto* sidebar = find("site-sidebar");
    ui_binding_value sidebar_width{UI_VALUE_LENGTH};
    sidebar_width.integer = UI_LENGTH_PIXELS;
    sidebar_width.number = narrow ? logical_width : 228;
    ui_node_set_property(sidebar, UI_PROPERTY_WIDTH, &sidebar_width);
    visible(sidebar, !narrow || menu);
    visible(find("site-main"), !narrow || !menu);

    // On narrow pages the selected property's detail already shows all four fields.
    const unsigned article_width = narrow ? logical_width : logical_width - 228;
    const bool compact = article_width < 640;
    if (compact != compact_api && !current->parent_type.empty()) {
        const auto row = compact ? api_row_compact : api_row_full;
        for (const std::string prefix : {"api-component-", "api-common-"}) {
            if (auto* list = find(prefix + "rows")) {
                if (ui_node_set_item_template(list, nullptr, row.data(), row.size()) == UI_OK) {
                    visible(find(prefix + "header"), !compact);
                }
            }
        }
        compact_api = compact;
        refresh_api_detail();
    }
}

void filter_navigation()
{
    auto next = lower(node_text(find("site-search")));
    const auto first = next.find_first_not_of(" \t\r\n");
    if (first == std::string::npos) { next.clear(); }
    else { next = next.substr(first, next.find_last_not_of(" \t\r\n") - first + 1); }
    if (next == query) { return; }
    query = next;
    std::string_view group;
    unsigned index = 0;
    bool any = false, found = false;
    for (const auto& page : pages) {
        if (page.group.empty() || !page.owner.empty()) { continue; }
        if (page.group != group) {
            if (!group.empty()) { visible(find("group-" + std::to_string(index++)), any); }
            any = false;
            group = page.group;
        }
        const bool match = lower(std::string(page.title) + " " + std::string(page.keywords)).find(query) != std::string::npos ||
            std::string(page.group).find(query) != std::string::npos;
        visible(find("nav-row-" + std::string(page.id)), match);
        any = any || match;
        found = found || match;
    }
    visible(find("group-" + std::to_string(index)), any);
    visible(find("site-no-results"), !found);
    if (!query.empty() && logical_width < 760 && !menu) {
        menu = true;
        layout();
    }
    ui_scroll_to(find("site-nav-scroll"), 0, 0);
}

void mark_tab(const std::string& key, bool selected)
{
    if (auto* frame = find("tab-frame-" + key)) {
        ui_binding_value value{UI_VALUE_COLOR};
        value.integer = selected ? 0xffcdeaf3 : 0xffeaf0f4;
        ui_node_set_property(frame, UI_PROPERTY_BACKGROUND, &value);
    }
}

void select_tab()
{
    for (std::string_view key : {"example", "api", "guide"}) {
        visible(find("panel-" + std::string(key)), key == tab);
        mark_tab(std::string(key), key == tab);
    }
}

void select_api_group()
{
    visible(find("panel-api-component"), !common_api);
    visible(find("panel-api-common"), common_api);
    mark_tab("api-component", !common_api);
    mark_tab("api-common", common_api);
}

void show_api_property(uint32_t index)
{
    const auto& own = current->properties;
    const bool has_layout = current->parent_type == "LayoutElement";
    const ApiProperty* row = nullptr;
    if (!common_api) {
        if (index < own.size()) { row = &own[index]; }
    } else if (index < std::size(visual_properties)) {
        row = &visual_properties[index];
    } else if (has_layout && index - std::size(visual_properties) < std::size(layout_properties)) {
        row = &layout_properties[index - std::size(visual_properties)];
    }
    if (!current_model.detail) { return; }
    if (!row) { ui_text_source_set(current_model.detail, ""); return; }
    const auto& [name, type, fallback, description, owner] = row->fields;
    const auto detail = std::string(name) + " · " + type + (compact_api ? "\n默认值 " : " · 默认值 ") +
        fallback + " · " + owner + "\n" + description;
    ui_text_source_set(current_model.detail, detail.c_str());
}

void refresh_api_detail()
{
    uint32_t index = 0;
    if (auto* list = find(common_api ? "api-common-rows" : "api-component-rows")) {
        ui_node_get_value(list, &index);
    }
    show_api_property(index);
}

void select_language()
{
    for (std::string_view key : {"c", "cpp", "csharp"}) {
        std::string name(key);
        visible(find("panel-" + name), key == language);
        mark_tab(name, key == language);
        visible(find(name + "-fleck"), use_fleck);
        visible(find(name + "-code"), !use_fleck);
    }
}

void queue_action(ui_node* node, void* context)
{
    const auto& id = static_cast<Action*>(context)->id;
    uint32_t value = 0;
    ui_node_get_value(node, &value);
    activations.emplace_back(id, value);
}

void update_snippet(const Setting& item, std::string_view literal)
{
    // The generator emits Id first. Limit the edit to the configured element.
    auto* code = find("code-demo");
    auto source = node_text(code);
    const auto start = source.find(std::string("Id=\"") + item.target + "\"");
    const std::string attr = std::string(" ") + item.name + "=\"";
    auto pos = source.find(attr, start);
    if (pos == std::string::npos || pos >= source.find('>', start)) { return; }
    pos += attr.size();
    source.replace(pos, source.find('"', pos) - pos, escape(literal));
    ui_node_set_text(code, source.c_str());
}

// A demo can change state without activating its settings panel, including when
// a peer radio button is selected or new range limits clamp the current value.
struct PreviewState {
    const Setting* item = nullptr;
    ui_node* target = nullptr;
    std::optional<double> previous;

    void sync()
    {
        if (!target) { return; }
        ui_binding_value value{};
        if (ui_node_get_property(target, *item->property, &value) != UI_OK) { return; }
        const double state = value.kind == UI_VALUE_DOUBLE ? value.number : static_cast<double>(value.integer);
        if (previous == state) { return; }
        previous = state;
        char buffer[48];
        std::snprintf(buffer, sizeof(buffer), "%.15g", state);
        const std::string literal(buffer);
        if (item->kind == UI_VALUE_BOOL) {
            const auto index = static_cast<uint32_t>(state);
            if (index >= item->values.size() || !item->values[index]) { return; }
            update_snippet(*item, item->values[index]);
        } else {
            update_snippet(*item, literal);
        }
        if (auto* readout = find("preview-current-value")) {
            ui_node_set_text(readout, ("当前值 " + literal).c_str());
        }
        auto* field = find(std::string("setting-") + item->name);
        for (uint32_t i = 0; i < item->values.size() && item->values[i]; ++i) {
            if (item->kind == UI_VALUE_BOOL ? i == state : item->values[i] == literal) {
                ui_node_set_value(field, i);
                break;
            }
        }
    }
};
PreviewState preview_state;

void apply_setting(const Setting& item, uint32_t index)
{
    if (index >= item.values.size() || !item.values[index]) { return; }
    auto* target = find(item.target);
    const auto* literal = item.values[index];
    ui_binding_value value{};
    double storage[6]{};
    ui_result result;
    const std::string_view name(item.name);
    if (name == "Severity") {
        result = ui_info_bar_set_severity(target, static_cast<ui_info_severity>(index));
    } else if (name == "Data") {
        result = ui_path_set_data(target, literal);
    } else if (item.property == UI_PROPERTY_VALUE && item.kind == UI_VALUE_BOOL) {
        // The state aliases share Value. Choices are false, true and optionally null.
        result = ui_node_set_value(target, index);
    } else if (item.property == UI_PROPERTY_EXPAND_DIRECTION) {
        // The choices follow ui_expand_direction: Down, Up, Left, Right.
        value.kind = UI_VALUE_ENUM;
        value.integer = index;
        result = ui_node_set_property(target, *item.property, &value);
    } else if (item.kind == UI_VALUE_ENUM) {
        result = ui_node_set_orientation(target, std::string_view(literal) == "Horizontal" ? UI_HORIZONTAL : UI_VERTICAL);
    } else {
        result = ui_value_parse(item.kind, literal, &value, storage, 6);
        if (result == UI_OK) {
            if (item.property) {
                result = ui_node_set_property(target, *item.property, &value);
            } else if (name == "OverlayOpacity") {
                result = ui_dialog_set_overlay_opacity(target, value.number);
            } else if (name == "StrokeThickness") {
                result = ui_shape_set_stroke_thickness(target, value.number);
            } else {
                const auto axis = name == "X1" ? UI_LINE_X1 : name == "Y1" ? UI_LINE_Y1 :
                                  name == "X2" ? UI_LINE_X2 : UI_LINE_Y2;
                result = ui_line_set_coordinate(target, axis, value.number);
            }
        }
    }
    if (result != UI_OK) {
        std::fprintf(stderr, "Preview %s.%s: %d\n", item.target, item.name, result);
        return;
    }
    if (&item != preview_state.item) { update_snippet(item, literal); }
}

void handle_action(const std::string& id, uint32_t value)
{
    const std::string_view key(id);
    if (key.starts_with("nav-") || key.starts_with("open-") || key.starts_with("catalog-")) {
        pending_action = "navigate";
        action_value = id.substr(id.find('-') + 1);
    } else if (key.starts_with("setting-") || key == "settings-reset") {
        for (const auto& item : settings) {
            if (item.route != current->id) { continue; }
            if (key == "settings-reset") {
                ui_node_set_value(find(std::string("setting-") + item.name), item.initial);
                apply_setting(item, item.initial);
            } else if (key.substr(8) == item.name) {
                apply_setting(item, value);
            }
        }
    } else if (key.starts_with("fold-")) {
        auto* button = find(id);
        auto* block = find("source-" + id.substr(5));
        ui_binding_value state{};
        if (!block || ui_node_get_property(block, UI_PROPERTY_VISIBILITY, &state) != UI_OK) { return; }
        const bool show = state.integer != UI_VISIBLE;
        visible(block, show);
        ui_node_set_text(button, show ? "收起代码" : "查看代码");
    } else if (key == "gallery-save" || key == "gallery-cancel") {
        ui_node_set_text(find("gallery-save"), key == "gallery-save" ? "已保存" : "保存");
    } else if (key.starts_with("copy-")) {
        pending_action = "copy";
        action_value = node_text(find("code-" + id.substr(5)));
    } else if (key.starts_with("sdk-")) {
        const std::string_view url = key == "sdk-c" ? sdk_c : key == "sdk-cpp" ? sdk_cpp : sdk_csharp;
        if (!url.empty()) { pending_action = "external"; action_value = url; }
    } else if (key == "tab-api-component" || key == "tab-api-common") {
        common_api = key == "tab-api-common";
        select_api_group();
        refresh_api_detail();
    } else if (key == "api-component-rows" || key == "api-common-rows") {
        show_api_property(value);
    } else if (key == "demo-image-toggle" && current_model.image) {
        ui_text_source_set(current_model.image, value ? "" : sample_key);
        ui_node_set_text(find(id), value ? "显示图片" : "隐藏图片");
    } else if (key.starts_with("tab-")) {
        if (current->id == "quick") {
            language = key.substr(4);
            select_language();
        } else {
            tab = key.substr(4);
            select_tab();
        }
    } else if (id == "site-fleck") {
        use_fleck = value != 0;
        select_language();
    } else if (id == "site-menu") {
        menu = !menu;
        layout();
    } else if (id == "site-registration") {
        pending_action = "external";
        action_value = "https://beian.miit.gov.cn/";
    } else if (id == "demo-button") {
        ui_binding_value parameter{};
        if (ui_node_get_property(find(id), UI_PROPERTY_COMMAND_PARAMETER, &parameter) == UI_OK &&
            parameter.kind == UI_VALUE_STRING && parameter.string) {
            ui_node_set_text(find("demo-button-result"), parameter.string);
        }
    } else if (key == "context-pin" || key == "context-copy" || key == "context-hide") {
        if (key == "context-copy") {
            pending_action = "copy";
            action_value = "assets/plan.fleck";
        }
        ui_node_set_text(find("context-status"), key == "context-pin" ? "已固定到顶部" :
                         key == "context-hide" ? "已移出最近列表" : "已请求复制路径");
        ui_node_set_value(find("context-menu"), 0);
    } else if (id == "demo-open" || id == "demo-close" || id == "more-open" || id == "more-close") {
        auto* popup = find(id.substr(0, 5) + "popup");
        uint32_t state = 0;
        if (popup) {
            ui_node_get_value(popup, &state);
            ui_node_set_value(popup, key.ends_with("-open") && !state);
        }
    }
}

void bind(const std::string& id, const std::string& action)
{
    if (auto* node = find(id)) {
        actions.push_back({action});
        ui_node_set_action(node, queue_action, &actions.back());
    }
}

void initialize_demo()
{
    preview_state = {};
#ifdef DOCS_INPUT_CONTROLS
    if (auto* readout = find("input-result")) {
        api_models->input.mount(api_models->application, current->id, readout);
    }
#endif
    for (const auto& item : settings) {
        if (item.route == current->id && (item.property == UI_PROPERTY_IS_EXPANDED ||
            (item.property == UI_PROPERTY_VALUE && item.kind != UI_VALUE_ENUM))) {
            preview_state = {&item, find(item.target)};
            break;
        }
    }
    if (current_model.image) { ui_text_source_set(current_model.image, sample_key); }
    if (auto* document = find("demo-document")) {
        constexpr std::string_view sample = R"({"version":1,"blocks":[{"kind":"heading","level":2,"spans":[{"text":"阅读示例"}]},{"kind":"paragraph","spans":[{"text":"拖动鼠标选择这一段文字。"}]}]})";
        ui_document_load(document, sample.data(), sample.size());
    }
}

int open(std::string_view route) try
{
    double left = 0, top = 0;
    const bool restore_navigation = app &&
        ui_scroll_get_offset(find("site-nav-scroll"), &left, &top) == UI_OK;
    auto selected = std::find_if(std::begin(pages), std::end(pages), [&](const Page& page) { return page.id == route; });
    if (selected == std::end(pages)) { selected = std::end(pages) - 1; }
    std::string source(shell);
    source.replace(source.find("<!--navigation-->"), sizeof("<!--navigation-->") - 1, navigation(*selected));
    source.replace(source.find("<!--content-->"), sizeof("<!--content-->") - 1, selected->content);
    ui_fleck_diagnostic diagnostic{};
    ui_result result;
    PageModel model;
    // Each Dock example owns its workspace. A new app gives it a fresh host and
    // retires any floating views from the previous example.
    // Retire the programmatically appended nodes together with their source model.
    if (!current || current->group == "停靠工作区" || selected->group == "停靠工作区" ||
        find("input-result")) {
        auto next_models = std::make_unique<ApiModels>();
        auto* next = next_models->owner;
        result = UI_OK;
        if (!sample_pixels.empty()) {
            result = ui_app_register_image_rgba(next, sample_key, sample_pixels.data(), sample_width, sample_height);
        }
        if (result == UI_OK) { model = next_models->for_page(*selected); }
        if (result == UI_OK) {
            constexpr std::string_view theme =
                R"(<Theme Base="Radix"><Resource Key="window_padding" Value="0"/></Theme>)";
            result = ui_app_load_theme(next, theme.data(), theme.size(), &diagnostic);
        }
        if (result == UI_OK) {
            const ui_fleck_resource_entry appearance{
                "NavigationButton.fleck", navigation_button.data(), navigation_button.size()
            };
            result = ui_app_load_fleck_with_resources(next, source.data(), source.size(), &appearance, 1, model.data, &diagnostic);
        }
        if (result == UI_OK) { result = ui_app_open_window(next); }
        if (result == UI_OK) { result = ui_host_set_render_mode(next, render_mode); }
        if (result == UI_OK) {
            app = next;
#ifdef SUNFLECK_WEB_DEBUG
            sunfleck_web_debug_bind(app);
#endif
            api_models = std::move(next_models);
        }
    } else {
        ui_host_select_view(app, 0);
        model = api_models->for_page(*selected);
        result = ui_app_refresh_fleck(app, source.data(), source.size(), model.data, &diagnostic);
    }
    if (result != UI_OK) {
        if (diagnostic.message[0]) { std::fprintf(stderr, "%s: %s\n", selected->id.data(), diagnostic.message); }
        return result;
    }
    current = selected;
    current_model = model;
    activations.clear();
    actions.clear();
    bind("site-menu", "site-menu");
    bind("site-home", "open-overview");
    bind("site-quick", "open-quick");
    bind("site-registration", "site-registration");
    for (const auto& page : pages) {
        if (!page.group.empty() && page.owner.empty()) {
            const auto id = "nav-" + std::string(page.id);
            bind(id, id);
        }
    }
    for (auto ids = selected->ids; !ids.empty();) {
        const auto end = ids.find(' ');
        const auto key = ids.substr(0, end);
        if (key.starts_with("selectable-") || key.starts_with("code-")) {
            ui_host_set_text_selectable(find(std::string(key)), 1);
        }
        if (key.starts_with("copy-") || key.starts_with("open-") || key.starts_with("catalog-") ||
            (key.starts_with("tab-") && !key.starts_with("tab-frame-")) || key.starts_with("sdk-") ||
            key == "site-fleck" || key == "demo-button" || key == "demo-open" ||
            key == "demo-close" || key == "more-open" || key == "more-close" || key == "demo-image-toggle" || key.starts_with("fold-") ||
            key == "context-pin" || key == "context-copy" || key == "context-hide" ||
            key.starts_with("setting-") || key == "settings-reset" || key.starts_with("gallery-") ||
            key == "api-component-rows" || key == "api-common-rows") {
            const std::string id(key);
            bind(id, id);
        }
        if (end == std::string_view::npos) { break; }
        ids.remove_prefix(end + 1);
    }
    query.clear();
    ui_node_set_text(find("site-search"), "");
    if (current->id == "quick") {
        ui_node_set_value(find("site-fleck"), use_fleck);
        select_language();
    } else {
        tab = "example";
        common_api = false;
        select_tab();
        select_api_group();
        show_api_property(0);
    }
    initialize_demo();
    compact_api = false;
    menu = false;
    layout();
    if (restore_navigation) { navigation_offset = top; }
    ui_scroll_to(find("site-main"), 0, 0);
    return UI_OK;
} catch (const sunfleck::Error& error) {
    return error.result();
} catch (const std::bad_alloc&) {
    return UI_ERROR_OUT_OF_MEMORY;
}
}

extern "C" {
EMSCRIPTEN_KEEPALIVE int sf_sample_image(const uint8_t* rgba, unsigned width, unsigned height)
{
    if (!rgba || !width || !height || width > 512 || height > 512) { return UI_ERROR_INVALID_ARGUMENT; }
    try {
        docs::sample_pixels.assign(rgba, rgba + size_t(width) * height * 4);
    } catch (const std::bad_alloc&) {
        return UI_ERROR_OUT_OF_MEMORY;
    }
    docs::sample_width = width;
    docs::sample_height = height;
    // The example image is fetched on first navigation, often after startup.
    return app ? ui_app_register_image_rgba(app, docs::sample_key, rgba, width, height) : UI_OK;
}
EMSCRIPTEN_KEEPALIVE int sf_start(const char* route)
{
    if (app) { return UI_ERROR_INVALID_STATE; }
    return docs::open(route);
}
EMSCRIPTEN_KEEPALIVE int sf_navigate(const char* route) { return docs::open(route); }
EMSCRIPTEN_KEEPALIVE const char* sf_route() { return docs::current->id.data(); }
EMSCRIPTEN_KEEPALIVE const char* sf_title() { return docs::current->title.data(); }
EMSCRIPTEN_KEEPALIVE const char* sf_action() { return docs::pending_action.c_str(); }
EMSCRIPTEN_KEEPALIVE const char* sf_action_value()
{
    docs::pending_action.clear();
    return docs::action_value.c_str();
}
EMSCRIPTEN_KEEPALIVE int sf_tick()
{
    if (auto event = docs::activations.begin(); event != docs::activations.end()) {
        docs::handle_action(event->first, event->second);
        docs::activations.pop_front();
    }
    docs::filter_navigation();
    docs::preview_state.sync();
#ifdef DOCS_INPUT_CONTROLS
    docs::api_models->input.sync();
#endif
    return ui_app_poll(app, 0);
}
EMSCRIPTEN_KEEPALIVE void sf_search_focus() { ui_node_focus(docs::find("site-search")); }
EMSCRIPTEN_KEEPALIVE int sf_font(unsigned role, const void* bytes, unsigned size)
{
    return ui_document_set_font(role, bytes, size);
}
}
