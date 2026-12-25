// "What's the trouble?" The same question on the front page, on Today and while booking.
// It answers with a department by matching words against the symptom list. It is not a diagnosis.

(() => {
    const { esc } = App;

    // Words that need a phone call, not an appointment.
    const URGENT = [
        /chest (pain|tight|pressure)|pain in (my |the )?chest|heart attack|stroke/,
        /(can'?t|cannot|can not|unable to|trouble|difficulty|struggling to|hard to) (breathe?|breathing)\b|short(ness)? of breath|chok(e|ing)/,
        /(hurt|harm|kill|cut|cutting|hurting|harming|killing)( myself| my self)|suicid|self.?harm|end (my life|it all)|want to die|overdose/,
        /unconscious|passed out|seizure|vomiting blood|(heavy|severe|won'?t stop) bleeding|bleeding (heavily|a lot)/,
    ];
    const isUrgent = (text) => {
        const plain = text.toLowerCase().replaceAll('\u2019', "'");
        return URGENT.some((words) => words.test(plain));
    };

    const FILLER = new Set(['pain', 'painful', 'issue', 'issues', 'problem', 'problems', 'disorder', 'symptoms', 'severe', 'with', 'have', 'from', 'feel', 'feeling', 'since', 'very', 'loss', 'production']);
    const wordsOf = (text) => text.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2 && !FILLER.has(w));
    // "head" and "headaches" both belong to "Headache / Migraine".
    const related = (a, b) => a === b || (Math.min(a.length, b.length) > 3 && (a.startsWith(b) || b.startsWith(a)));
    const shared = (text, name) => [...new Set(wordsOf(text))].filter((w) => wordsOf(name).some((n) => related(w, n)));

    let dictionary;
    async function findSymptom(text) {
        const ranked = await App.load(`/appointments/symptoms?q=${encodeURIComponent(text)}`);
        if (!ranked) { return undefined; }
        if (ranked.length) { return ranked[0]; }
        // The server compares whole words only, so give "my head hurts" a second look before giving up.
        dictionary ||= await App.load('/appointments/symptoms');
        return dictionary?.find((row) => shared(text, row.name).length) || null;
    }

    function answerHtml(text, symptom) {
        const urgent = isUrgent(text)
            ? '<p class="urgent">If this is happening now, call 112 or go to the nearest emergency department. This app is not for emergencies.</p>'
            : '';
        if (symptom === undefined || (urgent && !symptom)) { return urgent; }
        if (!symptom) {
            return `${urgent}<p>None of those words are on our symptom list, so you will pick the department yourself.</p>`;
        }
        const words = shared(text, symptom.name).map((w) => `<q>${esc(w)}</q>`).join(' and ');
        const why = words ? `${words} ${words.includes(' and ') ? 'match' : 'matches'} ` : 'it matches ';
        return `${urgent}<p>Sounds like <strong>${esc(symptom.department)}</strong>: ${why}<q>${esc(symptom.name)}</q> on our list. That is a word match, not a diagnosis.</p>`;
    }

    // `onChange({ text, dept })` runs on every edit; dept is undefined until the lookup is back, null when nothing matched.
    App.ask = ({ input, answer, onChange, onEnter }) => {
        let timer;
        let run = 0;

        function fit() {
            input.dataset.len = App.lengthOf(input.value);
            if (CSS.supports('field-sizing', 'content')) { return; }
            input.style.height = 'auto';
            input.style.height = `${input.scrollHeight}px`;
        }

        async function look(text) {
            run += 1;
            const mine = run;
            const symptom = await findSymptom(text);
            if (mine !== run) { return; } // a newer edit won
            answer.innerHTML = answerHtml(text, symptom);
            onChange({ text, dept: symptom ? symptom.department : null });
        }

        function edited() {
            clearTimeout(timer);
            run += 1;
            const text = input.value.trim();
            fit();
            onChange({ text, dept: undefined });
            if (text.length < 3) { answer.replaceChildren(); return; }
            if (isUrgent(text)) { answer.innerHTML = answerHtml(text, undefined); }
            timer = setTimeout(() => void look(text), 250);
        }

        input.addEventListener('input', () => {
            if (/[\r\n]/.test(input.value)) { input.value = input.value.replaceAll(/\s*[\r\n]+\s*/g, ' '); }
            edited();
        });
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); onEnter(); }
        });

        return {
            set(text) { input.value = text; edited(); },
        };
    };

    // Long sentences are set smaller, so they never push the answer off the screen.
    App.lengthOf = (text) => (text.length > 110 && 'long') || (text.length > 48 && 'mid') || 'short';
})();
