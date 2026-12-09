-- Un même numéro peut exister pour des types d'autorisation différents (PC, DP, PA, PD) :
-- la clé devient (type_dau, num_dau). Migration rejouable.
ALTER TABLE projets_urbanisme DROP CONSTRAINT IF EXISTS projets_urbanisme_num_dau_key;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'projets_urbanisme_type_num_key') THEN
    ALTER TABLE projets_urbanisme ADD CONSTRAINT projets_urbanisme_type_num_key UNIQUE (type_dau, num_dau);
  END IF;
END $$;
