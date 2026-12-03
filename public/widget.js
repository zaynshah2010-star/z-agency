/*
 * Website chat embed.
 * Usage: <script src="https://YOUR-APP-URL/widget.js" data-shop="your-chat-link" async></script>
 * Adds the shop's AI receptionist as a floating button in the bottom-right corner.
 */
(function () {
  var script = document.currentScript;
  if (!script || window.__receptionistLoaded) return;
  window.__receptionistLoaded = true;

  var shop = script.getAttribute("data-shop") || "";
  if (!/^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$/.test(shop)) {
    console.warn("[receptionist] Add a valid data-shop attribute to the widget script tag.");
    return;
  }

  var origin = new URL(script.src).origin;
  var frame = document.createElement("iframe");
  var isOpen = false;

  frame.src = origin + "/embed/" + encodeURIComponent(shop);
  frame.title = "Chat with us";
  frame.setAttribute("allowtransparency", "true");
  var s = frame.style;
  s.position = "fixed";
  s.right = "0";
  s.bottom = "0";
  s.border = "0";
  s.zIndex = "2147483000";
  s.background = "transparent";
  s.colorScheme = "normal";

  function size() {
    var mobile = window.innerWidth < 640;
    if (isOpen) {
      s.width = mobile ? "100vw" : "440px";
      s.height = mobile ? "100dvh" : "min(760px, 100dvh)";
    } else {
      s.width = "96px";
      s.height = "96px";
    }
  }

  window.addEventListener("message", function (event) {
    if (event.origin !== origin || event.source !== frame.contentWindow || !event.data) return;
    if (event.data.type === "receptionist:resize") {
      isOpen = !!event.data.open;
      size();
    } else if (event.data.type === "receptionist:hide") {
      frame.remove();
    }
  });
  window.addEventListener("resize", size);

  size();
  (document.body || document.documentElement).appendChild(frame);
})();
