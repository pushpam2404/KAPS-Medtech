// The department index under the symptom box. The matching department lights up in place.

(() => {
    const list = document.getElementById('depts');
    let matched;

    function mark() {
        for (const item of list.children) { item.classList.toggle('is-match', item.dataset.dept === matched); }
    }
    document.addEventListener('department', (e) => { matched = e.detail; mark(); });
    App.front.start();

    const itemHtml = ([dept, rows]) => `
        <li data-dept="${App.esc(dept)}">
            <h3>${App.esc(dept)}</h3>
            ${rows.slice(0, 3).map((s) => `<button type="button">${App.esc(s.name)}</button>`).join('')}
        </li>`;
    async function fill() {
        const symptoms = await App.load('/appointments/symptoms');
        if (!symptoms) { return; }
        list.innerHTML = Object.entries(Object.groupBy(symptoms, (s) => s.department)).map(itemHtml).join('');
        mark();
    }
    void fill();
})();
