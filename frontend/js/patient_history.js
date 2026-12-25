// What a patient keeps after a visit: come-back dates, current medicines and past records.

App.patientHistory = ({ empty, skeleton }) => {
    const $ = (id) => document.getElementById(id);
    const { esc, formatDate } = App;

    const prescriptionItems = (list) => (list && list.length
        ? list.map((p) => `<li><strong>${esc(p.medicine)}</strong>${p.dosage ? `, ${esc(p.dosage)}` : ''}${p.frequency ? `, ${esc(p.frequency)}` : ''}${p.duration ? ` for ${esc(p.duration)}` : ''}</li>`).join('')
        : '<li>None prescribed</li>');

    const IMAGE_URL = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/;
    const PDF_URL = /^data:application\/pdf;base64,[A-Za-z0-9+/]+={0,2}$/;

    function reportHtml(value) {
        if (!value) { return ''; }
        if (IMAGE_URL.test(value)) { return `<img class="report-img" src="${value}" alt="Report attached by your doctor">`; }
        if (PDF_URL.test(value)) { return `<p><a class="btn btn-quiet btn-sm" href="${value}" download="report.pdf">Download report (PDF)</a></p>`; }
        return '<p class="hint">A report is attached in a format this page cannot show.</p>';
    }

    const facts = (r) => `
        <dl class="facts">
            <dt>Diagnosis</dt><dd>${esc(r.diagnosis)}</dd>
            <dt>Advice</dt><dd>${esc(r.advice || 'None recorded')}</dd>
            ${r.follow_up_date ? `<dt>Come back</dt><dd>${esc(formatDate(r.follow_up_date))}</dd>` : ''}
        </dl>
        <div class="rx"><h4>Prescriptions</h4><ul>${prescriptionItems(r.prescriptions)}</ul></div>`;

    async function loadRecords() {
        const list = $('records-list');
        list.innerHTML = skeleton;
        const data = await App.load('/appointments/medical-records');
        if (!data) { list.innerHTML = '<p class="hint">Past visits did not load. Reload the page to try again.</p>'; return; }
        if (!data.length) {
            list.innerHTML = empty('file', 'No past visits yet', 'After a doctor sees you, what they found and prescribed appears here.');
            return;
        }
        list.innerHTML = data.map((r) => `
            <article class="record">
                <div>
                    <p class="record-date">${esc(formatDate(r.appointment_date))}</p>
                    <p class="hint">${esc(r.doctor_name)}</p>
                </div>
                <div>
                    ${facts(r)}
                    ${r.attached_reports ? `<details class="report"><summary>Show report</summary>${reportHtml(r.attached_reports)}</details>` : ''}
                </div>
            </article>`).join('');
    }

    async function loadMedicine() {
        const data = await App.load('/appointments/my-medicine');
        $('medicine-block').hidden = !data;
        $('medicine-list').innerHTML = data && !data.length ? '<li class="hint">No current medicines from your visits here.</li>' : (data || []).map((m) => `
            <li class="rx-label">
                <h3>${esc(m.medicine_name)}</h3>
                <p class="rx-dose">${esc(m.dosage || '-')}</p>
                <p>${esc(m.frequency || '')}${m.duration ? `, for ${esc(m.duration)}` : ''}</p>
                <p>Prescribed by ${esc(m.doctor_name)} on ${esc(formatDate(m.appointment_date))}</p>
            </li>`).join('');
    }

    async function loadFollowUps() {
        const data = await App.load('/appointments/reminders');
        $('reminders-list').innerHTML = (data || []).map((r) => `
            <li class="row">
                <div class="row-main">
                    <p class="row-title">Come back on ${esc(formatDate(r.follow_up_date))}</p>
                    <p class="row-meta">${esc(r.doctor_name)} asked to see you again.</p>
                </div>
            </li>`).join('');
    }

    const modal = $('record-modal');
    App.closeOnBackdrop(modal);
    $('record-modal-close').addEventListener('click', () => modal.close());

    return {
        refresh() {
            void loadFollowUps();
            void loadMedicine();
            void loadRecords();
        },
        async viewRecord(aptId, opener) {
            const rec = await App.load(`/appointments/${aptId}/record`);
            if (!rec) { return; }
            $('record-modal-content').innerHTML = facts(rec) + reportHtml(rec.attached_reports);
            modal.showModal();
            modal.addEventListener('close', () => opener.focus(), { once: true });
        },
    };
};
