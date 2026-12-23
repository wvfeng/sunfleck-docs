using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using Sunfleck;
using Sunfleck.Generated;

using (var app = new App())
{
    app.RegisterFleckBindings();
    var xml = File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "main.fleck"));
    using (var page = app.LoadFleck(xml, new Counter()))
    {
        app.OpenWindow();
        app.Run();
    }
}

public sealed partial class Counter : ObservableObject
{
    [ObservableProperty] private int count;

    [RelayCommand]
    private void Increment() => Count++;
}
