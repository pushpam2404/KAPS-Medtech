// Doctor dashboard: who is next, the day they sit in, and the visit being treated.

document.addEventListener('DOMContentLoaded', () => {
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

    const longDay = (iso) => {
        const [y, m, d] = iso.split('-').map(Number);
        return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    };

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

    function setFeature(html, state = '') {
        feature.classList.toggle('is-loading', state === 'loading');
        feature.classList.toggle('is-empty', state === 'empty');
        if (feature.dataset.rendered === html) { return; }
        const hadFocus = feature.contains(document.activeElement);
        const action = document.activeElement.dataset.action;
        feature.innerHTML = html;
        feature.dataset.rendered = html;
        if (hadFocus) { (feature.querySelector(`[data-action="${action}"]`) || feature.querySelector('h2')).focus({ preventScroll: true }); }
    }

    function focusFeature(selector = 'h2') {
        feature.scrollIntoView({ block: 'nearest' });
        feature.querySelector(selector)?.focus({ preventScroll: true });
    }

    function renderFeature() {
        const a = shownVisit();
        if (!a) {
            setFeature(`
                <div>
                    <h2 class="slot-feature-title visit-name" tabindex="-1">No visits booked</h2>
                    <p>When a patient books with you, their visit appears here.</p>
                </div>`, 'empty');
            return;
        }
        const today = App.todayISO();
        const date = a.appointment_date === today ? 'today' : longDay(a.appointment_date);
        const isNext = a.id === nextVisit()?.id;
        const after = visitAfter(a);
        setFeature(`
            <p class="slot-feature-time">${esc(a.appointment_time)}</p>
            <div>
                <p class="visit-when">${isNext ? 'Next patient' : 'Booked visit'}, ${esc(date)}</p>
                <h2 class="slot-feature-title visit-name" tabindex="-1">${esc(a.patient_name)}</h2>
                <p class="visit-reason">Reason: ${esc(a.symptom_description || 'Not given')}</p>
                ${hasPassed(a) ? '<p>This time has passed. Start the visit to write it up, or cancel it.</p>' : ''}
            </div>
            <div class="visit-actions">
                <button type="button" class="btn start-btn" data-action="start">Start visit</button>
                <button type="button" class="btn cancel-btn" data-action="cancel">Cancel appointment</button>
            </div>
            ${after ? `
            <div class="visit-after">
                <p>Not here yet? <strong>${esc(after.patient_name)}</strong> is booked next, at ${esc(after.appointment_time)}.</p>
                <button type="button" class="btn after-btn" data-action="after" data-apt-id="${after.id}">Start the ${esc(after.appointment_time)} visit instead</button>
            </div>` : ''}`);
    }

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
            <div>
                <h2 class="slot-feature-title visit-name" tabindex="-1">Your visits could not be loaded</h2>
                <p>Check your connection, then try again.</p>
            </div>
            <button type="button" class="btn retry-btn" data-action="retry">Try again</button>`, 'empty');
        band.renderFailed(day);
    }

    // The visit is finished or cancelled: drop it now, then catch up with the server.
    function dropVisit(id) {
        rows = rows.filter((a) => a.id !== id);
        selectedId = null;
        render();
        focusFeature();
        void loadQueue();
    }

    async function selectVisit(id, onDay = day) {
        if (treatment.current()?.id === id) { treatment.focusHeading(); return; }
        if (!(await treatment.leave())) { return; }
        selectedId = id;
        day = onDay;
        render();
        focusFeature();
    }

    function startVisit(a) {
        selectedId = a.id;
        const open = () => { treatment.open(a); render(); treatment.focusHeading(); };
        if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) { open(); return; }
        document.startViewTransition(open);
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
        onBack() { render(); focusFeature('.start-btn'); },
        onSaved: dropVisit,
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
});
