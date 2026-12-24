#include <sunfleck/fleck_page.hpp>

class Counter : public sunfleck::ObservableObject {
public:
    sunfleck::ObservableProperty<int> count{0};
    int step = 1;
    std::string caption() const { return "Count: " + std::to_string(count.value()); }
    sunfleck::mvvm::RelayCommand<int> increment{
        [this](int n) { count = count.value() + n; },
        [this](int n) { return n > 0 && n <= 10 - count.value(); }
    };

    Counter() {
        dependsOn("caption", count);
        increment.dependsOn(count);
    }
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
