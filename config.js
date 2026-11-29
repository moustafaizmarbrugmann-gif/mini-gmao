/* Mini GMAO · configuration de connexion à Supabase
   Ces deux valeurs sont publiques par conception : seules, elles ne donnent accès à rien.
   L'accès aux données exige un compte connecté, et les droits de sa fiche s'appliquent dans la base (RLS).
   Ne mettez JAMAIS ici la clé « secret » / « service_role » ni le mot de passe de la base. */
window.GMAO_CONFIG = {
  url: 'https://kbwuvoplompxfwrnfidu.supabase.co',
  key: 'sb_publishable_76aBlwKR7oEyFYfmCNQhiw_zNYLhzyy',
  version: 'B2.1 · consultation'
};
