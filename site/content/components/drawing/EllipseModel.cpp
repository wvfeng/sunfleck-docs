#include <sunfleck/property_model.hpp>

class EllipseModel {
public:
    double strokeThickness() const noexcept { return _strokeThickness; }
    void followSlider(sunfleck::Node slider)
    {
        _strokeThickness = slider.value();
        app_.findFleckNode("ellipse").setStrokeThickness(_strokeThickness/10);
    }
    auto subscribePropertyChanged(sunfleck::PropertyChangedHandler handler)
    {
        return changed_.subscribe(std::move(handler));
    }
    explicit EllipseModel(sunfleck::App& app) : app_(app) {}

private:
    sunfleck::App& app_;
    double _strokeThickness = 2;
    sunfleck::PropertyChangedEvent changed_;
};
