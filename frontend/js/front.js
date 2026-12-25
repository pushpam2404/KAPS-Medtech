// Front page: the question works before anyone signs in, and what is typed follows the visitor to the sign-in form.

App.front = (() => {
    const $ = (id) => document.getElementById(id);
    const input = $('ask-input');
    const said = $('said-text');
    const show = (name, on) => document.querySelectorAll(`[data-if="${name}"]`).forEach((el) => { el.hidden = !on; });

    // The example visit keeps its own words. Typed words get their own row and never an answer.
    function place(text) {
        show('typed', Boolean(text));
        show('example', !text);
        const len = App.lengthOf(text);
        const row = $('row-typed');
        row.hidden = !text;
        row.classList.toggle('is-yours', Boolean(text));
        $('row-example').classList.toggle('is-yours', !text);
        for (const el of [row.querySelector('.words'), said]) {
            el.textContent = text;
            el.dataset.len = len;
        }
    }

    const ask = App.ask({
        input,
        answer: $('ask-answer'),
        onChange({ text, dept }) {
            if (dept === undefined) { App.words.set(text); place(text); }
            $('ask-go').textContent = dept ? `Book with ${dept}` : 'Book a visit';
            document.dispatchEvent(new Event('words-changed'));
        },
        onEnter: () => $('ask-form').requestSubmit(),
    });
    ask.set(App.words.get());

    $('tries').addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (b) { ask.set(b.textContent); }
    });

    const visible = (el) => { const r = el.getBoundingClientRect(); return r.height > 0 && r.bottom > 0 && r.top < innerHeight; };

    $('ask-form').addEventListener('submit', (e) => {
        e.preventDefault();
        App.carry(input, () => {
            $('sign-in').scrollIntoView({ behavior: 'instant' });
            $('sign-in').focus({ preventScroll: true });
        }, () => (App.words.get() ? said : null));
    });
    $('said-change').addEventListener('click', (e) => {
        e.preventDefault();
        App.carry(said, () => { window.scrollTo({ top: 0, behavior: 'instant' }); input.focus({ preventScroll: true }); }, () => input);
    });

    document.querySelectorAll('[data-day]').forEach((el) => {
        el.textContent = App.formatDate(App.dayISO(Number(el.dataset.day)));
    });

    return {
        // Name the sentence on screen so the browser can carry it into the booking page.
        leaving(role) {
            const from = role !== 'doctor' && App.words.get() && [said, input].find((el) => visible(el));
            if (from) { from.style.viewTransitionName = 'words'; }
        },
    };
})();
