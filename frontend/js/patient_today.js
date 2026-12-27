// Today: the next visit, the medicines being taken, and any doctor who asked to see the patient again.

App.patientToday = ({ onMove, onCancel, onComeBack }) => {
    const $ = (id) => document.getElementById(id);
    const { esc, dayName, dayParts, onDay } = App;
    let visits = [];
    let comebacks = [];

    const buttons = (a) => `
        <div class="visit-actions">
            <button type="button" class="btn btn-quiet btn-sm" data-move="${a.id}">Reschedule</button>
            <button type="button" class="btn btn-quiet btn-sm" data-cancel="${a.id}">Cancel visit</button>
        </div>`;

    const row = (a, first) => `
        <li class="visit${first ? ' is-first' : ''}" data-visit="${a.id}">
            <p class="visit-when"><b>${esc(a.appointment_time)}</b> ${esc(dayName(a.appointment_date))}</p>
            <div>
                <p class="words visit-words" data-len="${App.lengthOf(a.symptom_description || '')}">${esc(a.symptom_description || 'No reason given')}</p>
                <p class="with-sign">${App.sign(a.department)}<span>${esc(a.doctor_name)}, ${esc(a.department)}</span></p>
                ${buttons(a)}
            </div>
        </li>`;

    const retry = (what) => `<li class="hint">${what} did not load. <button type="button" class="link" data-retry>Try again</button></li>`;

    function renderComing() {
        if (!visits) { $('coming-list').innerHTML = retry('Your visits'); return; }
        const booked = visits.filter((a) => a.status === 'Booked').sort((x, y) => App.visitStart(x) - App.visitStart(y));
        const ahead = booked.filter((a) => !App.visitEnded(a));
        const passed = booked.filter((a) => App.visitEnded(a));
        $('coming-list').innerHTML = (ahead.map((a, n) => row(a, n === 0)).join('')
            || '<li class="nothing">Nothing booked. Say what the trouble is above and pick a time.</li>')
            + (passed.length ? `<li class="passed-head"><h3>The time passed, but the doctor has not closed it</h3></li>${passed.map((a) => row(a, false)).join('')}` : '');
    }

    function renderMedicines(list) {
        $('medicine-list').innerHTML = list ? list.map((m) => `
            <li class="med">
                <h3>${esc(m.medicine_name)} <b>${esc(m.dosage || '')}</b></h3>
                <p>${esc([m.frequency, m.duration && `for ${m.duration}`].filter(Boolean).join(', '))}</p>
                <p class="hint">${esc(m.doctor_name)}, ${esc(dayName(m.appointment_date))}</p>
            </li>`).join('') || '<li class="nothing">Nothing to take right now. A medicine leaves this list when its course ends.</li>' : retry('Your medicines');
    }

    // Reminders carry only the doctor's name, so the patient's own finished visits say who that is.
    const DAY = 86_400_000;
    function matchComebacks(reminders) {
        const once = reminders.filter((r, n) => reminders.findIndex((x) => x.doctor_name === r.doctor_name && x.follow_up_date === r.follow_up_date) === n);
        return once.map((r) => {
            const seen = visits.filter((a) => a.doctor_name === r.doctor_name);
            const due = new Date(r.follow_up_date).getTime();
            return {
                ...r,
                visit: seen.find((a) => a.status === 'Completed'),
                // The nearest free day can fall a little either side of the date the doctor wrote.
                booked: seen.find((a) => a.status === 'Booked' && Math.abs(new Date(a.appointment_date).getTime() - due) <= 3 * DAY),
            };
        }).filter((r) => r.visit);
    }

    function renderComebacks() {
        $('comeback').hidden = !comebacks.length;
        $('comeback-list').innerHTML = comebacks.map((r, n) => `
            <li class="comeback${r.booked ? '' : ' is-due'}">
                <p class="comeback-ask">${esc(r.doctor_name)} asked to see you again ${esc(onDay(r.follow_up_date))}.</p>
                ${r.booked
                    ? `<p>You are booked for ${esc(dayParts(r.booked.appointment_date)[1])} at ${esc(r.booked.appointment_time)}.</p>`
                    : `<button type="button" class="btn btn-primary" data-comeback="${n}">Book that visit</button>`}
            </li>`).join('');
    }

    let loaded;
    async function load() {
        const [all, medicines, reminders] = await Promise.all([
            App.load(App.EVERY_VISIT), App.load('/appointments/my-medicine'), App.load('/appointments/reminders'),
        ]);
        visits = all;
        comebacks = all && reminders ? matchComebacks(reminders) : [];
        loaded = medicines;
    }
    function render() {
        renderComing();
        renderMedicines(loaded);
        renderComebacks();
    }

    async function refresh() {
        await load();
        render();
    }

    $('view-today').addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) { return; }
        const visit = (id) => visits.find((a) => a.id === Number(id));
        if (b.dataset.move) { onMove(visit(b.dataset.move), b); }
        if (b.dataset.cancel) { onCancel(visit(b.dataset.cancel), b); }
        if (b.dataset.comeback) { onComeBack(comebacks[b.dataset.comeback]); }
        if ('retry' in b.dataset) { void refresh(); }
    });

    return {
        load, render, refresh,
        note(text) { $('today-note').textContent = text; },
        wordsAt: ({ doctorId, date, time }) => {
            const a = visits?.find((v) => v.status === 'Booked' && v.doctor_id === doctorId && v.appointment_date.slice(0, 10) === date && v.appointment_time === time);
            return a && $('coming-list').querySelector(`[data-visit="${a.id}"] .visit-words`);
        },
    };
};

// Every visit of any status, which is what "all dates" means to the search route.
App.EVERY_VISIT = '/appointments/my-appointments?filter=date&start=1900-01-01&end=2200-01-01';
