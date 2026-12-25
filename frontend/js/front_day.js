// The example clinic day: sixteen half hours that answer pointer, touch and arrow keys.

App.frontDay = (() => {
    const TAKEN = new Set(['09:30', '10:00', '12:00', '13:00', '14:30', '16:00']);
    const two = (n) => String(n).padStart(2, '0');
    const clock = (minutes) => `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
    const starts = Array.from({ length: 16 }, (_, i) => 9 * 60 + i * 30);

    const box = document.getElementById('day-slots');
    const stored = sessionStorage.getItem('slot');
    const free = starts.map(clock).filter((t) => !TAKEN.has(t));
    let picked = free.includes(stored) ? stored : '11:00';

    box.innerHTML = starts.map(clock).map((t) => `
        <label class="day-slot">
            <input type="radio" name="slot" class="visually-hidden" value="${t}"${TAKEN.has(t) ? ' disabled' : ''}${t === picked ? ' checked' : ''}>
            <span class="slot-block"><b>${t}</b><small>${TAKEN.has(t) ? 'taken' : 'free'}</small></span>
        </label>`).join('');

    const slots = [...box.querySelectorAll('.slot-block')];
    box.querySelectorAll('.day-slot').forEach((el, i) => el.style.setProperty('--i', i));

    function show(time) {
        const [h, m] = time.split(':').map(Number);
        document.querySelectorAll('[data-pick]').forEach((el) => { el.textContent = time; });
        document.querySelectorAll('[data-pick-end]').forEach((el) => { el.textContent = clock(h * 60 + m + 30); });
        document.querySelectorAll('[data-take]').forEach((el) => { el.textContent = `Sign in to book ${time}`; });
    }
    show(picked);

    box.addEventListener('change', (e) => {
        picked = e.target.value;
        sessionStorage.setItem('slot', picked);
        show(picked);
        box.dispatchEvent(new Event('daypick', { bubbles: true }));
    });

    // Blocks near the pointer stand up, the way a finger runs along a row of files.
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    function lift(x, y) {
        slots.forEach((slot) => {
            const r = slot.getBoundingClientRect();
            const near = x === null ? 0 : Math.max(0, 1 - Math.hypot(x - (r.left + r.width / 2), Math.max(0, r.top - y, y - r.bottom)) / 150);
            slot.style.setProperty('--lift', near.toFixed(3));
        });
    }
    box.addEventListener('pointermove', (e) => { if (!still.matches && e.pointerType === 'mouse') { lift(e.clientX, e.clientY); } });
    box.addEventListener('pointerleave', () => lift(null));

    return {
        box,
        chosen: () => box.querySelector('input:checked + .slot-block'),
    };
})();
