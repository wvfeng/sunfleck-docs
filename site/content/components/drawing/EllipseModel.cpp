#include <sunfleck/ui.hpp>

class EllipseModel {
public:
    explicit EllipseModel(sunfleck::App& app) : app_(app) {}

    void followSlider(sunfleck::Node slider)
    {
        app_.findFleckNode("ellipse").setStrokeThickness(slider.value() / 10.0);
    }

private:
    sunfleck::App& app_;
};
