// A banner for "the server cannot be reached". api.js reports every request:
// a network failure shows it, the next answer from the server (any status) hides it.

let banner = null;
let reachable = true;

export function setServerReachable(ok) {
  if (ok === reachable) return;
  reachable = ok;

  if (ok) {
    banner?.remove();
    banner = null;
    return;
  }

  banner = document.createElement("div");
  banner.className = "banner";
  banner.setAttribute("role", "alert");

  const text = document.createElement("span");
  text.textContent = "We can't reach the server right now. Check your internet connection and try again.";

  const retry = document.createElement("button");
  retry.type = "button";
  retry.className = "btn btn--quiet btn--small";
  retry.textContent = "Try again";
  retry.addEventListener("click", () => window.location.reload());

  banner.append(text, retry);
  document.body.prepend(banner);
}
