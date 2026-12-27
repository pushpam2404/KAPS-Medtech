// Your visits as an exchange: what you said, what the doctor wrote back.

App.patientHistory = ({ onMove, onCancel }) => {
    const $ = (id) => document.getElementById(id);
    const { esc, formatDate } = App;
    let visits = [];

    const IMAGE_URL = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/;
    const PDF_URL = /^data:application\/pdf;base64,[A-Za-z0-9+/]+={0,2}$/;

    function reportHtml(value) {
        if (!value) { return ''; }
        if (IMAGE_URL.test(value)) {
            return `<details class="report"><summary>Show report</summary><img class="report-img" src="${value}" alt="Report attached by your doctor"></details>`;
        }
        if (PDF_URL.test(value)) { return `<p class="report"><a class="btn btn-quiet btn-sm" href="${value}" download="report.pdf">Download report (PDF)</a></p>`; }
        return '<p class="hint">A report is attached in a format this page cannot show.</p>';
    }

    const medicine = (p) => `<li><b>${esc(p.medicine)}${p.dosage ? ` ${esc(p.dosage)}` : ''}</b> ${esc([p.frequency, p.duration && `for ${p.duration}`].filter(Boolean).join(', '))}</li>`;

    const reply = (a, r) => (r ? `
        <div class="reply">
            <p class="who">${esc(a.doctor_name)} wrote</p>
            <p class="reply-dx">${esc(r.diagnosis)}</p>
            ${r.advice ? `<p>${esc(r.advice)}</p>` : ''}
            ${r.follow_up_date ? `<p>Come back on <b>${esc(formatDate(r.follow_up_date))}</b>.</p>` : ''}
        </div>
        <div class="reply-rx">
            <p class="who">Medicines</p>
            ${r.prescriptions ? `<ul>${r.prescriptions.map((p) => medicine(p)).join('')}</ul>` : '<p>None prescribed.</p>'}
            ${reportHtml(r.attached_reports)}
        </div>` : '<p class="reply hint">What the doctor wrote did not load. Reload the page to try again.</p>');

    const open = (a) => `
        <div class="reply">
            <p>${App.visitEnded(a) ? `The time has passed and ${esc(a.doctor_name)} has not closed this visit.` : `Booked with ${esc(a.doctor_name)}. No answer until you have been seen.`}</p>
            <div class="visit-actions">
                <button type="button" class="btn btn-quiet btn-sm" data-move="${a.id}">Reschedule</button>
                <button type="button" class="btn btn-quiet btn-sm" data-cancel="${a.id}">Cancel visit</button>
            </div>
        </div>`;

    const exchange = (a, records) => `
        <li class="exchange is-${esc(a.status.toLowerCase())}">
            <p class="exchange-when with-sign">${App.sign(a.department)}<span><b>${esc(formatDate(a.appointment_date))}</b><br>${esc(a.appointment_time)}, ${esc(a.department)}</span></p>
            <div class="said">
                <p class="who">You said</p>
                <p class="words" data-len="${App.lengthOf(a.symptom_description || '')}">${esc(a.symptom_description || 'No reason given')}</p>
            </div>
            ${a.status === 'Completed' ? reply(a, records.get(a.id)) : ''}
            ${a.status === 'Booked' ? open(a) : ''}
            ${a.status === 'Cancelled' ? `<p class="reply hint">Cancelled. It was with ${esc(a.doctor_name)}.</p>` : ''}
        </li>`;

    // The record list does not say which words it answers, so each finished visit asks for its own.
    async function recordsFor(list) {
        const done = list.filter((a) => a.status === 'Completed');
        const found = await Promise.all(done.map((a) => App.api(`/appointments/${a.id}/record`).catch(() => null)));
        return new Map(done.map((a, n) => [a.id, found[n]]));
    }

    let run = 0;
    async function refresh() {
        run += 1;
        const mine = run;
        const start = $('filter-start').value;
        const end = $('filter-end').value;
        const reason = $('filter-reason').value.trim();
        let query = App.EVERY_VISIT;
        let scope = '';
        if (start && end) {
            query = `/appointments/my-appointments?${new URLSearchParams({ filter: 'date', start, end })}`;
            scope = `Every visit from ${formatDate(start)} to ${formatDate(end)}, booked and cancelled ones too.`;
        } else if (reason) {
            query = `/appointments/my-appointments?${new URLSearchParams({ filter: 'reason', q: reason })}`;
            scope = `Every visit where you said "${reason}", booked and cancelled ones too.`;
        } else if (start || end) {
            scope = 'Set both dates to search by date.';
        }
        const searching = query !== App.EVERY_VISIT;

        const list = $('history-list');
        if (!list.children.length) { list.innerHTML = '<li class="skeleton" aria-hidden="true"></li><li class="skeleton" aria-hidden="true"></li>'; }
        const data = await App.load(query);
        const records = data && await recordsFor(data);
        if (mine !== run) { return; }
        $('history-scope').textContent = scope;
        if (!data) { list.innerHTML = '<li class="hint">Your visits did not load. Reload the page to try again.</li>'; return; }
        // Visits still ahead live on Today, so the plain list is what has already happened.
        visits = searching ? data : data.filter((a) => a.status === 'Completed' || App.visitEnded(a));
        list.innerHTML = visits.map((a) => exchange(a, records)).join('') || `<li class="nothing">${searching
            ? 'Nothing matches. Change the dates or the words, or clear the search.'
            : 'No visits yet. After a doctor sees you, your words and their answer are kept here together.'}</li>`;
    }

    $('history-list').addEventListener('click', (e) => {
        const b = e.target.closest('button');
        const visit = b && visits.find((a) => a.id === Number(b.dataset.move || b.dataset.cancel));
        if (visit) { (b.dataset.move ? onMove : onCancel)(visit, b); }
    });
    $('filter-form').addEventListener('submit', (e) => { e.preventDefault(); void refresh(); });
    $('filter-clear').addEventListener('click', () => { $('filter-form').reset(); void refresh(); });

    return { refresh };
};
