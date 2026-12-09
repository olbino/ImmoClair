import { useEffect, useId, useRef, useState } from 'react';
import { suggererAdresses } from '../api';
import type { Lieu } from '../types';

export function RechercheAdresse({ valeurInitiale, onChoix }: { valeurInitiale: string; onChoix: (l: Lieu) => void }) {
  const [texte, setTexte] = useState(valeurInitiale);
  const [suggestions, setSuggestions] = useState<Lieu[]>([]);
  const [actif, setActif] = useState(-1);
  const [ouvert, setOuvert] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const choisi = useRef(valeurInitiale);
  const idListe = useId();

  useEffect(() => setTexte(valeurInitiale), [valeurInitiale]);

  useEffect(() => {
    if (texte === choisi.current) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      suggererAdresses(texte, ctrl.signal)
        .then((s) => { setSuggestions(s); setActif(-1); setOuvert(true); setErreur(null); })
        .catch((e) => { if (e.name !== 'AbortError') setErreur(e.message); });
    }, 200);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [texte]);

  const choisir = (l: Lieu) => {
    choisi.current = l.label;
    setTexte(l.label);
    setOuvert(false);
    onChoix(l);
  };

  return (
    <div className="relative w-full">
      <label htmlFor={`${idListe}-champ`} className="sr-only">Adresse du bien</label>
      <input
        id={`${idListe}-champ`}
        type="search"
        autoComplete="off"
        placeholder="Tapez l'adresse du bien, ex. 12 rue de la Gare, Épinal"
        className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-base shadow-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
        value={texte}
        role="combobox"
        aria-expanded={ouvert && suggestions.length > 0}
        aria-controls={idListe}
        aria-activedescendant={actif >= 0 ? `${idListe}-${actif}` : undefined}
        onChange={(e) => setTexte(e.target.value)}
        onFocus={() => suggestions.length && setOuvert(true)}
        onBlur={() => setTimeout(() => setOuvert(false), 150)}
        onKeyDown={(e) => {
          if (!ouvert || !suggestions.length) return;
          if (e.key === 'ArrowDown') { e.preventDefault(); setActif((a) => (a + 1) % suggestions.length); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActif((a) => (a <= 0 ? suggestions.length - 1 : a - 1)); }
          else if (e.key === 'Enter') { e.preventDefault(); choisir(suggestions[Math.max(actif, 0)]); }
          else if (e.key === 'Escape') setOuvert(false);
        }}
      />
      {erreur && <p className="mt-1 text-sm text-red-700">{erreur}</p>}
      {ouvert && suggestions.length > 0 && (
        <ul id={idListe} role="listbox" className="absolute z-[1000] mt-1 w-full overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
          {suggestions.map((s, i) => (
            <li
              key={`${s.label}-${i}`}
              id={`${idListe}-${i}`}
              role="option"
              aria-selected={i === actif}
              className={`cursor-pointer px-4 py-2 text-sm ${i === actif ? 'bg-blue-50' : 'hover:bg-slate-50'}`}
              onMouseDown={(e) => { e.preventDefault(); choisir(s); }}
            >
              {s.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
