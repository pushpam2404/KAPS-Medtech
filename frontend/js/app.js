// Shared client helpers: API calls, escaping, icons, toasts, dialogs.

const API_BASE = '/api';

const ICONS = {
    'log-out': '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    'arrow-left': '<path d="m12 19-7-7 7-7M19 12H5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>',
    pill: '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    check: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
};

const App = {
    state: {
        token: localStorage.getItem('token'),
        role: localStorage.getItem('role'),
        user: JSON.parse(localStorage.getItem('user') || '{}'),
    },

    // Escape text before it goes into an innerHTML template.
    DEPARTMENTS: [
        'General Medicine', 'Cardiology', 'Pulmonology', 'Gastroenterology', 'Neurology', 'Orthopedics',
        'Dermatology', 'Psychiatry', 'ENT', 'Ophthalmology', 'Endocrinology', 'Nephrology', 'Dentistry',
    ],

    // A department's pictogram on its own colour.
    sign: (dept) => `<svg class="sign-tile" data-dept="${dept}" aria-hidden="true"><use href="${App.signHref(dept)}"/></svg>`,
    signHref: (dept) => `img/departments.svg#${dept.toLowerCase().replace(' ', '-')}`,
    esc: (value) => String(value ?? '').replaceAll(/[&<>"']/g, (c) => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    )),

    icon: (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`,

    // Dates from the API are plain YYYY-MM-DD; format them without a timezone shift.
    formatDate: (iso) => {
        if (!iso) { return ''; }
        const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
        return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    },

    // [1,2,3,4,5] -> "Mon to Fri"; [1,3,5] -> "Mon, Wed, Fri"
    formatDays(days) {
        const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
        const d = [...days].sort((a, b) => a - b);
        if (d.length === 7) { return 'Every day'; }
        const consecutive = d.length > 2 && d.every((n, i) => i === 0 || n === d[i - 1] + 1);
        return consecutive ? `${names[d[0] - 1]} to ${names[d.at(-1) - 1]}` : d.map((n) => names[n - 1]).join(', ');
    },

    // A local calendar day as YYYY-MM-DD, `ahead` days from `iso` (or from today).
    dayISO(ahead = 0, iso = null) {
        const d = iso ? new Date(`${iso}T00:00`) : new Date();
        d.setDate(d.getDate() + ahead);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    },
    todayISO: () => App.dayISO(),

    // "Today", "Tomorrow" or "Sat 26 Dec". The year joins in only when the date is far enough away to need it.
    dayName: (iso) => {
        if (iso === App.dayISO()) { return 'Today'; }
        if (iso === App.dayISO(1)) { return 'Tomorrow'; }
        const d = new Date(`${iso}T00:00`);
        const year = Math.abs(d - Date.now()) < 300 * 86_400_000 ? undefined : 'numeric';
        return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year }).replace(',', '');
    },
    // The same day inside a sentence, as [preposition, day]: "on Sat 26 Dec", but plain "tomorrow".
    dayParts: (iso) => (iso <= App.dayISO(1) && iso >= App.dayISO() ? ['', App.dayName(iso).toLowerCase()] : ['on ', App.dayName(iso)]),
    onDay: (iso) => App.dayParts(iso).join(''),

    visitStart: (a) => new Date(`${String(a.appointment_date).slice(0, 10)}T${a.appointment_time}`),
    // Past visits can still read "Booked" when a doctor never closed them.
    visitEnded: (a) => App.visitStart(a).getTime() + 30 * 60 * 1000 <= Date.now(),

    // What the visitor said is wrong. It waits here from the first page until the visit is booked.
    words: {
        get: () => sessionStorage.getItem('words') || '',
        set: (text) => { if (text) { sessionStorage.setItem('words', text); } else { sessionStorage.removeItem('words'); } },
    },

    calm: () => matchMedia('(prefers-reduced-motion: reduce)').matches,

    // A free time picked on the front page: { dept, doctorId, doctor, date, time }. It waits for the sign-in too.
    picked: {
        get: () => JSON.parse(sessionStorage.getItem('picked')),
        set: (slot) => { if (slot) { sessionStorage.setItem('picked', JSON.stringify(slot)); } else { sessionStorage.removeItem('picked'); } },
    },

    dropPast(days) {
        const today = App.todayISO();
        const now = new Date().toTimeString().slice(0, 5);
        return days.map((d) => (d.date === today ? { ...d, free: d.free.filter((t) => t > now) } : d));
    },

    // A department's doctors, each with `days`: two weeks of { date, free }. Null when the call failed.
    async loadDoctors(dept) {
        const q = encodeURIComponent(dept);
        const [people, openings] = await Promise.all([
            App.load(`/appointments/doctors?department=${q}`),
            App.load(`/appointments/openings?department=${q}&from=${App.todayISO()}`),
        ]);
        if (!people || !openings) { return null; }
        const days = new Map(openings.map((o) => [o.doctor_id, App.dropPast(o.days)]));
        return people.map((d) => ({ ...d, days: days.get(d.id) || [] }));
    },

    // Change the page while the words move from `from` to wherever `to()` finds them afterwards.
    carry(from, change, to) {
        if (!document.startViewTransition || App.calm()) { change(); return; }
        const name = (el, value) => { if (el) { el.style.viewTransitionName = value; } };
        let landed;
        name(from, 'words');
        const move = document.startViewTransition(() => {
            name(from, '');
            change();
            landed = to();
            name(landed, 'words');
        });
        move.ready.catch(() => {}); // rejected when a newer move takes over
        void move.finished.then(() => name(landed, ''));
    },

    init() {
        document.querySelectorAll('[data-icon]').forEach((el) => {
            el.insertAdjacentHTML('afterbegin', App.icon(el.dataset.icon));
        });
        const logout = document.getElementById('logoutBtn');
        if (logout) { logout.addEventListener('click', () => App.logout()); }
    },

    async api(endpoint, method = 'GET', body = null) {
        const headers = { 'Content-Type': 'application/json' };
        if (App.state.token) { headers.Authorization = `Bearer ${App.state.token}`; }

        let res;
        try {
            res = await fetch(`${API_BASE}${endpoint}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
        } catch {
            const err = Object.assign(new Error('Cannot reach the server. Check your connection and try again.'), {
                error: 'Cannot reach the server. Check your connection and try again.',
            });
            App.showToast(err.error, 'error');
            throw err;
        }

        let data = null;
        try { data = await res.json(); } catch { /* no body */ }

        if (res.status === 401 && App.state.token) {
            // The token expired or was rejected: back to sign in.
            App.logout();
            throw Object.assign(new Error('Session expired'), { error: 'Session expired' });
        }
        if (!res.ok) {
            const payload = data || { error: `Request failed (${res.status})` };
            throw Object.assign(new Error(payload.error || `Request failed (${res.status})`), payload, { status: res.status });
        }
        return data;
    },

    // The words that travelled here from the page before keep their name only while the pages cross.
    arrive(el) {
        el.style.viewTransitionName = 'words';
        window.addEventListener('pagereveal', async (e) => {
            await e.viewTransition?.finished;
            el.style.viewTransitionName = '';
        }, { once: true });
    },

    // Call and report failures as a toast. Returns null when the call failed.
    async load(endpoint) {
        try {
            return await App.api(endpoint);
        } catch (error) {
            App.showToast(error.error || 'Something went wrong', 'error');
            return null;
        }
    },

    showToast(message, type = 'info') {
        const region = document.getElementById('toast-region');
        if (!region) { return; }
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.textContent = message;
        region.replaceChildren(toast);
        setTimeout(() => {
            toast.classList.add('leaving');
            setTimeout(() => toast.remove(), 250);
        }, 4500);
    },

    // Promise-based replacement for window.confirm().
    confirm(message, { confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = false } = {}) {
        return new Promise((resolve) => {
            const dlg = document.createElement('dialog');
            dlg.className = 'dialog';
            dlg.setAttribute('aria-label', 'Please confirm');
            dlg.innerHTML = `
                <div class="dialog-body">
                    <p class="confirm-text">${App.esc(message)}</p>
                    <div class="dialog-actions">
                        <button type="button" class="btn btn-quiet" data-answer="no">${App.esc(cancelLabel)}</button>
                        <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-answer="yes">${App.esc(confirmLabel)}</button>
                    </div>
                </div>`;
            let answer = false;
            dlg.addEventListener('click', (e) => {
                const a = e.target.closest('[data-answer]');
                if (a) { answer = a.dataset.answer === 'yes'; dlg.close(); }
            });
            dlg.addEventListener('close', () => { dlg.remove(); resolve(answer); });
            document.body.append(dlg);
            dlg.showModal();
            dlg.querySelector('[data-answer="no"]').focus();
        });
    },

    // Close a <dialog> when its backdrop is clicked.
    closeOnBackdrop(dlg) {
        dlg.addEventListener('click', (e) => { if (e.target === dlg) {dlg.close();} });
    },

    login(token, role, user) {
        localStorage.setItem('token', token);
        localStorage.setItem('role', role);
        localStorage.setItem('user', JSON.stringify(user));
        window.location.href = role === 'doctor' ? 'dashboard_doctor.html' : 'dashboard_user.html';
    },

    logout() {
        App.words.set('');
        App.picked.set(null);
        ['token', 'role', 'user'].forEach((k) => localStorage.removeItem(k));
        window.location.href = 'index.html';
    },

    // Guard a dashboard page. `allowed` is a list of roles; others are sent to their own page.
    checkAuth(allowed) {
        let expired;
        try {
            const payload = JSON.parse(atob(App.state.token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')));
            expired = payload.exp * 1000 < Date.now();
        } catch {
            expired = true;
        }
        if (!App.state.token || expired) {
            App.logout();
            return false;
        }
        if (!allowed.includes(App.state.role)) {
            window.location.href = App.state.role === 'doctor' ? 'dashboard_doctor.html' : 'dashboard_user.html';
            return false;
        }
        return true;
    },
};

document.addEventListener('DOMContentLoaded', () => App.init());
