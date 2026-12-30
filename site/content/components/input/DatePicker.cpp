#include <sunfleck/date_picker.hpp>

sunfleck::DatePicker mountDatePicker(sunfleck::App& app)
{
    using namespace std::chrono;
    sunfleck::DatePickerOptions options;
    options.value = year(2024) / February / 29;
    sunfleck::DatePicker control(app, options);
    // 文档站的字体使用实心三角形作为展开图标。
    control.button()->setText("▼");
    app.findFleckNode("input-host").append(control.root());
    return control;
}
