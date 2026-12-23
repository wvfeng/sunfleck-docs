#include <sunfleck/ui.hpp>

int main()
{
    sunfleck::App app(UI_AUTO);
    auto text = app.createNode(UI_TEXT_BLOCK);
    text.setText("Hello Sunfleck");
    app.setRoot(text);
    app.openWindow();
    return app.run() == UI_EXITED ? 0 : 1;
}
