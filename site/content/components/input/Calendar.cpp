#include <sunfleck/date_picker.hpp>

sunfleck::Calendar mountCalendar(sunfleck::App& app)
{
    using namespace std::chrono;
    sunfleck::DatePickerOptions options;
    options.value = year(2024) / February / 29;
    sunfleck::Calendar control(app, options);
    app.findFleckNode("input-host").append(control.root());
    return control;
}
