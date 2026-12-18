/**
 * Small enhancements for the tile grids (site.css "Tiles").
 *
 * Role filter: a grid whose tiles carry .audience tags (Lunex Auto
 * features) gets an "All / Owner / Cashier / Driver" switch that dims the
 * tiles meant for someone else. Without JS every tile simply shows.
 */

export function enhanceTiles() {
  document.querySelectorAll<HTMLElement>('.tile-grid').forEach((grid) => {
    if (grid.dataset.roleFilter !== undefined) return;
    const tiles = Array.from(grid.querySelectorAll<HTMLElement>(':scope > .tile'));
    const tagged = tiles.filter((t) => t.querySelector('.audience'));
    if (tagged.length < 4) return;
    grid.dataset.roleFilter = '';

    const rolesOf = new Map<HTMLElement, string[]>();
    const counts = new Map<string, number>();
    for (const tile of tagged) {
      const roles = Array.from(tile.querySelectorAll('.audience span')).map((s) => s.textContent!.trim());
      rolesOf.set(tile, roles);
      roles.forEach((r) => counts.set(r, (counts.get(r) || 0) + 1));
    }

    const bar = document.createElement('div');
    bar.className = 'role-filter';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Show features for');

    const options = [['All', tagged.length] as const, ...Array.from(counts.entries())];
    const buttons = options.map(([role, n]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.role = role;
      b.setAttribute('aria-pressed', String(role === 'All'));
      b.innerHTML = `<span></span><small></small>`;
      b.querySelector('span')!.textContent = role;
      b.querySelector('small')!.textContent = String(n);
      bar.appendChild(b);
      return b;
    });

    function pick(role: string) {
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.role === role)));
      grid.classList.toggle('is-filtered', role !== 'All');
      for (const tile of tagged) {
        const roles = rolesOf.get(tile)!;
        const match = role === 'All' || roles.includes(role);
        tile.classList.toggle('is-dim', !match);
        tile.querySelectorAll<HTMLElement>('.audience span').forEach((s) => {
          s.classList.toggle('is-match', role !== 'All' && s.textContent!.trim() === role);
        });
      }
    }

    bar.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLButtonElement>('button[data-role]');
      if (b) pick(b.dataset.role!);
    });

    grid.before(bar);
  });
}
