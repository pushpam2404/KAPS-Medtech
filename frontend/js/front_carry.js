// The chosen block leaves the day, rides down the page and ends beside sign-in.

(() => {
    const story = document.getElementById('story');
    const carry = document.getElementById('carry');
    const time = carry.querySelector('.carry-time');
    const stage = document.getElementById('carry-faces');
    const chapters = [...story.querySelectorAll('.chapter')];
    const faces = chapters.map((c) => c.querySelector('.face'));
    // The block shows copies: its column is hidden from screen readers, so the originals stay put.
    const copies = faces.map((f) => f.cloneNode(true));
    stage.append(...copies);

    const where = document.getElementById('where');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const wide = window.matchMedia('(min-width: 900px)');
    let shift = { x: 0, y: 0 };
    let queued = false;

    function seat() {
        story.classList.toggle('is-carried', !still.matches);
        fly();
    }

    const keep = () => sessionStorage.setItem('slot', App.frontDay.box.querySelector('input:checked').value);

    function setChapter(name) {
        story.dataset.at = name;
        copies.forEach((f) => f.classList.toggle('is-current', f.dataset.face === name));
        where.querySelectorAll('a').forEach((a) => {
            if (a.dataset.to === name) { a.setAttribute('aria-current', 'true'); }
            else { a.removeAttribute('aria-current'); }
        });
    }

    const clamp = (n) => Math.min(1, Math.max(0, n));
    const mix = (a, b, t) => a + (b - a) * t;

    function reset() {
        shift = { x: 0, y: 0 };
        for (const el of [carry, time]) { el.style.removeProperty('transform'); }
        carry.style.removeProperty('clip-path');
        carry.style.removeProperty('--arrived');
    }

    // Where the block is between its place in the day (0) and its seat in the story (1).
    function fly() {
        queued = false;
        if (still.matches) { App.frontDay.box.classList.remove('is-away'); reset(); return; }
        const seatTop = Number.parseFloat(getComputedStyle(carry).top) || 0;
        const end = story.getBoundingClientRect().top + window.scrollY - seatTop;
        const p = clamp(window.scrollY / Math.max(1, end));
        carry.classList.toggle('is-home', p < 0.004);
        App.frontDay.box.classList.toggle('is-away', p >= 0.004);
        if (p >= 1) { reset(); return; }

        const t = p * p * (3 - 2 * p);
        const cell = App.frontDay.chosen();
        const from = cell.getBoundingClientRect();
        const now = carry.getBoundingClientRect();
        const to = { left: now.left - shift.x, top: now.top - shift.y, width: carry.offsetWidth, height: carry.offsetHeight };
        shift = { x: (from.left - to.left) * (1 - t), y: (from.top - to.top) * (1 - t) };
        carry.style.transform = `translate(${shift.x}px, ${shift.y}px)`;
        carry.style.clipPath = `inset(0 ${mix(to.width - from.width, 0, t)}px ${mix(to.height - from.height, 0, t)}px 0 round 6px)`;
        carry.style.setProperty('--arrived', clamp((t - 0.6) / 0.4).toFixed(3));

        // The time starts at the size and spot it has in the small block.
        const small = cell.querySelector('b');
        const scale = Number.parseFloat(getComputedStyle(small).fontSize) / Number.parseFloat(getComputedStyle(time).fontSize);
        const dx = small.offsetLeft + cell.clientLeft - time.offsetLeft;
        const dy = small.offsetTop + cell.clientTop - time.offsetTop;
        time.style.transform = `translate(${mix(dx, 0, t)}px, ${mix(dy, 0, t)}px) scale(${mix(scale, 1, t)})`;
    }

    const queue = () => {
        if (!queued) { queued = true; requestAnimationFrame(fly); }
    };
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    wide.addEventListener('change', queue);
    still.addEventListener('change', seat);

    const watcher = new IntersectionObserver((entries) => {
        for (const entry of entries) {
            if (entry.isIntersecting) { setChapter(entry.target.dataset.chapter); }
        }
    }, { rootMargin: '-50% 0px -49% 0px' });
    chapters.forEach((c) => watcher.observe(c));
    // The marker stays out of the way while the day itself is on screen.
    new IntersectionObserver(([day]) => where.classList.toggle('is-shown', !day.isIntersecting), { rootMargin: '-50% 0px -49% 0px' })
        .observe(document.querySelector('.day'));

    // ---------- Taking a time ----------

    // A tap on the half hour already marked fires no change event, but it is still a pick.
    App.frontDay.box.addEventListener('click', (e) => { if (e.target.matches('input')) { keep(); } });

    // Picking only marks the half hour. The button, or Enter, goes to sign-in and the block travels with it.
    function travel() {
        keep();
        const signIn = chapters.at(-1);
        signIn.scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth' });
        signIn.focus({ preventScroll: true });
    }
    App.frontDay.box.addEventListener('keydown', (e) => { if (e.key === 'Enter') { travel(); } });
    document.getElementById('take-btn').addEventListener('click', travel);
    App.frontDay.box.addEventListener('daypick', queue);

    // Carry whichever copy of the block is on screen over to the next page.
    window.addEventListener('pageswap', (e) => {
        // The doctor's block is someone else's visit, so the picked half hour has nothing to grow into.
        if (e.activation?.entry.url.includes('dashboard_doctor')) {
            App.frontDay.chosen().style.viewTransitionName = 'none';
            return;
        }
        const home = window.scrollY < window.innerHeight / 3;
        const signIn = chapters.at(-1).getBoundingClientRect().top < window.innerHeight / 2;
        if (home || !signIn) { return; }
        const target = still.matches || getComputedStyle(carry).display === 'none' ? faces.at(-1) : carry;
        App.frontDay.chosen().style.viewTransitionName = 'none';
        target.style.viewTransitionName = 'slot-block';
    });

    setChapter('book');
    seat();
})();
