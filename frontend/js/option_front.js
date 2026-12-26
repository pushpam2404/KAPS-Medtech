// Shared by both front page options: the symptom box, its department, and the way to sign in.

App.front = (() => {
    const $ = (id) => document.getElementById(id);
    const input = $('ask-input');
    const said = $('said-text');

    const ask = App.ask({
        input,
        answer: $('ask-answer'),
        onChange({ text, dept }) {
            if (dept === undefined) {
                App.words.set(text);
                $('said').hidden = !text;
                said.textContent = text;
                said.dataset.len = App.lengthOf(text);
            }
            $('ask-go').textContent = dept ? `Book with ${dept}` : 'Book a visit';
            document.dispatchEvent(new CustomEvent('department', { detail: dept }));
        },
        onEnter: () => $('ask-form').requestSubmit(),
    });

    const onScreen = (el) => { const r = el.getBoundingClientRect(); return r.height > 0 && r.bottom > 0 && r.top < innerHeight; };
    const toInput = () => { window.scrollTo({ top: 0, behavior: 'instant' }); input.focus({ preventScroll: true }); };

    document.querySelector('[data-tries]').addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) { return; }
        ask.set(b.textContent);
        if (!onScreen(input)) { toInput(); }
    });
    $('ask-form').addEventListener('submit', (e) => {
        e.preventDefault();
        App.carry(input, () => {
            $('sign-in').scrollIntoView({ behavior: 'instant' });
            $('sign-in').focus({ preventScroll: true });
        }, () => (App.words.get() ? said : null));
    });
    $('said-change').addEventListener('click', (e) => {
        e.preventDefault();
        App.carry(said, toInput, () => input);
    });

    return {
        start: () => ask.set(App.words.get()),
        // Name the sentence on screen so the browser can carry it into the booking page.
        leaving(role) {
            const from = role !== 'doctor' && App.words.get() && [said, input].find((el) => onScreen(el));
            if (from) { from.style.viewTransitionName = 'words'; }
        },
    };
})();
