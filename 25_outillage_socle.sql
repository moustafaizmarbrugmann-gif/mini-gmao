-- Mini GMAO · B3.46 · Outillage, version 1 « socle » : listes, lieux de stockage, fournisseurs, articles (catalogue), exemplaires
-- AJOUT SEULEMENT : crée 5 nouvelles tables. Aucune table existante n'est modifiée ni supprimée.
-- Les anciennes tables (outils, outils_affectations, emprunts, epi_dotations, epc, consommables…) restent intactes.
-- Peut être relancé sans risque.

create table if not exists public.out_listes (
  id      text primary key,            -- ex. cat-mesure, fam-electromecanicien
  type    text not null,               -- categorie, sous_categorie, famille, sous_famille, etat, unite, tva, motif
  fr      text not null,
  en      text,
  nl      text,
  parent  text,                        -- une sous-catégorie pointe vers sa catégorie, une sous-famille vers sa famille
  ordre   integer default 0,
  actif   boolean not null default true
);

create table if not exists public.out_lieux (
  id             text primary key,     -- LS-0001
  nom            text not null,
  type           text,                 -- magasin, atelier, camionnette, armoire, local technique
  batiment       text,
  local          text,
  responsable_id uuid references public.personnes(id) on delete set null,
  remarque       text,
  actif          boolean not null default true
);

create table if not exists public.out_fournisseurs (
  id          text primary key,        -- F-0001
  nom         text not null,
  tva         text,
  contact     text,
  telephone   text,
  email       text,
  site        text,
  num_client  text,
  delai_jours integer,
  remarque    text,
  actif       boolean not null default true
);

create table if not exists public.out_articles (
  id               text primary key,   -- ART-000001
  type             text not null,      -- Outil, Appareil de mesure, EPI, EPC, Consommable, Pièce de rechange
  suivi            text not null default 'unite',   -- unite (exemplaires) ou quantite (stock)
  fr               text not null,
  en               text,
  nl               text,
  categorie        text,
  sous_categorie   text,
  famille          text,
  sous_famille     text,
  marque           text,
  modele           text,
  ref_fabricant    text,
  fournisseur_id   text references public.out_fournisseurs(id) on delete set null,
  ref_fournisseur  text,
  prix_htva        numeric(12,2),
  tva              numeric(5,2) default 21,
  unite            text default 'pc',
  conditionnement  integer,
  etal_requis      boolean not null default false,
  etal_mois        integer,
  vca_requise      boolean not null default false,
  vca_mois         integer,
  duree_vie_mois   integer,
  remarque         text,
  archive          boolean not null default false,
  ancienne_ref     text,               -- référence du catalogue BD1 (table outils) dont l'article est issu
  cree             timestamptz default now(),
  modif            timestamptz default now()
);

create table if not exists public.out_exemplaires (
  id                    text primary key,   -- OT-000001 (n° d'étiquette)
  article_id            text not null references public.out_articles(id) on delete restrict,
  num_serie             text,
  lieu_id               text references public.out_lieux(id) on delete set null,
  usage                 text not null default 'Individuel',   -- Individuel ou Commun
  etat                  text not null default 'Bon',
  origine               text default 'Neuf',                  -- Neuf ou Récupération
  date_entree           date,
  date_sortie           date,
  motif_sortie          text,
  prix_achat_htva       numeric(12,2),
  tva                   numeric(5,2),
  fin_garantie          date,
  dernier_etal          date,       -- provisoire : l'historique complet viendra avec les contrôles (version 4)
  dernier_vca           date,
  ancienne_affectation  text,       -- id de la ligne outils_affectations dont l'exemplaire est issu
  remarque              text,
  cree                  timestamptz default now(),
  modif                 timestamptz default now()
);

create index if not exists out_exemplaires_article on public.out_exemplaires(article_id);

-- Sécurité (RLS) : même règle que l'outillage existant
--   catalogue et exemplaires : lecture « Catalogue » ≥ 1, ajout / modification ≥ 2, suppression = 3
--   listes, lieux, fournisseurs : lecture « Catalogue » ≥ 1, modification par « Réglages » (ancien « Listes ») ≥ 2
do $$
declare r record;
begin
  for r in select * from (values
    ('out_articles','o_cat','o_cat'), ('out_exemplaires','o_cat','o_cat'),
    ('out_listes','o_cat','o_list'), ('out_lieux','o_cat','o_list'), ('out_fournisseurs','o_cat','o_list')
  ) as v(tbl, lire, ecrire) loop
    execute format('alter table public.%I enable row level security', r.tbl);
    execute format('drop policy if exists lire on public.%I', r.tbl);
    execute format('drop policy if exists ajouter on public.%I', r.tbl);
    execute format('drop policy if exists modifier on public.%I', r.tbl);
    execute format('drop policy if exists supprimer on public.%I', r.tbl);
    execute format('create policy lire on public.%I for select to authenticated using (public.niveau(%L) >= 1 or public.niveau(%L) >= 1)', r.tbl, r.lire, r.ecrire);
    execute format('create policy ajouter on public.%I for insert to authenticated with check (public.niveau(%L) >= 2)', r.tbl, r.ecrire);
    execute format('create policy modifier on public.%I for update to authenticated using (public.niveau(%L) >= 2) with check (public.niveau(%L) >= 2)', r.tbl, r.ecrire, r.ecrire);
    execute format('create policy supprimer on public.%I for delete to authenticated using (public.niveau(%L) >= 3)', r.tbl, r.ecrire);
  end loop;
end $$;

-- mise à jour en direct
do $$
declare t text;
begin
  foreach t in array array['out_listes','out_lieux','out_fournisseurs','out_articles','out_exemplaires'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

select 'Outillage socle installé' as resultat,
  (select count(*) from public.out_articles) as articles,
  (select count(*) from public.out_exemplaires) as exemplaires;
