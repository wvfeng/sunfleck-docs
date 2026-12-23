#include <sunfleck/ui.h>

int main(void)
{
    const ui_app_options options = {sizeof options, UI_API_VERSION, UI_AUTO, 0};
    ui_app* app = NULL;
    ui_result result = ui_app_create(&options, &app);
    if (result != UI_OK) { return 1; }
    ui_node* text = NULL;
    result = ui_node_create(app, UI_TEXT_BLOCK, &text);
    if (result == UI_OK) { result = ui_node_set_text(text, "Hello Sunfleck"); }
    if (result == UI_OK) { result = ui_app_set_root(app, text); }
    if (result == UI_OK) { result = ui_app_open_window(app); }
    if (result == UI_OK) { result = ui_app_run(app); }
    ui_app_destroy(app);
    return result == UI_EXITED ? 0 : 1;
}
