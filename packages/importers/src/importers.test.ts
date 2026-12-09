import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slugCommune, dateIso, departementDe } from './texte.js';
import { venteDepuisMutation } from './dvf.js';
import { resoudreColonnes, projetDepuisLigne, urlDepartement } from './sitadel.js';

test('slugCommune retire accents et espaces', () => {
  assert.equal(slugCommune('Épinal', '88160'), 'epinal-88160');
  assert.equal(slugCommune("Saint-Dié-des-Vosges", '88413'), 'saint-die-des-vosges-88413');
});

test('dateIso accepte les deux formats', () => {
  assert.equal(dateIso('2024-03-15'), '2024-03-15');
  assert.equal(dateIso('15/03/2024'), '2024-03-15');
  assert.equal(dateIso(''), null);
});

test('departementDe gère les DOM', () => {
  assert.equal(departementDe('88160'), '88');
  assert.equal(departementDe('97411'), '974');
});

const base = {
  id_mutation: '2024-1', date_mutation: '2024-05-02', nature_mutation: 'Vente', valeur_fonciere: '150000',
  code_commune: '88160', nom_commune: 'Épinal', code_postal: '88000', adresse_numero: '3',
  adresse_suffixe: '', adresse_nom_voie: 'RUE DE LA GARE', id_parcelle: '88160000AB0012', lot1_numero: '',
  longitude: '6.45', latitude: '48.17', nombre_pieces_principales: '4',
};

test('DVF : une maison avec dépendance et lignes de culture répétées', () => {
  const v = venteDepuisMutation([
    { ...base, type_local: 'Maison', surface_reelle_bati: '100' },
    { ...base, type_local: 'Maison', surface_reelle_bati: '100' }, // même local, autre culture
    { ...base, type_local: 'Dépendance', surface_reelle_bati: '' },
  ]);
  assert.ok(v);
  assert.equal(v.type_local, 'Maison');
  assert.equal(v.surface_bati, 100);
  assert.equal(v.adresse, '3 RUE DE LA GARE 88000 Épinal');
});

test('DVF : ventes groupées et locaux commerciaux écartés', () => {
  assert.equal(venteDepuisMutation([
    { ...base, type_local: 'Appartement', surface_reelle_bati: '40', lot1_numero: '1' },
    { ...base, type_local: 'Appartement', surface_reelle_bati: '55', lot1_numero: '2' },
  ]), null);
  assert.equal(venteDepuisMutation([
    { ...base, type_local: 'Maison', surface_reelle_bati: '90' },
    { ...base, type_local: 'Local industriel. commercial ou assimilé', surface_reelle_bati: '50' },
  ]), null);
  assert.equal(venteDepuisMutation([{ ...base, nature_mutation: 'Echange', type_local: 'Maison', surface_reelle_bati: '90' }]), null);
});

// En-têtes et lignes réels (fichiers SDES de décembre 2026), colonnes cadastrales 2 à 25 omises.
const ENTETES_LOGEMENTS = 'REG_CODE;REG_LIBELLE;DEP_CODE;DEP_LIBELLE;COMM;TYPE_DAU;NUM_DAU;ETAT_DAU;DATE_REELLE_AUTORISATION;DATE_REELLE_DOC;DATE_REELLE_DAACT;AN_DEPOT;DR_DEPOT;ADR_NUM_TER;ADR_LIBVOIE_TER;ADR_LIEUDIT_TER;ADR_LOCALITE_TER;ADR_CODPOST_TER;SEC_CADASTRE1;NUM_CADASTRE1;SEC_CADASTRE2;NATURE_PROJET_DECLAREE;NATURE_PROJET_COMPLETEE;DESTINATION_PRINCIPALE;NB_LGT_TOT_CREES;SURF_HAB_CREEE;SURF_LOC_CREEE'.split(';');
const ligne = (entetes: string[], valeurs: string) =>
  Object.fromEntries(entetes.map((e, i) => [e, valeurs.split(';')[i] ?? '']));

test('Sitadel : fichier logements', () => {
  const col = resoudreColonnes(ENTETES_LOGEMENTS);
  assert.equal(col.fichier, 'logements');
  const p = projetDepuisLigne(ligne(ENTETES_LOGEMENTS,
    '44;Grand Est;88;Vosges;88160;PC;08816024V0012;5;2024-02-01;;;2024;2023-11-20;5;RUE DES JARDINIERS;;EPINAL;88000;AB;12;AB;1;1;1;12;850;40'), col);
  assert.ok(p);
  assert.equal(p.type_dau, 'PC');
  assert.equal(p.etat, 'Commencé');
  assert.equal(p.date_depot, '2023-11-20');
  assert.equal(p.nature_projet, 'Nouvelle construction');
  assert.equal(p.destination, 'Logement');
  assert.equal(p.nb_logements, 12);
  assert.equal(p.surface_m2, 890);
  assert.equal(p.adresse, '5 RUE DES JARDINIERS 88000 EPINAL');
  assert.equal(p.parcelle, 'AB 12');
  assert.equal(p.donnees.REG_LIBELLE, undefined);
  assert.equal(p.donnees.SEC_CADASTRE2, undefined);
  assert.equal(p.donnees.SEC_CADASTRE1, 'AB');
});

test('Sitadel : codes de destination du fichier locaux', () => {
  const entetes = [...ENTETES_LOGEMENTS.filter((e) => e !== 'NB_LGT_TOT_CREES'), 'SURF_BUR_CREEE'];
  const col = resoudreColonnes(entetes);
  assert.equal(col.fichier, 'locaux');
  const p = projetDepuisLigne(ligne(entetes, '44;Grand Est;88;Vosges;88160;PC;08816024V0099;2;2024-02-01;;;2024;;;;LA PRAIRIE;EPINAL;88000;;;;1;1;7;0;2000;0'), col);
  assert.equal(p?.destination, 'Agriculture');
  assert.equal(p?.nb_logements, null);
  assert.equal(p?.adresse, 'LA PRAIRIE 88000 EPINAL');
});

test("Sitadel : permis d'aménager et de démolir sans TYPE_DAU", () => {
  const pa = ['REG_CODE', 'DEP_CODE', 'COMM', 'NUM_PA', 'ETAT_PA', 'DATE_REELLE_AUTORISATION', 'AN_DEPOT', 'DR_DEPOT'];
  const colPa = resoudreColonnes(pa);
  assert.equal(colPa.fichier, 'amenager');
  assert.equal(projetDepuisLigne(ligne(pa, '44;88;88160;08816025A3006;2;2026-06-26;2025;2025-01-01'), colPa)?.type_dau, 'PA');
  const pd = ['REG_CODE', 'DEP_CODE', 'COMM', 'NUM_PD', 'ETAT_PD', 'DATE_REELLE_AUTORISATION'];
  const p = projetDepuisLigne(ligne(pd, '44;88;88160;08816025V0001;6;2025-11-04'), resoudreColonnes(pd));
  assert.equal(p?.type_dau, 'PD');
  assert.equal(p?.etat, 'Terminé');
  assert.equal(p?.nature_projet, 'Démolition');
});

test('Sitadel : filtre serveur par département sur les liens DiDo', () => {
  const u = urlDepartement('https://data.statistiques.developpement-durable.gouv.fr/dido/api/v1/datafiles/abc/csv', '88');
  assert.match(u, /DEP_CODE=eq%3A88/);
  assert.equal(urlDepartement('https://exemple.fr/fichier.csv', '88'), 'https://exemple.fr/fichier.csv');
});

test('Sitadel : erreur explicite si la colonne du numéro manque', () => {
  assert.throws(() => resoudreColonnes(['A', 'B']), /En-têtes du fichier : A;B/);
});
