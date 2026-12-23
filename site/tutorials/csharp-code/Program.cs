using Sunfleck;

using (var app = new App())
{
    var text = app.CreateNode(NodeKind.TextBlock);
    text.Text = "Hello Sunfleck";
    app.SetRoot(text);
    app.OpenWindow();
    app.Run();
}
