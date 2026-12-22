try { const t = localStorage.getItem('hop-theme'); if (t) document.documentElement.dataset.theme = t; } catch { /* private mode */ }
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) { document.documentElement.classList.add('rise'); setTimeout(() => { if (!window.hop) document.documentElement.classList.remove('rise'); }, 6000); }
