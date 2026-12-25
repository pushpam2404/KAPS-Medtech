// Doctor dashboard: what the current patient said, the day it sits in, and the visit being written up.

(() => {
    if (!App.checkAuth(['doctor'])) { return; }

    const $ = (id) => document.getElementById(id);
    const { esc } = App;

    const name = App.state.user.name || '';
    $('welcome-msg').textContent = /^Dr\.?\s/i.test(name) ? name : `Dr. ${name}`;
    $('role-badge').textContent = 'doctor';

    // ---------- Queue ----------

    const feature = $('visit-feature');
    let rows = null;
    let hours; // undefined while loading, null if that failed
    let day = App.todayISO();
    let selectedId = null;

    // Opening a patient's file is written to the audit log, so it is fetched once per patient and kept.
    const files = new Map();
    function patientFile(id) {
        if (!files.has(id)) {
            const file = App.api(`/doctor/patient/${id}`);
            files.set(id, file);
            file.then((data) => { file.data = data; }, () => { file.failed = true; });
        } else if (files.get(id).failed) {
            files.delete(id);
            return patientFile(id);
        }
        return files.get(id);
    }

    // Clinics run late, so a visit still booked today stays next even after its half hour.
    const nextVisit = () => rows.find((a) => a.appointment_date >= App.todayISO() && a.id !== treatment.current()?.id);
    const hasPassed = (a) => new Date(`${a.appointment_date}T${a.appointment_time}`).getTime() + 30 * 60 * 1000 < Date.now();
    // When the next visit's time has passed: whoever is booked after it today.
    function visitAfter(a) {
        if (a.id !== nextVisit()?.id || !hasPassed(a)) { return null; }
        const after = rows[rows.indexOf(a) + 1];
        return after?.appointment_date === App.todayISO() ? after : null;
    }
    const shownVisit = () => treatment.current() || rows.find((a) => a.id === selectedId) || nextVisit();

    function setFeature(html) {
        if (feature.dataset.rendered === html) { return; }
        const hadFocus = feature.contains(document.activeElement);
        const { action } = document.activeElement.dataset;
        feature.innerHTML = html;
        feature.dataset.rendered = html;
        if (hadFocus) { (feature.querySelector(`[data-action="${action}"]`) || feature.querySelector('h2')).focus({ preventScroll: true }); }
    }

    function focusFeature(selector = 'h2') {
        window.scrollTo(0, 0);
        feature.querySelector(selector)?.focus({ preventScroll: true });
    }
    const featureWords = () => feature.querySelector('.words');

    function lastTimeHtml(a) {
        const file = files.get(a.patient_id);
        if (!file) { patientFile(a.patient_id).then(render, render); }
        if (file?.failed) { return '<p class="hint">Earlier visits did not load. They load again when you start the visit.</p>'; }
        if (!file?.data) { return '<p class="hint">Looking up earlier visits</p>'; }
        const [last, ...older] = file.data.history;
        return last ? `
            <p class="who">Last time, ${esc(App.dayName(last.appointment_date.slice(0, 10)))}</p>
            <p class="reply-dx">${esc(last.diagnosis)}</p>
            ${last.advice ? `<p>${esc(last.advice)}</p>` : ''}
            ${older.length ? `<p class="who">Before that</p>${older.slice(0, 3).map((h) => `<p><b>${esc(h.diagnosis)}</b>, ${esc(App.dayName(h.appointment_date.slice(0, 10)))}</p>`).join('')}` : ''}` : '<p class="who">Last time</p><p>No earlier visits on record.</p>';
    }

    function renderFeature() {
        const a = shownVisit();
        if (!a) {
            setFeature(`
                ${savedNote()}
                <h2 class="words current-words" tabindex="-1">No one is waiting</h2>
                <p>When a patient books with you, their words appear here.</p>
                <picture>
                    <source type="image/avif" srcset="img/stethoscope.avif">
                    <img class="still" src="img/stethoscope.webp" alt="" width="1200" height="492" decoding="async">
                </picture>`);
            return;
        }
        const isNext = a.id === nextVisit()?.id;
        const after = visitAfter(a);
        const contact = files.get(a.patient_id)?.data?.patient;
        setFeature(`
            ${savedNote()}
            <p class="current-when"><b>${esc(a.appointment_time)}</b> ${esc(App.dayName(a.appointment_date))}, ${isNext ? 'next patient' : 'booked visit'}${hasPassed(a) ? '. <span class="tag">The time has passed</span>' : ''}</p>
            <h2 class="words current-words" data-len="${App.lengthOf(a.symptom_description || '')}" tabindex="-1">${esc(a.symptom_description || 'No reason given')}</h2>
            <div class="current-facts">
                <div>
                    <p class="who">Said by</p>
                    <p class="reply-dx">${esc(a.patient_name)}</p>
                    ${contact ? `<p>Phone ${esc(contact.phone || 'not on file')}</p><p>ID ${esc(contact.identifier || 'not on file')}</p>` : ''}
                </div>
                <div>${lastTimeHtml(a)}</div>
            </div>
            <div class="current-actions">
                <button type="button" class="btn btn-primary btn-big" data-action="start">Start visit</button>
                <button type="button" class="btn btn-quiet" data-action="cancel">Cancel appointment</button>
            </div>
            ${after ? `
            <p class="current-after">Not here yet? <b>${esc(after.patient_name)}</b> is booked at ${esc(after.appointment_time)}.
                <button type="button" class="link" data-action="after" data-apt-id="${after.id}">Start the ${esc(after.appointment_time)} visit instead</button></p>` : ''}`);
    }

    let saved = '';
    const savedNote = () => (saved ? `<p class="done-note">${esc(saved)}</p>` : '');

    function renderOverdue() {
        const overdue = rows.filter((a) => a.appointment_date < App.todayISO());
        $('overdue').hidden = !overdue.length;
        $('overdue-text').textContent = overdue.length === 1
            ? '1 visit from an earlier day is still open.'
            : `${overdue.length} visits from earlier days are still open.`;
    }

    function render() {
        const treating = Boolean(treatment.current());
        $('visit-layout').classList.toggle('is-treating', treating);
        feature.hidden = treating;
        if (!rows) { return; }
        renderFeature();
        renderOverdue();
        band.render({ rows, hours, day, shownId: shownVisit()?.id, nextId: nextVisit()?.id });
    }

    let request = 0;
    async function loadQueue() {
        request += 1;
        const mine = request;
        const data = await App.load('/doctor/queue');
        if (mine !== request) { return; }
        if (data) { rows = data.map((a) => ({ ...a, appointment_date: a.appointment_date.slice(0, 10) })); }
        if (rows) { render(); return; }
        setFeature(`
            <h2 class="words current-words" tabindex="-1">Your visits did not load</h2>
            <p>Check your connection, then try again.</p>
            <div class="current-actions"><button type="button" class="btn btn-primary btn-big" data-action="retry">Try again</button></div>`);
        band.renderFailed(day);
    }

    // The visit is finished or cancelled: the next patient's words come up from the list.
    function dropVisit(id, note = '') {
        rows = rows.filter((a) => a.id !== id);
        selectedId = null;
        saved = note;
        const next = nextVisit();
        if (next) { day = next.appointment_date; }
        App.carry(next && band.wordsOf(next.id), () => { render(); focusFeature(); }, featureWords);
        void loadQueue();
    }

    async function selectVisit(id, onDay = day) {
        if (treatment.current()?.id === id) { treatment.focusHeading(); return; }
        if (!(await treatment.leave())) { return; }
        App.carry(band.wordsOf(id), () => {
            selectedId = id;
            day = onDay;
            saved = '';
            render();
            focusFeature();
        }, featureWords);
    }

    function startVisit(a) {
        App.carry(a.id === shownVisit().id ? featureWords() : band.wordsOf(a.id), () => {
            selectedId = a.id;
            saved = '';
            treatment.open(a);
            render();
            treatment.focusHeading();
        }, () => $('p-reason'));
    }

    async function cancelVisit() {
        const a = shownVisit();
        const ok = await App.confirm(`Cancel the appointment with ${a.patient_name}? They will need to book again.`, {
            confirmLabel: 'Cancel appointment', cancelLabel: 'Keep appointment', danger: true,
        });
        if (!ok) { return; }
        try {
            await App.api('/doctor/cancel', 'POST', { appointment_id: a.id });
            App.showToast('Appointment cancelled.', 'success');
            dropVisit(a.id);
        } catch (error) {
            App.showToast(error.error || 'Could not cancel the appointment.', 'error');
        }
    }

    const treatment = App.doctorTreatment($('treatment'), {
        patientFile,
        onBack() { render(); focusFeature('[data-action="start"]'); },
        onSaved(id) {
            const { patient_id: patientId, patient_name: patient } = rows.find((a) => a.id === id);
            files.delete(patientId); // there is a new earlier visit now
            dropVisit(id, `Saved. ${patient} can read it now.`);
        },
    });
    const band = App.doctorDay($('day'), {
        onSelect: (id) => void selectVisit(id),
        onDay(picked) { day = picked; if (rows) { render(); } else { band.renderFailed(day); } },
    });

    feature.addEventListener('click', (e) => {
        const button = e.target.closest('[data-action]');
        if (!button) { return; }
        const actions = {
            start: () => startVisit(shownVisit()),
            after: () => startVisit(rows.find((a) => a.id === Number(button.dataset.aptId))),
            cancel: cancelVisit,
            retry: loadQueue,
        };
        void actions[button.dataset.action]();
    });
    $('overdue-btn').addEventListener('click', () => {
        const overdue = rows.filter((a) => a.appointment_date < App.todayISO()).at(-1);
        void selectVisit(overdue.id, overdue.appointment_date);
    });

    // ---------- Tabs ----------

    const schedule = App.doctorSchedule({ onChange(a) { hours = a; render(); } });

    const tabs = [$('tab-queue'), $('tab-schedule')];
    const panels = [$('panel-queue'), $('panel-schedule')];

    function selectTab(i, focus = false) {
        tabs.forEach((t, n) => {
            t.setAttribute('aria-selected', String(n === i));
            t.tabIndex = n === i ? 0 : -1;
            panels[n].hidden = n !== i;
        });
        if (focus) { tabs[i].focus(); }
        if (i === 1) { void schedule.load(); }
    }
    tabs.forEach((t, i) => {
        t.addEventListener('click', () => selectTab(i));
        t.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); selectTab(1 - i, true); }
        });
    });

    void schedule.load();
    void loadQueue();
    setInterval(render, 60 * 1000); // a visit's time can pass while the page is open
})();
