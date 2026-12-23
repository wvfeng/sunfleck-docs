#include <sunfleck/fleck_page.hpp>

struct Counter {
    sunfleck::ObservableProperty<int> count{0};
    void increment() { count = count.value() + 1; }
};

#include "hello.hpp"

int main()
{
    sunfleck::App app(UI_AUTO);
    Counter model;
    auto page = sunfleck::generated::hello::load(app, model);
    app.openWindow();
    page->run();
}
