import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slugCommune, dateIso, departementDe } from './texte.js';
import { venteDepuisMutation } from './dvf.js';
import { resoudreColonnes, projetDepuisLigne } from './sitadel.js';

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

test('Sitadel : colonnes résolues sans tenir compte de la casse', () => {
  const col = resoudreColonnes(['Num_DAU', 'TYPE_DAU', 'comm', 'ETAT_DAU', 'DATE_REELLE_AUTORISATION', 'NB_LGT_TOT_CREES',
    'ADR_NUM_TER', 'ADR_TYPEVOIE_TER', 'ADR_LIBVOIE_TER', 'ADR_CODPOST_TER', 'ADR_LOCALITE_TER']);
  const p = projetDepuisLigne({
    Num_DAU: 'PC08816023A0012', TYPE_DAU: 'PC', comm: '88160', ETAT_DAU: '2', DATE_REELLE_AUTORISATION: '2024-02-01',
    NB_LGT_TOT_CREES: '12', ADR_NUM_TER: '5', ADR_TYPEVOIE_TER: 'RUE', ADR_LIBVOIE_TER: 'DES JARDINIERS',
    ADR_CODPOST_TER: '88000', ADR_LOCALITE_TER: 'EPINAL',
  }, col);
  assert.ok(p);
  assert.equal(p.etat, 'Autorisé');
  assert.equal(p.nb_logements, 12);
  assert.equal(p.adresse, '5 RUE DES JARDINIERS 88000 EPINAL');
});

test('Sitadel : erreur explicite si la colonne du numéro manque', () => {
  assert.throws(() => resoudreColonnes(['A', 'B']), /En-têtes du fichier : A;B/);
});
