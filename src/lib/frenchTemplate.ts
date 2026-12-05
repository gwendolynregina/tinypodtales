export type ChildGender = 'M' | 'F';
export type StoryMood = 'bedtime' | 'morning' | 'adventure';
export type StoryLanguage = 'fr' | 'en' | 'zh';
export type VoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
export type StoryPace = 'gentle' | 'normal' | 'lively';

export const CREATOR_EMAIL = 'devstar6770@gcplab.me';
export const CREATOR_EMAILS: ReadonlyArray<string> = [
  'devstar6770@gcplab.me',
  'grclawagent@gmail.com',
];

export function isAuthorizedCreatorEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return CREATOR_EMAILS.some((allowed) => allowed.toLowerCase() === normalized);
}

export const BOUNDS = {
  MAX_DISPLAY_NAME_LEN: 100,
  MAX_CHILD_NAME_LEN: 40,
  MAX_TITLE_LEN: 120,
  MAX_LESSON_LEN: 60,
  MAX_SUMMARY_LEN: 280,
  MAX_DRAFT_LEN: 8000,
  MAX_TEMPLATE_LEN: 10000,
  MAX_CORRECTION_NOTES: 8,
  MAX_NOTE_LEN: 240,
  MAX_PLAYLIST_TITLE_LEN: 100,
  MAX_PLAYLIST_DESC_LEN: 280,
  MAX_PLAYLIST_ITEMS: 25,
} as const;

export const LESSON_PRESETS: ReadonlyArray<string> = [
  'Persévérance',
  'Faire des choses difficiles',
  'Résilience',
  'Courage doux',
  'Patience pas à pas',
];

export const VOICE_OPTIONS: ReadonlyArray<{
  id: VoiceName;
  label: string;
  descriptor: string;
}> = [
  { id: 'Kore', label: 'Kore — Douce & maternelle', descriptor: 'Warm, soothing bedtime cadence' },
  { id: 'Zephyr', label: 'Zephyr — Claire & souriante', descriptor: 'Bright, gentle daytime storyteller' },
  { id: 'Puck', label: 'Puck — Enjouée & malicieuse', descriptor: 'Playful character expression' },
  { id: 'Charon', label: 'Charon — Posée & rassurante', descriptor: 'Calm, velvety low register' },
  { id: 'Fenrir', label: 'Fenrir — Chaleureuse & contée', descriptor: 'Expressive classic tale narrator' },
];

export const AGREEMENT_SNIPPETS_BY_LANG: Record<
  StoryLanguage,
  ReadonlyArray<{ label: string; token: string }>
> = {
  fr: [
    { label: 'Prénom', token: '{{child_name}}' },
    { label: 'il / elle', token: '{{il|elle}}' },
    { label: 'Il / Elle', token: '{{Il|Elle}}' },
    { label: 'petit / petite', token: '{{petit|petite}}' },
    { label: 'content / contente', token: '{{content|contente}}' },
    { label: 'curieux / curieuse', token: '{{curieux|curieuse}}' },
    { label: 'fatigué / fatiguée', token: '{{fatigué|fatiguée}}' },
    { label: 'endormi / endormie', token: '{{endormi|endormie}}' },
  ],
  en: [
    { label: 'Child Name', token: '{{child_name}}' },
    { label: 'he / she', token: '{{he|she}}' },
    { label: 'He / She', token: '{{He|She}}' },
    { label: 'his / her', token: '{{his|her}}' },
    { label: 'him / her', token: '{{him|her}}' },
  ],
  zh: [{ label: '宝宝名字', token: '{{child_name}}' }],
};

export const AGREEMENT_SNIPPETS = AGREEMENT_SNIPPETS_BY_LANG.fr;

const VOWEL_START_RE = /^[aeiouyàâäéèêëîïôöùûüÿœæ]/i;

/**
 * Resolves {{child_name}} and {{masculine|feminine}} tags for a specific child.
 * Applies French elision rules (de Éléa -> d'Éléa, que il -> qu'il) when language is 'fr'.
 */
export function resolveStory(
  template: string,
  childName: string,
  gender: ChildGender,
  language: StoryLanguage = 'fr'
): string {
  const defaultName = language === 'zh' ? '乐乐' : language === 'en' ? 'Leo' : 'Léo';
  const cleanName = childName.trim() || defaultName;

  // 1. Replace {{m|f}} agreement pairs
  let text = template.replace(/\{\{([^|{}]+)\|([^|{}]+)\}\}/g, (_match, masc: string, fem: string) => {
    return gender === 'F' ? fem.trim() : masc.trim();
  });

  // 2. Replace {{child_name}}
  text = text.replace(/\{\{\s*child_name\s*\}\}/gi, cleanName);

  // 3. Apply French elisions cleanly for French stories
  if (language === 'fr') {
    text = text.replace(/\b(d|D)e\s+([^\s.,;:!?'"»)]+)/g, (full, dChar: string, nextWord: string) => {
      if (VOWEL_START_RE.test(nextWord)) {
        return `${dChar}'${nextWord}`;
      }
      return full;
    });

    text = text.replace(/\b(q|Q)ue\s+([^\s.,;:!?'"»)]+)/g, (full, qChar: string, nextWord: string) => {
      if (VOWEL_START_RE.test(nextWord)) {
        return `${qChar}u'${nextWord}`;
      }
      return full;
    });
  }

  return text;
}

export function resolveFrenchStory(
  template: string,
  childName: string,
  gender: ChildGender
): string {
  return resolveStory(template, childName, gender, 'fr');
}

export interface TemplateStats {
  hasChildName: boolean;
  childNameCount: number;
  agreementCount: number;
  wordCount: number;
}

export function inspectTemplate(template: string): TemplateStats {
  const nameMatches = template.match(/\{\{\s*child_name\s*\}\}/gi) ?? [];
  const agreementMatches = template.match(/\{\{[^|{}]+\|[^|{}]+\}\}/g) ?? [];
  const sampleResolved = resolveStory(template, 'Léo', 'M', 'fr');
  const words = sampleResolved.trim() ? sampleResolved.trim().split(/\s+/).length : 0;

  return {
    hasChildName: nameMatches.length > 0,
    childNameCount: nameMatches.length,
    agreementCount: agreementMatches.length,
    wordCount: words,
  };
}

export function estimateReadingSeconds(text: string, pace: StoryPace = 'gentle'): number {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const wpm = pace === 'gentle' ? 115 : pace === 'normal' ? 135 : 150;
  const seconds = Math.round((words / wpm) * 60);
  return Math.max(15, Math.min(1800, seconds));
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function slugifyFilename(input: string): string {
  return (
    input
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'histoire'
  );
}

export const FIRST_FLOWER_STORY = {
  language: 'fr' as StoryLanguage,
  mood: 'adventure' as StoryMood,
  title: '{{child_name}} et les fleurs de la forêt',
  lessonTheme: 'Persévérance',
  parentSummary:
    'Chaque matin, {{child_name}} part cueillir des fleurs dans la forêt. Quand les fleurs bleues restent introuvables, {{il|elle}} découvre qu’en se reposant et en réessayant encore, on finit par réussir.',
  voiceName: 'Kore' as VoiceName,
  pace: 'gentle' as StoryPace,
  rawDraft: `Il était une fois, la princesse Dominique habite dans un grand chateau avec sa maman, la Reine. Dominique est tres curieuse, elle aime la nature, les animaux, et les fleurs. un jour, elle dit a sa maman, "Maman, demain je veux commencer a chercher des fleurs rouges dans la foret!". Maman a répondu, "bien sûr ma cherie! prends soin de toi!" 

La matin après, Dominique s'est réveillée, elle se brosse ses dents, elle se fait pipi, elle se change ses vêtements, et mange son petit déjeuner. Après, elle a annoncé a sa maman, "maman, je suis prête! Je vais commencer la recherche pour des fleurs rouges aujourd’hui ! "

Maman a répondu avec une sourire, "bien sur, mon coeur!"

Et Dominique amene le panier, sort du château et entre dans la forêt juste a côté du chateau. Woaw, il y a beaucoup d’arbres qui sont tres grands, elle voit beaucoup d’animaux, et oui, des fleurs! "Alors, aujourd'hui on commence la recherche pour des fleurs rouges!" 

Apres une journée de recherche, Dominique a réussi à trouver 50 fleurs rouges! Elle est trop contente, et trop excitée. Elle est revenue chez le château et montre les fleurs à maman. 

Maman a répondu avec de l'énergie aussi, "ah, tres belles fleurs mon cœur. Bon effort!" Dominique est souriant "from ear to ear". 

Le prochain matin, encore une fois, Dominique se réveille et se brosse ses dents, se fait pipi, se change ses vêtements, et mange son petit déjeuner. Après, elle a annoncé a sa maman, "maman, je suis prête! Je vais commencer la recherche pour des fleurs jaunes aujourd’hui ! "

Maman a répondu avec une sourire, "bien sûr, mon cœur!"

Et Dominique amène le panier, sort du château et entre dans la forêt juste a côté du chateau. "Alors, aujourd'hui on commence la recherche pour des fleurs jaunes!" 

Après une journée de recherche, Dominique a réussi à trouver 20 fleurs jaunes! Elle est trop contente, et trop excitée. Elle est revenue chez le château et montre les fleurs à maman. 

Maman a répondu avec de l'énergie aussi, "ah, tres belles fleurs mon coeur. Bon effort!" Dominique est sourire "from ear to ear". 

Le prochain matin, encore une fois, Dominique se réveille et se brosse ses dents, se fait pipi, se change ses vêtements, et mange son petit déjeuner. Après, elle a annoncé a sa maman, "maman, je suis prête! Je vais commencer la recherche pour des fleurs bleues aujourd’hui ! "

Maman a répondu avec une sourire, "bien sûr, mon cœur!"

Et Dominique amène le panier, sort du château et entre dans la forêt juste a côté du chateau. "Alors, aujourd'hui on commence la recherche pour des fleurs bleues!" 

Après une journée de recherche, Dominique n'a pas réussi a trouver des fleurs bleues. Elle a vu beaucoup d'arbres, papillons, fourmis, même les equireilles, mais pas des fleurs bleues. Dominique est très déçue. 

Elle a des pieds lourds et rentre chez elle lentement. Après elle est rentrée, elle a dit a maman, "maman, je n’ai pas pu trouver des fleurs bleues!" 

Maman a répondu, "t'inquiète pas, mon coeur. Bon effort! Tu peux essayer encore une fois demain." Dominique a dit, "oui! Je vais me reposer et essayer encore une fois demain!"

Le prochain matin, encore une fois, Dominique se réveille et se brosse ses dents, se fait pipi, se change ses vêtements, et mange son petit déjeuner. Après, elle a annoncé a sa maman, "maman, je suis prête! Je vais recommencer la recherche pour des fleurs bleues aujourd’hui! "

Maman a répondu avec un sourire, "bien sûr, mon cœur!"

Et Dominique amène le panier, sort du château et entre dans la forêt juste a côté du chateau. "Alors, aujourd'hui on recommence la recherche pour des fleurs bleues!" 

Après une journée de recherche, Dominique n'a pas réussi a trouver des fleurs bleues. Elle a vu beaucoup des feuilles, champignons, oiseaux, même les escargots , mais pas des fleurs bleues. Dominique est très déçue. 

Elle a des pieds lourds et rentre chez elle lentement. Après elle est rentrée, elle a dit a maman, "maman, je n’ai pas pu trouver des fleurs bleues!" 

Maman a répondu, "t'inquiète pas, mon coeur. Bon effort! Tu peux ressayer une deuxième fois demain." Dominique a dit, "oui! Je vais me reposer et essayer une deuxième fois demain!"

Le prochain matin, encore une fois, Dominique se réveille et se brosse ses dents, se fait pipi, se change ses vêtements, et mange son petit déjeuner. Après, elle a annoncé a sa maman, "maman, je suis prête! Je vais recommencer la recherche pour des fleurs bleues pour la deuxième fois aujourd’hui! "

Maman a répondu avec un sourire, "bien sûr, mon cœur!"

Après une journée de recherche, Dominique a réussi à trouver 5 fleurs bleues! Elle est trop contente, et trop excitée. Elle est revenue chez le château et montre les fleurs à maman. 

Maman a répondu avec de l'énergie aussi, "ah, tres belles fleurs mon coeur. Bon effort! Tu vois, quand tu rate, tu dois essayer encore et encore. La persistance "pays off"."

"Oui, Maman! Merci pour l’encouragement."`,
  polishedTemplate: `Il était une fois {{un petit prince|une petite princesse}} très {{curieux|curieuse}} qui s’appelle {{child_name}}. {{Il|Elle}} habite dans un grand château avec sa maman, la Reine. {{child_name}} adore la nature, les animaux et les jolies fleurs.

Un jour, {{il|elle}} dit à sa maman :
« Maman, demain, je veux chercher des fleurs rouges dans la forêt ! »
Maman lui fait un doux sourire :
« Bien sûr, {{mon chéri|ma chérie}} ! Prends bien soin de toi ! »

Le lendemain matin, {{child_name}} se réveille. {{Il|Elle}} se brosse les dents — frotte, frotte ! — fait pipi, s’habille {{tout seul|toute seule}} et mange son bon petit-déjeuner.
« Maman, je suis {{prêt|prête}} ! Je pars chercher des fleurs rouges aujourd’hui ! »
Maman sourit tendrement :
« Bonne cueillette, mon cœur ! »

{{child_name}} prend son panier, sort du château et entre dans la forêt juste à côté. Oh ! Il y a de très grands arbres, de petits animaux et plein de fleurs partout !
« Allez, en avant pour les fleurs rouges ! »

Après toute une journée de recherche, {{child_name}} réussit à trouver cinquante fleurs rouges ! {{Il|Elle}} est si {{content|contente}} et {{tout excité|toute excitée}}. {{Il|Elle}} rentre vite au château pour les montrer à sa maman.
Maman applaudit avec joie :
« Oh, quelles jolies fleurs, mon cœur ! Bravo pour ton bel effort ! »
Et {{child_name}} sourit jusqu’aux oreilles.

Le matin suivant, {{child_name}} se réveille encore. {{Il|Elle}} se brosse les dents, fait pipi, s’habille et mange son petit-déjeuner.
« Maman, je suis {{prêt|prête}} ! Aujourd’hui, je pars chercher des fleurs jaunes ! »
Maman répond avec un grand sourire :
« Bonne cueillette, mon cœur ! »

Avec son panier, {{child_name}} entre dans la forêt.
« En avant pour les fleurs jaunes ! »
À la fin de la journée, {{il|elle}} a trouvé vingt belles fleurs jaunes ! {{Tout heureux|Toute heureuse}}, {{il|elle}} court au château les montrer à sa maman.
« Elles sont magnifiques, mon cœur ! Bravo pour ton bel effort ! »
{{child_name}} sourit encore jusqu’aux oreilles.

Le troisième matin, {{child_name}} recommence sa routine : dents propres, petit pipi, jolis vêtements et bon petit-déjeuner !
« Maman, je suis {{prêt|prête}} ! Aujourd’hui, je vais chercher des fleurs bleues ! »
« Bonne cueillette, mon cœur ! » répond Maman.

{{child_name}} prend son panier et marche dans la forêt. {{Il|Elle}} cherche partout : {{il|elle}} voit de grands arbres, des papillons, de petites fourmis et même des écureuils — hop, hop ! — mais aucune fleur bleue. {{child_name}} est très {{déçu|déçue}}.
Ses jambes sont toutes lourdes. {{Il|Elle}} rentre doucement au château.
« Maman, je n’ai pas réussi à trouver de fleurs bleues… »
Maman {{le|la}} prend dans ses bras :
« Ne t’inquiète pas, mon cœur. Tu as déjà fait un bel effort ! Tu pourras essayer encore demain. »
« Oui ! Je vais bien me reposer et réessayer demain ! »

Le lendemain matin, {{child_name}} se réveille avec courage. Brossage de dents, petit pipi, vêtements propres et bon petit-déjeuner !
« Maman, je suis {{prêt|prête}} ! Je retourne chercher des fleurs bleues aujourd’hui ! »
« Bonne cueillette, mon cœur ! » dit Maman.

Dans la forêt, {{child_name}} regarde partout. {{Il|Elle}} voit de belles feuilles, des champignons, des oiseaux et même de petits escargots — chut… — mais toujours aucune fleur bleue. {{Il|Elle}} est encore très {{déçu|déçue}} et rentre à petits pas.
« Maman, je n’ai toujours pas trouvé de fleurs bleues… »
Maman lui caresse doucement la joue :
« Ne t’inquiète pas, mon cœur. Bravo pour ton bel effort ! Tu peux réessayer une nouvelle fois demain. »
« Oui, Maman ! Je vais me reposer et réessayer demain ! »

Le matin d’après, {{child_name}} se prépare avec soin : {{il|elle}} se brosse les dents, fait pipi, s’habille et mange son petit-déjeuner.
« Maman, je suis {{prêt|prête}} ! Je repars chercher des fleurs bleues aujourd’hui ! »
Maman lui sourit avec tendresse :
« Bonne cueillette, mon cœur ! »

Après une longue journée de patience, {{child_name}} aperçoit tout à coup cinq jolies fleurs bleues ! {{Il|Elle}} est {{fou|folle}} de joie ! {{Il|Elle}} court vite au château pour les montrer à sa maman.
Maman rayonne de fierté :
« Oh, quelles merveilles, mon cœur ! Bravo pour ton bel effort ! Tu vois : même quand on n’y arrive pas du premier coup, il faut continuer d’essayer. La persévérance finit toujours par payer ! »
« Oui, Maman ! Merci pour tes encouragements ! »`,
  correctionNotes: [
    'Correction de la grammaire et de l’orthographe (« un sourire », « écureuils », « fait pipi », « s’habille », « au château »).',
    'Remplacement des anglicismes (« from ear to ear », « pays off ») par des expressions françaises naturelles pour les tout-petits.',
    'Harmonisation au présent de narration avec phrases courtes, rythme doux et onomatopées (« frotte, frotte », « hop, hop », « chut »).',
    'Ajout des balises {{child_name}} et {{masculin|féminin}} sur tous les accords afin de personnaliser l’histoire pour chaque enfant.',
  ],
};

export const SECOND_OCEAN_STORY = {
  language: 'fr' as StoryLanguage,
  mood: 'adventure' as StoryMood,
  title: '{{child_name}} et les merveilles de l’océan',
  lessonTheme: 'Prendre son temps',
  parentSummary:
    'Masque jaune et palmes vertes aux pieds, {{child_name}} plonge dans l’eau turquoise. En ralentissant pour observer doucement, {{il|elle}} découvre les secrets cachés de l’océan.',
  voiceName: 'Kore' as VoiceName,
  pace: 'gentle' as StoryPace,
  rawDraft: `Léo a préparé son grand masque jaune et ses palmes vertes. Il s’approche du bord du bateau et regarde l’eau bleu turquoise qui brille au soleil. « Prêt pour l’aventure ? » demande-t-il à son doudou crabe. Plouf ! Il saute dans la mer.

Sous l’eau, tout est calme et plein de bulles qui font bloup, bloup, bloup. Au début, Léo nage très vite, tout excité. Mais en allant si vite, il ne voit que du sable et de l'eau bleue ! Il décide alors de s'arrêter, de flotter doucement et d'ouvrir grand les yeux.

Tout à coup, en regardant bien entre les algues, quelque chose de minuscule apparaît. C’est un poisson-clown tout orange avec des rayures blanches ! Il jouait à cache-cache dans les bras doux d’une anémone de mer. « Coucou petit poisson ! » murmure Léo en faisant des bulles.

Léo continue d'avancer tout doucement, sans faire de bruit. Posé sur le sable blanc, il remarque un drôle de poisson tout plat comme une crêpe : c’est une raie. Comme elle avait la même couleur que le sable, il fallait être très attentif pour la voir ! Elle bouge ses grandes ailes dans l’eau comme si elle volait et glisse loin, très loin.

Un peu plus loin, derrière un rocher rose, Léo aperçoit une tortue de mer avec sa belle carapace dessinée. Elle nage lentement, tranquillement, sans se presser. Léo nage calmement à côté d’elle pendant un petit moment.

Soudain, un nuage de petits poissons bleus et jaunes arrive en dansant. Ils tournent autour de Léo, lui chatouillent les orteils et le font rigoler sous son masque.

Mais le soleil commence à descendre et l’eau devient un peu plus fraîche. Il est temps de remonter. Léo bat des pieds vers la lumière tout en haut. Splash ! Il sort la tête de l’eau, enlève son masque avec un grand sourire et grimpe sur le bateau.

Léo a compris un grand secret : l'océan est rempli de merveilles, il suffit de ralentir et de prendre le temps d'observer pour toutes les découvrir !`,
  polishedTemplate: `{{child_name}} a préparé son grand masque jaune et ses palmes vertes. {{Il|Elle}} s’approche du bord du bateau et regarde l’eau bleu turquoise qui brille au soleil. « Prêt pour l’aventure ? » demande-t-{{il|elle}} à son doudou crabe. Plouf ! {{Il|Elle}} saute dans la mer.

Sous l’eau, tout est calme et plein de bulles qui font bloup, bloup, bloup. Au début, {{child_name}} nage très vite, {{tout excité|toute excitée}}. Mais en allant si vite, {{il|elle}} ne voit que du sable et de l’eau bleue ! {{Il|Elle}} décide alors de s’arrêter, de flotter doucement et d’ouvrir grand les yeux.

Tout à coup, en regardant bien entre les algues, quelque chose de minuscule apparaît. C’est un poisson-clown tout orange avec des rayures blanches ! Il jouait à cache-cache dans les bras doux d’une anémone de mer. « Coucou petit poisson ! » murmure {{child_name}} en faisant des bulles.

{{child_name}} continue d’avancer tout doucement, sans faire de bruit. Posé sur le sable blanc, {{il|elle}} remarque un drôle de poisson tout plat comme une crêpe : c’est une raie. Comme elle avait la même couleur que le sable, il fallait être très attentif pour la voir ! Elle bouge ses grandes ailes dans l’eau comme si elle volait et glisse loin, très loin.

Un peu plus loin, derrière un rocher rose, {{child_name}} aperçoit une tortue de mer avec sa belle carapace dessinée. Elle nage lentement, tranquillement, sans se presser. {{child_name}} nage calmement à côté d’elle pendant un petit moment.

Soudain, un nuage de petits poissons bleus et jaunes arrive en dansant. Ils tournent autour de {{child_name}}, lui chatouillent les orteils et {{le|la}} font rigoler sous son masque.

Mais le soleil commence à descendre et l’eau devient un peu plus fraîche. Il est temps de remonter. {{child_name}} bat des pieds vers la lumière tout en haut. Splash ! {{Il|Elle}} sort la tête de l’eau, enlève son masque avec un grand sourire et grimpe sur le bateau.

{{child_name}} a compris un grand secret : l’océan est rempli de merveilles, il suffit de ralentir et de prendre le temps d’observer pour toutes les découvrir !`,
  correctionNotes: [
    'Ajout des variables dynamiques {{child_name}} et des accords {{Il|Elle}}, {{il|elle}}, {{tout excité|toute excitée}} et {{le|la}}.',
    'Conservation des accords propres aux animaux marins (poisson-clown, raie, tortue) et au doudou crabe.',
    'Élision automatique gérée sur « autour de {{child_name}} » pour les prénoms commençant par une voyelle.',
  ],
};

