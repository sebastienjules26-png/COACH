(() => {
  const button = document.getElementById('installCoach');
  let pending = null;
  const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const paint = () => { if (!button) return; button.textContent = installed() ? 'Appli installée ✓' : 'Installer COACH'; button.disabled = !!installed(); };
  paint();
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pending = e; paint(); });
  addEventListener('appinstalled', () => { pending = null; paint(); });
  if (button) button.addEventListener('click', async () => {
    if (!pending) { button.textContent = 'Chrome : menu ⋮ → Installer l’application'; return; }
    const p = pending; pending = null;
    try { await p.prompt(); await p.userChoice; } catch (e) {}
    paint();
  });
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    addEventListener('load', () => navigator.serviceWorker.register('./sw.js').then((reg) => {
      const offer = () => {
        if (!reg.waiting || !navigator.serviceWorker.controller || document.getElementById('coachUpdate')) return;
        const b = document.createElement('button');
        b.id = 'coachUpdate'; b.type = 'button'; b.className = 'btn lime upd'; b.textContent = 'Nouvelle version · Mettre à jour';
        b.onclick = () => { let done = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if (!done) { done = true; location.reload(); } }); reg.waiting && reg.waiting.postMessage('coach-update'); setTimeout(() => location.reload(), 4000); };
        document.body.appendChild(b);
      };
      reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
      offer();
      reg.addEventListener('updatefound', () => { const w = reg.installing; if (w) w.addEventListener('statechange', offer); });
    }).catch(() => {}));
  }
})();
