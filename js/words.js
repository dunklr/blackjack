// Sprache: Im Code stehen die deutschen Texte, js/english.js liefert die englischen dazu.
// T('Fester Text') oder T`Text mit ${wert}`. Im Wörterbuch heißen die Werte {0}, {1} … in der Reihenfolge des deutschen Textes.
// Fehlt eine Übersetzung, erscheint der deutsche Text. tests/sprache.test.js meldet solche Lücken.
globalThis.BJ = globalThis.BJ || {};
{
  const LANGUAGES = [{ id: 'de', label: 'Deutsch' }, { id: 'en', label: 'English' }];
  let language = 'de';
  const english = () => language === 'en';
  const has = (key) => Object.hasOwn(BJ.ENGLISH, key);

  function T(text, ...values) {
    const key = Array.isArray(text) ? text.reduce((s, part, i) => `${s}{${i - 1}}${part}`) : String(text);
    const fill = (s) => s.replace(/\{(\d)\}/g, (_, i) => values[i]);
    if (!english()) return Array.isArray(text) ? fill(key) : key;
    const [, before, core, after] = key.match(/^(\s*)([^]*?)(\s*)$/); // Leerzeichen am Rand gehören nicht zum Schlüssel
    let found = core;
    // Steht in einem fertigen Text eine Zahl („2. Wurf“), gilt der Eintrag mit Platzhalter („{0}. Wurf“).
    if (!Array.isArray(text) && !has(core)) found = core.replace(/\d+/g, (n) => `{${values.push(n) - 1}}`);
    if (!has(found)) return before + fill(core) + after;
    const entry = BJ.ENGLISH[found];
    return before + (typeof entry === 'function' ? entry(...values) : fill(entry)) + after;
  }

  // Wie T, aber ein Eintrag „bereich: Text“ geht vor: T.in('poker', 'Passt') heißt „Folds“, sonst „Passes“.
  T.in = (area, text) => (english() && has(`${area}: ${text}`) ? BJ.ENGLISH[`${area}: ${text}`] : T(text));

  // Die festen Texte aus index.html und alles, was die Tische beim Start einmal anlegen.
  // Gleiche Wörter mit verschiedener Bedeutung: Im Wörterbuch geht „#id“ vor „bereich: Text“ und das vor „Text“.
  let fixed = null;
  function collect() {
    const list = [];
    const add = (el, de, put) => {
      const text = de.replace(/\s+/g, ' ');
      if (!/[a-zäöü]/i.test(text)) return;
      const area = el.closest('[data-for], [data-page]');
      list.push({ text, keys: [el.id && `#${el.id}`, area && `${area.dataset.for || area.dataset.page}: ${text.trim()}`], put });
    };
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const node = walk.currentNode;
      if (!node.parentElement.closest('script, style')) add(node.parentElement, node.data, (s) => { node.data = s; });
    }
    for (const el of document.querySelectorAll('body [aria-label]')) add(el, el.getAttribute('aria-label'), (s) => el.setAttribute('aria-label', s));
    add(document.head, document.title, (s) => { document.title = s; });
    return list;
  }
  function setLanguage(next) {
    fixed ??= collect();
    language = LANGUAGES.some((l) => l.id === next) ? next : 'de';
    document.documentElement.lang = language;
    for (const { text, keys, put } of fixed) {
      const key = english() && keys.find((k) => k && has(k));
      put(key ? text.replace(text.trim(), () => BJ.ENGLISH[key]) : T(text));
    }
    return language;
  }

  // Texte, die ein Stil mitbringt (Währung, Ausgang der Partie): gelesen werden sie gleich in der gewählten Sprache.
  const spoken = (texts) => Object.defineProperties({}, Object.fromEntries(Object.entries(texts)
    .map(([name, value]) => [name, { enumerable: true, get: () => (typeof value === 'string' ? T(value) : value) }])));

  Object.assign(BJ, { T, LANGUAGES, setLanguage, spoken, english });
}
