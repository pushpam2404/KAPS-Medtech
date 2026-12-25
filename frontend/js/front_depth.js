// Depth around the story: the clinic day ruled behind the page with your half hour's column, and the strip that drops in over it.
(() => {
    const root = document.documentElement;
    const inputs = [...App.frontDay.box.querySelectorAll('input')];
    const cells = document.getElementById('bar-slots');
    const ruled = document.getElementById('ruled');
    const bar = document.getElementById('daybar');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');

    cells.innerHTML = inputs.map((i) => `<i class="${i.disabled ? 'is-taken' : ''}"></i>`).join('');

    function mark() {
        const at = inputs.findIndex((i) => i.checked);
        ruled.style.setProperty('--pick', at);
        [...cells.children].forEach((c, n) => c.classList.toggle('is-picked', n === at));
    }
    App.frontDay.box.addEventListener('daypick', mark);
    mark();

    let queued = false;
    function fill() {
        queued = false;
        const max = root.scrollHeight - window.innerHeight;
        ruled.style.setProperty('--p', still.matches || max <= 0 ? 1 : Math.min(1, window.scrollY / max).toFixed(3));
    }
    window.addEventListener('scroll', () => {
        if (!queued) { queued = true; requestAnimationFrame(fill); }
    }, { passive: true });
    still.addEventListener('change', fill);
    fill();

    new IntersectionObserver(([day]) => bar.classList.toggle('is-shown', !day.isIntersecting), { rootMargin: '-50% 0px -49% 0px' })
        .observe(document.querySelector('.day'));
    document.getElementById('bar-take').addEventListener('click', () => document.getElementById('take-btn').click());
})();
