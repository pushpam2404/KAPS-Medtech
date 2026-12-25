// The sentence travels down the page with the scroll: question, doctor's list, visit, record.
// At rest it is ordinary text. Only between two places does a copy fly, with even scaling, so letters never stretch.

(() => {
    const $ = (id) => document.getElementById(id);
    const input = $('ask-input');
    const example = $('row-example').querySelector('.words');
    const typed = $('row-typed').querySelector('.words');
    const answer = $('answer-words');
    const calm = matchMedia('(prefers-reduced-motion: reduce)');

    const flyer = document.createElement('p');
    flyer.className = 'words flyer';
    flyer.setAttribute('aria-hidden', 'true');
    flyer.hidden = true;
    document.body.append(flyer);

    let legs = [];

    // Where an element's text starts on the page, and how large it is set.
    function spot(el) {
        const r = el.getBoundingClientRect();
        const css = getComputedStyle(el);
        return {
            x: r.left + Number.parseFloat(css.paddingLeft),
            y: r.top + scrollY + Number.parseFloat(css.paddingTop),
            size: Number.parseFloat(css.fontSize),
            width: r.width - Number.parseFloat(css.paddingLeft) - Number.parseFloat(css.paddingRight),
        };
    }

    function measure() {
        const mine = input.value.trim();
        // Lift off and land when the two places reach these heights in the window. The answer is held
        // near the top until it has been read, so the words never cross it at reading height.
        const stops = [
            [input, mine ? typed : example, 0.3, 0.55],
            [example, answer, 0.3, 0.5],
            [answer, $('keep-words'), 0.12, 0.36],
        ];
        legs = calm.matches ? [] : stops.map(([from, to, lift, land]) => {
            const a = spot(from);
            const b = spot(to);
            const start = Math.max(8, a.y - innerHeight * lift);
            return { a, b, from, to, start, end: Math.max(start + 1, b.y - innerHeight * land) };
        });
        [example, typed, answer, $('keep-words')].forEach((el) => el.classList.remove('is-awaited'));
        draw();
    }

    const mix = (a, b, t) => a + (b - a) * t;
    let flying = null;

    function draw() {
        let current = null;
        for (const leg of legs) {
            const t = (scrollY - leg.start) / (leg.end - leg.start);
            leg.to.classList.toggle('is-awaited', t < 1);
            if (t > 0 && t < 1) { current = { leg, t }; }
        }
        // The place they are leaving is empty too, except the question, which someone may be typing in.
        if (current && current.leg.from !== input) { current.leg.from.classList.add('is-awaited'); }
        const landed = !legs.length || scrollY >= legs[1].end;
        $('answer').classList.toggle('is-waiting', !landed);
        flyer.hidden = !current;
        if (!current) { flying = null; return; }

        const { leg: { a, b, to }, t } = current;
        if (flying !== to) {
            flying = to;
            flyer.textContent = to.textContent;
            flyer.style.fontSize = `${Math.max(a.size, b.size)}px`;
            flyer.style.maxWidth = `${(b.width / b.size) * Math.max(a.size, b.size) + 2}px`;
        }
        const soft = t * t * (3 - 2 * t);
        const scale = mix(a.size, b.size, soft) / Math.max(a.size, b.size);
        flyer.style.transform = `translate(${mix(a.x, b.x, soft)}px, ${mix(a.y, b.y, t) - scrollY}px) scale(${scale})`;
        flyer.style.setProperty('--lift', Math.min(1, t * 14, (1 - t) * 14));
    }

    let queued = false;
    const later = (job) => () => {
        if (queued) { return; }
        queued = true;
        requestAnimationFrame(() => { queued = false; job(); });
    };
    addEventListener('scroll', later(draw), { passive: true });
    new ResizeObserver(measure).observe(document.querySelector('main'));
    addEventListener('resize', measure);
    calm.addEventListener('change', measure);
    document.addEventListener('words-changed', measure);
    void document.fonts.ready.then(measure);
})();
