// 시작: 화면을 붙이고 홈을 연다.
(async () => {
  Shell.init();
  for (const page of [HomePage, MarketPage, ItemsPage, TodoPage, SettingsPage]) Shell.addPage(page);
  await App.load();
  App.onChange(Shell.render);
  Shell.go('home');
  Shell.render(App.state);
})();
