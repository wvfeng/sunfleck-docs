#include <sunfleck/choice.hpp>

// 传入空的文本源，使用期间保持 source 存活。
sunfleck::EditableChoice mountChoice(sunfleck::App& app, sunfleck::PropertyModel& source)
{
    source.enableTextCollection();
    const char* cities[] = {"北京", "南京", "上海", "杭州", "深圳"};
    source.spliceItems(0, 0, cities);
    sunfleck::EditableChoice choice(app, source);
    choice.select(source.item(2).first);
    app.findFleckNode("input-host").append(choice.root());
    return choice;
}
