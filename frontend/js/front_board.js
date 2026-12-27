// The department signs, and the board of free times beside the symptom box that they switch.

(() => {
    const $ = (id) => document.getElementById(id);
    const { esc } = App;
    const SHOWN = matchMedia('(max-width: 700px)').matches ? 2 : 4;
    const list = new Intl.ListFormat('en-GB');
    const board = $('board');
    const select = $('board-dept');
    const signs = $('signs');
    let run = 0;

    const nextDay = (doctor) => doctor.days.find((d) => d.free.length);

    function rowHtml(doctor) {
        const day = nextDay(doctor);
        const slots = day && day.free.map((time) => `
            <li><button type="button" class="slot" data-doctor-id="${doctor.id}" data-doctor="${esc(doctor.name)}" data-date="${day.date}" data-time="${time}">${time}</button></li>`);
        return `
            <li class="board-row">
                <div><h3>${esc(doctor.name)}</h3><p>${day ? esc(App.dayName(day.date)) : 'Full for two weeks'}</p></div>
                ${day ? `<ul class="slots">${slots.join('')}</ul>` : ''}
            </li>`;
    }

    async function show(dept) {
        if (board.dataset.dept === dept) { return; }
        board.dataset.dept = dept;
        select.value = dept;
        $('board-sign').setAttribute('href', App.signHref(dept));
        for (const b of signs.querySelectorAll('[data-dept]')) { b.setAttribute('aria-pressed', String(b.dataset.dept === dept)); }
        run += 1;
        const mine = run;
        $('board-rows').setAttribute('aria-busy', 'true');
        const doctors = await App.loadDoctors(dept);
        if (mine !== run) { return; }
        $('board-rows').removeAttribute('aria-busy');
        if (!doctors) {
            board.dataset.dept = '';
            $('board-rows').innerHTML = '<li class="board-row"><p>The free times did not load. Pick the department again to retry.</p></li>';
            $('board-more').textContent = '';
            return;
        }
        doctors.sort((a, b) => (nextDay(a)?.date ?? '9').localeCompare(nextDay(b)?.date ?? '9'));
        $('board-rows').innerHTML = doctors.slice(0, SHOWN).map(rowHtml).join('');
        const others = doctors.slice(SHOWN).map((d) => d.name);
        $('board-more').textContent = others.length ? `Also here: ${list.format(others)}.` : '';
    }

    function showPicked() {
        const slot = App.picked.get();
        $('picked').hidden = !slot;
        if (!slot) { return; }
        $('picked-text').textContent = `${App.dayName(slot.date)}, ${slot.time} with ${slot.doctor}`;
        $('h-signin').textContent = 'Sign in to book it';
    }

    select.innerHTML = App.DEPARTMENTS.map((d) => `<option>${d}</option>`).join('');
    signs.innerHTML = `${App.DEPARTMENTS.map((d) => `
        <li><button type="button" class="sign" data-dept="${d}"><svg class="pictogram" aria-hidden="true"><use href="${App.signHref(d)}"/></svg><span>${d}</span></button></li>`).join('')}
        <li class="sign-unsure"><button type="button" class="sign"><b aria-hidden="true">?</b><span>Not sure? Type what's wrong</span></button></li>`;

    board.tabIndex = -1;
    select.addEventListener('change', () => void show(select.value));
    signs.addEventListener('click', (e) => {
        const b = e.target.closest('.sign');
        if (!b) { return; }
        if (!b.dataset.dept) { App.front.toInput(); return; }
        void show(b.dataset.dept);
        board.scrollIntoView({ block: 'center' });
        board.focus({ preventScroll: true });
    });
    $('board-rows').addEventListener('click', (e) => {
        const b = e.target.closest('.slot');
        if (!b) { return; }
        const { doctorId, doctor, date, time } = b.dataset;
        App.picked.set({ dept: board.dataset.dept, doctorId: Number(doctorId), doctor, date, time });
        showPicked();
        $('sign-in').scrollIntoView();
        $('sign-in').focus({ preventScroll: true });
    });
    document.addEventListener('department', (e) => { if (e.detail) { void show(e.detail); } });
    void show('Neurology');
    showPicked();
    App.front.start();
})();
