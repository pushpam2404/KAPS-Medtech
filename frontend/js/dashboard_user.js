// Student and staff pages: Today, booking and past visits, and the words that move between them.

(() => {
    if (!App.checkAuth(['student', 'staff'])) { return; }

    const $ = (id) => document.getElementById(id);
    $('welcome-msg').textContent = App.state.user.name || '';
    $('role-badge').textContent = App.state.role;

    const TITLES = { 'view-today': 'Today', 'view-book': 'Book a visit', 'view-history': 'Your visits' };
    let from = 'view-today'; // where leaving the booking goes back to

    function show(id) {
        document.querySelectorAll('.view').forEach((v) => { v.hidden = v.id !== id; });
        document.querySelectorAll('.place').forEach((b) => {
            if (b.dataset.view === id) { b.setAttribute('aria-current', 'page'); } else { b.removeAttribute('aria-current'); }
        });
        document.title = `${TITLES[id]} - KAPS MedTech`;
        if (id !== 'view-book') { from = id; }
        window.scrollTo(0, 0);
    }

    const rowWords = (button) => button.closest('li').querySelector('.words');

    const change = (mode) => async (visit, button) => {
        const words = rowWords(button);
        const opened = await booking.change(mode, visit);
        if (opened) { App.carry(words, () => { show('view-book'); opened(); }, booking.words); }
    };
    const move = change('move');
    const cancel = change('cancel');

    const today = App.patientToday({
        onMove: move,
        onCancel: cancel,
        async onComeBack(reminder) {
            const opened = await booking.comeBack(reminder);
            if (opened) { App.carry(null, () => { show('view-book'); opened(); }, () => null); }
        },
    });
    const history = App.patientHistory({ onMove: move, onCancel: cancel });

    // ---------- The question ----------

    let asked = { text: '', dept: undefined };
    const ask = App.ask({
        input: $('ask-input'),
        answer: $('ask-answer'),
        onChange(result) { asked = result; App.words.set(result.text); },
        onEnter: () => $('ask-form').requestSubmit(),
    });

    function startBooking(from_) {
        App.carry(from_, () => { show('view-book'); booking.start({ reason: asked.text, dept: asked.dept }); }, booking.words);
    }
    $('ask-form').addEventListener('submit', (e) => {
        e.preventDefault();
        startBooking($('ask-input'));
    });

    // ---------- Booking ----------

    const booking = App.patientBooking({
        async onDone({ mode, message, ...slot }) {
            if (mode === 'book') { ask.set(''); }
            await today.load();
            App.carry(booking.words(), () => {
                today.note(message);
                today.render();
                show('view-today');
                $('today-note').focus({ preventScroll: true });
                $('today-note').scrollIntoView({ block: 'nearest' });
            }, () => today.wordsAt(slot));
        },
        onLeave(mode) {
            if (mode === 'book') { ask.set(App.words.get()); }
            App.carry(booking.words(), () => show(from), () => (mode === 'book' && App.words.get() && from === 'view-today' ? $('ask-input') : null));
        },
    });

    document.querySelectorAll('.place').forEach((b) => b.addEventListener('click', () => {
        const id = b.dataset.view;
        ask.set(App.words.get());
        today.note('');
        App.carry(null, () => show(id), () => null);
        void (id === 'view-today' ? today : history).refresh();
    }));

    // ---------- Arriving ----------

    // Words typed before signing in go straight on to booking, already in the sentence at first paint.
    const words = App.words.get();
    const picked = App.picked.get();
    App.picked.set(null);
    if (words || picked) {
        show('view-book');
        booking.start({ reason: words, picked });
        App.arrive(booking.words());
    }
    void today.refresh();
})();
