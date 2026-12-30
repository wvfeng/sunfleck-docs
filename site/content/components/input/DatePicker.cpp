#include <sunfleck/date_picker.hpp>

sunfleck::DatePicker mountDatePicker(sunfleck::App& app)
{
    using namespace std::chrono;
    sunfleck::DatePickerOptions options;
    options.value = year(2024) / February / 29;
    sunfleck::DatePicker control(app, options);
    // 文档站的字体使用实心三角形作为展开图标。
    control.button()->setText("▼");
    // 表头按 firstDayOfWeek 排列，0 表示周日。
    constexpr const char* weekdays[] = {"日", "一", "二", "三", "四", "五", "六"};
    const auto grid = control.grid();
    for (unsigned column = 0; column < 7; ++column) {
        grid.child(UI_VISUAL_TREE, column).setText(weekdays[(options.firstDayOfWeek + column) % 7]);
    }
    app.findFleckNode("input-host").append(control.root());
    return control;
}
