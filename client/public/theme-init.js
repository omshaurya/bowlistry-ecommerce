// Applies the saved colour mode before the page paints, so dark mode (the default) never flashes light.
// Mirrors the "dark" setting in client/src/store.js (persist key and version).
(function () {
  var dark = true;
  try {
    var saved = JSON.parse(localStorage.getItem("bowlistry-shopping-preferences"));
    if (saved && saved.version >= 1 && saved.state && saved.state.dark === false)
      dark = false;
  } catch (e) {}
  document.documentElement.classList.toggle("dark", dark);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", dark ? "#191522" : "#38245b");
})();
