/* Side drawer with focus management: focus moves in, Escape/backdrop closes, focus returns. */
let opener = null;

export function openDrawer(html, label = "Details") {
  const d = document.getElementById("drawer");
  opener = document.activeElement;
  d.querySelector(".drawer-body").innerHTML = html;
  d.querySelector(".drawer-panel").setAttribute("aria-label", label);
  d.hidden = false;
  document.body.classList.add("no-scroll");
  requestAnimationFrame(() => d.querySelector(".drawer-close").focus());
}

export function closeDrawer() {
  const d = document.getElementById("drawer");
  if (d.hidden) return;
  d.hidden = true;
  document.body.classList.remove("no-scroll");
  opener?.focus?.();
}

export function initDrawer() {
  const d = document.getElementById("drawer");
  d.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeDrawer(); });
  document.addEventListener("keydown", (e) => {
    if (d.hidden) return;
    if (e.key === "Escape") closeDrawer();
    if (e.key === "Tab") { // keep focus inside the drawer
      const f = [...d.querySelectorAll("a[href],button:not([disabled]),[tabindex='0'],summary")];
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });
}
