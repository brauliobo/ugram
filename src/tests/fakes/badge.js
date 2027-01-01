export function installAppBadge() {
  let badge = 0;
  Object.defineProperties(navigator, {
    setAppBadge: {configurable: true, async value(count) { badge = count; }},
    clearAppBadge: {configurable: true, async value() { badge = 0; }}
  });
  window.readAppBadge = () => badge;
}
