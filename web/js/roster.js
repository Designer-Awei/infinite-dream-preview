// The five visible slots have a spare card on either side. Recycle each card
// only beyond the clip edge so crossing the end never needs a scroll reset.
export function attachRoster(root, cards, initial, onSelect) {
  const count = cards.length;
  const wrap = n => n - count * Math.floor(n / count + .5);
  let position = initial, selected = initial, frame, drag, wheelTimer;
  function paint() {
    cards.forEach((card, i) => {
      const offset = wrap(i - position);
      card.style.setProperty("--slot", offset + 2);
      card.tabIndex = i === selected ? 0 : -1;
      card.setAttribute("aria-pressed", String(i === selected));
      card.classList.toggle("sel", i === selected);
    });
  }
  function stop() {
    cancelAnimationFrame(frame);
    clearTimeout(wheelTimer);
  }
  function snap(to) {
    stop();
    const from = position, delta = Math.round(to) - from;
    const start = performance.now(), duration = 150 + Math.min(Math.abs(delta), 3) * 62;
    const tick = now => {
      if (!root.isConnected) return;
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      position = from + delta * (1 - (1 - t) ** 3);
      if (t < 1) frame = requestAnimationFrame(tick);
      else {
        position = ((Math.round(to) % count) + count) % count;
        if (position !== selected) {
          selected = position;
          onSelect(selected);
        }
      }
      paint();
    };
    frame = requestAnimationFrame(tick);
  }
  const go = i => snap(position + wrap(i - position));
  const pitch = () => (root.getBoundingClientRect().width + parseFloat(getComputedStyle(root).columnGap)) / 5;
  root.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0 || drag) return;
    stop();
    drag = { id:e.pointerId, x:e.clientX, y:e.clientY, at:position, pitch:pitch(),
      last:e.timeStamp, velocity:0, moved:false, card:e.target.closest(".rcard") };
    root.setPointerCapture(e.pointerId);
  };
  root.onpointermove = e => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 6) return;
    drag.moved = true;
    const next = drag.at - dx / drag.pitch, dt = Math.max(8, e.timeStamp - drag.last);
    drag.velocity = .35 * drag.velocity + .65 * (next - position) / dt;
    drag.last = e.timeStamp;
    position = next;
    paint();
  };
  function finish(e) {
    if (drag?.id !== e.pointerId) return;
    const d = drag;
    drag = null;
    if (e.type !== "pointerup") return go(selected);
    if (!d.moved && d.card && Math.abs(e.clientY - d.y) < 8 && Math.abs(e.clientX - d.x) < 6)
      return go(cards.indexOf(d.card));
    const inertia = e.timeStamp - d.last > 90 ? 0 : Math.max(-2, Math.min(2, d.velocity * 120));
    snap(position + inertia);
  }
  root.onpointerup = root.onpointercancel = root.onlostpointercapture = finish;
  root.onwheel = e => {
    if (drag || e.ctrlKey) return;
    e.preventDefault();
    stop();
    const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    position += Math.max(-1, Math.min(1, dx * (e.deltaMode ? 24 : 1) / pitch()));
    paint();
    wheelTimer = setTimeout(() => snap(position), 85);
  };
  root.onkeydown = e => {
    if (drag || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    e.preventDefault();
    const step = e.key === "ArrowRight" ? 1 : -1;
    go(selected + step);
    cards[(selected + step + count) % count].focus({preventScroll:true});
  };
  cards.forEach((card,i) => {
    // Pointer capture handles physical taps. Keep keyboard and assistive clicks.
    card.onclick = e => { if (!e.detail && !drag) go(i); };
  });
  paint();
  return go;
}
