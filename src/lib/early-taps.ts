/**
 * Runs before the page's own code has loaded. A tap on a button that isn't working yet is kept,
 * and components/early-taps.tsx repeats it once the button works. Links and submit buttons are
 * left alone: the browser handles those without our code.
 */
export const KEEP_EARLY_TAPS = `(function () {
  var taps = [];
  function keep(event) {
    var target = event.target;
    var button = target && target.closest && target.closest("button");
    if (!button || button.type === "submit") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (taps.indexOf(button) < 0) taps.push(button);
  }
  document.addEventListener("click", keep, true);
  window.takeEarlyTaps = function () {
    document.removeEventListener("click", keep, true);
    return taps.splice(0);
  };
})();`;

declare global {
  interface Window {
    takeEarlyTaps?: () => HTMLButtonElement[];
  }
}
