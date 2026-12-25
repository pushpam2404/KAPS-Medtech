// Treating one patient, in place beside the day.

App.doctorTreatment = (root, { onBack, onSaved }) => {
    const $ = (id) => document.getElementById(id);
    const { esc, icon, formatDate } = App;
    const MAX_FILE = 2 * 1024 * 1024;
    const form = $('treatment-form');
    const submit = form.querySelector('[type="submit"]');

    let visit = null; // a fresh object per opening, so a late response can tell it is stale
    let saving = false;

    const isDirty = () => Boolean(visit) && [...form.elements].some((input) => input.matches('.input') && input.value.trim());

    // ---------- Medicines ----------

    function numberRows() {
        [...$('med-rows').children].forEach((row, i) => {
            row.querySelector('.med-label').textContent = `Medicine ${i + 1}`;
            row.querySelector('.med-remove').setAttribute('aria-label', `Remove medicine ${i + 1}`);
        });
    }

    function removeMedRow(row) {
        const rows = [...$('med-rows').children];
        if (rows.length === 1) {
            row.querySelectorAll('input').forEach((input) => { input.value = ''; });
            row.querySelector('input').focus();
            return;
        }
        const i = rows.indexOf(row);
        (rows[i + 1] || rows[i - 1]).querySelector('input').focus();
        row.remove();
        numberRows();
    }

    function addMedRow() {
        const row = document.createElement('div');
        row.className = 'med-row';
        const field = (cls, label, max) => `
            <div class="field"><label><span class="${cls === 'med-name' ? 'med-label' : ''}">${label}</span><input type="text" class="input ${cls}" maxlength="${max}"></label></div>`;
        row.innerHTML = `
            ${field('med-name', 'Medicine', 100)}
            ${field('med-dose', 'Dose', 50)}
            ${field('med-freq', 'How often', 50)}
            ${field('med-dur', 'For how long', 50)}
            <button type="button" class="icon-btn med-remove">${icon('x')}</button>`;
        row.querySelector('.med-remove').addEventListener('click', () => removeMedRow(row));
        $('med-rows').append(row);
        numberRows();
    }
    $('add-med-btn').addEventListener('click', () => {
        addMedRow();
        $('med-rows').lastElementChild.querySelector('input').focus();
    });

    // ---------- Opening and closing ----------

    function clearError() {
        $('treatment-error').hidden = true;
        form.querySelectorAll('[aria-invalid]').forEach((input) => input.removeAttribute('aria-invalid'));
    }

    function resetForm() {
        form.reset();
        root.querySelectorAll('details').forEach((fold) => { fold.open = false; });
        clearError();
        $('follow-up').min = App.todayISO();
        $('med-rows').replaceChildren();
        addMedRow();
    }

    const historyItem = (h) => `
        <li class="history-item">
            <p class="date">${esc(formatDate(h.appointment_date))}</p>
            <p class="dx">${esc(h.diagnosis)}</p>
            <p class="adv">${esc(h.advice || 'No advice recorded.')}</p>
        </li>`;

    function renderHistory([latest, ...older]) {
        if (!latest) { $('p-history').innerHTML = '<p class="hint">No earlier visits on record.</p>'; return; }
        $('p-history').innerHTML = `<ul>${historyItem(latest)}</ul>${older.length ? `
            <details class="history-more">
                <summary>${older.length} older ${older.length === 1 ? 'visit' : 'visits'}</summary>
                <ul>${older.map((h) => historyItem(h)).join('')}</ul>
            </details>` : ''}`;
    }

    function setState(state) {
        $('treat-loading').hidden = state !== 'loading';
        $('treat-failed').hidden = state !== 'failed';
        $('treat-body').hidden = state !== 'ready';
    }

    async function loadPatient() {
        const opened = visit;
        setState('loading');
        try {
            const data = await App.api(`/doctor/patient/${opened.patient_id}`);
            if (visit !== opened) { return; }
            $('p-details').textContent = `Phone ${data.patient.phone || 'not on file'}. ID ${data.patient.identifier || 'not on file'}.`;
            renderHistory(data.history);
            setState('ready');
        } catch (error) {
            if (visit !== opened) { return; }
            $('treat-failed-text').textContent = error.error || 'The patient record could not be loaded.';
            setState('failed');
        }
    }

    function focusHeading() {
        root.scrollIntoView({ block: 'start' });
        $('p-name').focus({ preventScroll: true });
    }

    function open(apt) {
        visit = { ...apt };
        const today = visit.appointment_date === App.todayISO();
        $('p-time').textContent = visit.appointment_time;
        $('p-name').textContent = visit.patient_name;
        $('p-reason').textContent = `${today ? '' : `${formatDate(visit.appointment_date)}. `}Reason: ${visit.symptom_description || 'Not given'}`;
        $('p-details').textContent = '';
        $('p-history').replaceChildren();
        resetForm();
        root.hidden = false;
        void loadPatient();
    }

    function close() {
        visit = null;
        root.hidden = true;
        resetForm();
    }

    // Resolves true once nothing is open, false if the doctor chose to stay.
    async function leave() {
        if (!visit) { return true; }
        if (saving) { App.showToast('This visit is still saving. Wait a moment.'); return false; }
        if (isDirty()) {
            const discard = await App.confirm(`You have unsaved notes for ${visit.patient_name}. Leave and lose them?`, {
                confirmLabel: 'Discard notes', cancelLabel: 'Keep writing', danger: true,
            });
            if (!discard) { return false; }
        }
        close();
        return true;
    }

    $('treat-back').addEventListener('click', async () => { if (await leave()) { onBack(); } });
    $('treat-retry').addEventListener('click', () => { focusHeading(); void loadPatient(); });

    // App.logout clears the session before it navigates, so ask first.
    document.addEventListener('click', async (e) => {
        if (!e.target.closest('#logoutBtn') || !(saving || isDirty())) { return; }
        e.stopPropagation();
        if (await leave()) { App.logout(); }
    }, true);
    window.addEventListener('beforeunload', (e) => { if (saving || isDirty()) { e.preventDefault(); } });

    // ---------- Saving ----------

    const toDataUrl = (file) => new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
    });

    function formError(message, field) {
        $('treatment-error').textContent = message;
        $('treatment-error').hidden = false;
        if (field) {
            field.setAttribute('aria-invalid', 'true');
            field.closest('details')?.setAttribute('open', '');
        }
        (field || submit).focus();
    }

    const prescriptions = () => [...$('med-rows').children].flatMap((row) => {
        const value = (cls) => row.querySelector(cls).value.trim();
        const name = value('.med-name');
        return name ? [{ name, dosage: value('.med-dose'), freq: value('.med-freq'), duration: value('.med-dur') }] : [];
    });

    function setSaving(on) {
        saving = on;
        $('treat-body').inert = on;
        submit.disabled = on;
        submit.textContent = on ? 'Saving...' : 'Save and finish visit';
    }

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (saving) { return; }
        clearError();

        const diagnosis = $('diagnosis').value.trim();
        if (!diagnosis) { return formError('Enter a diagnosis.', $('diagnosis')); }
        const file = $('attached-reports').files[0];
        if (file && file.size > MAX_FILE) { return formError('That file is over 2 MB. Choose a smaller one.', $('attached-reports')); }

        // Everything is read before the first await, so it all belongs to this patient.
        const id = visit.id;
        const record = {
            appointment_id: id,
            diagnosis,
            advice: $('advice').value,
            attached_reports: null,
            follow_up_date: $('follow-up').value || null,
            prescriptions: prescriptions(),
            patient_updates: { phone: $('update-phone').value, identifier: $('update-id').value },
        };

        setSaving(true);
        if (file) {
            try { record.attached_reports = await toDataUrl(file); } catch {
                setSaving(false);
                return formError('The file could not be read.', $('attached-reports'));
            }
        }
        try {
            await App.api('/doctor/record', 'POST', record);
        } catch (error) {
            setSaving(false);
            return formError(error.error || 'Could not save the visit. Try again.');
        }
        setSaving(false);
        close();
        App.showToast('Visit saved. The patient can now read it.', 'success');
        onSaved(id);
    });

    return { open, leave, focusHeading, current: () => visit };
};
