#include <sunfleck/ui.h>

ui_result load_hello(ui_app* app, ui_fleck_diagnostic* diagnostic);

int main(void)
{
    const ui_app_options options = {sizeof options, UI_API_VERSION, UI_AUTO, 0};
    ui_app* app = NULL;
    ui_result result = ui_app_create(&options, &app);
    if (result != UI_OK) { return 1; }
    result = load_hello(app, NULL);
    if (result == UI_OK) { result = ui_app_open_window(app); }
    if (result == UI_OK) { result = ui_app_run(app); }
    ui_app_destroy(app);
    return result == UI_EXITED ? 0 : 1;
}
