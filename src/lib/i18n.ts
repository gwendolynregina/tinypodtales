import type { StoryLanguage, StoryMood } from './frenchTemplate';

export interface ParentDictionary {
  brand: string;
  navStories: string;
  navPlaylist: string;
  navCreator: string;
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  personalizeLabel: string;
  childNameLabel: string;
  childNamePlaceholder: string;
  genderLabel: string;
  genderBoy: string;
  genderGirl: string;
  filterAll: string;
  filterLangAll: string;
  moodLabels: Record<StoryMood, string>;
  languageLabels: Record<StoryLanguage, string>;
  listenFree: string;
  getMp3: string;
  addToPlaylist: string;
  addedToPlaylist: string;
  emptyCatalogTitle: string;
  emptyCatalogSubtitle: string;
  playlistTitle: string;
  playlistSubtitle: string;
  playlistEmpty: string;
  playlistListenAll: string;
  playlistGetMp3: string;
  listenFirstNote: string;
  previewReading: string;
  summaryLabel: string;
  lessonLabel: string;
  audioPreparing: string;
  audioReady: string;
  playButton: string;
  pauseButton: string;
  modalBetaTitle: string;
  modalBetaSubtitle: string;
  modalBetaPriceLabel: string;
  modalBetaBadge: string;
  modalBetaDownloadBtn: string;
  modalCloseBtn: string;
  exportSectionTitle: string;
  exportSectionSubtitle: string;
  exportPrepareBtn: string;
  exportPreparingBtn: string;
  exportZipBtn: string;
  exportTrackMp3Btn: string;
  rssTitle: string;
  rssSubtitle: string;
  rssCopyBtn: string;
  rssCopiedBtn: string;
  spotifyYotoTip: string;
  footerLeft: string;
  footerRight: string;
}

export const DICTIONARIES: Record<StoryLanguage, ParentDictionary> = {
  fr: {
    brand: 'TinyPod Tales',
    navStories: 'Histoires',
    navPlaylist: 'Ma playlist',
    navCreator: 'Espace créateur',
    heroEyebrow: 'Histoires audio personnalisées · Pour les 2 à 4 ans',
    heroTitle: 'Des histoires douces où votre enfant devient le héros.',
    heroSubtitle:
      'Saisissez le prénom de votre tout-petit, écoutez gratuitement son histoire racontée à voix haute, puis téléchargez le MP3 personnalisé ou votre playlist du soir.',
    personalizeLabel: 'Personnaliser pour votre enfant',
    childNameLabel: 'Prénom de l’enfant',
    childNamePlaceholder: 'Ex. Léo, Éléa, Arthur…',
    genderLabel: 'Accords en français',
    genderBoy: 'Garçon (il / petit)',
    genderGirl: 'Fille (elle / petite)',
    filterAll: 'Toutes',
    filterLangAll: 'Toutes les langues',
    moodLabels: {
      bedtime: 'Douceur du soir',
      morning: 'Réveil joyeux',
      adventure: 'Petite aventure',
    },
    languageLabels: {
      fr: 'Français',
      en: 'English',
      zh: '中文',
    },
    listenFree: 'Écouter gratuitement',
    getMp3: 'Télécharger le MP3',
    addToPlaylist: 'Ajouter à ma playlist',
    addedToPlaylist: 'Dans ma playlist',
    emptyCatalogTitle: 'Les premières histoires arrivent bientôt',
    emptyCatalogSubtitle:
      'Le créateur prépare actuellement de nouvelles histoires sur mesure. Si vous êtes le créateur, connectez-vous dans l’Espace créateur pour publier votre première histoire.',
    playlistTitle: 'Ma playlist personnalisée',
    playlistSubtitle:
      'Assemblez plusieurs histoires dans l’ordre de votre choix pour l’écoute continue ou le téléchargement en un seul MP3.',
    playlistEmpty:
      'Votre playlist est vide pour le moment. Ajoutez des histoires depuis le catalogue pour composer votre rituel d’écoute.',
    playlistListenAll: 'Écouter la playlist (Gratuit)',
    playlistGetMp3: 'Télécharger la playlist MP3',
    listenFirstNote:
      'Phase de test : écoute en ligne gratuite avant tout achat. Téléchargement MP3 offert pendant la bêta.',
    previewReading: 'Aperçu du texte personnalisé',
    summaryLabel: 'Sommaire & leçon',
    lessonLabel: 'Leçon',
    audioPreparing: 'Préparation de la voix…',
    audioReady: 'Audio prêt à écouter',
    playButton: 'Écouter',
    pauseButton: 'Pause',
    modalBetaTitle: 'Télécharger votre MP3 personnalisé',
    modalBetaSubtitle:
      'Ce service proposera prochainement des histoires et playlists payantes. Pendant la phase de test actuelle, votre MP3 personnalisé est offert gratuitement.',
    modalBetaPriceLabel: 'Tarif futur indicatif',
    modalBetaBadge: 'Offert pendant la phase de test',
    modalBetaDownloadBtn: 'Télécharger le fichier MP3 gratuitement',
    modalCloseBtn: 'Fermer',
    exportSectionTitle: 'Export par piste (Spotify, Yoto, Toniebox) & Flux Podcast privé',
    exportSectionSubtitle:
      'Générez chaque histoire en fichier MP3 séparé avec titres ID3 (numérotés 01, 02…) et un flux RSS privé pour Yoto ou Apple Podcasts.',
    exportPrepareBtn: 'Préparer les pistes MP3 + Flux RSS',
    exportPreparingBtn: 'Préparation des pistes…',
    exportZipBtn: 'Télécharger toutes les pistes (.ZIP)',
    exportTrackMp3Btn: 'MP3',
    rssTitle: 'Flux Podcast RSS privé (Yoto MYO & apps Podcast)',
    rssSubtitle:
      'Collez ce lien dans yotoplay.com/create → Podcasts, Apple Podcasts ou Pocket Casts.',
    rssCopyBtn: 'Copier le lien RSS',
    rssCopiedBtn: 'Lien copié !',
    spotifyYotoTip:
      'Spotify : activez « Fichiers locaux » dans les réglages Spotify puis ajoutez vos MP3 dans une playlist. Yoto : importez les MP3 dans une carte MYO ou collez le flux RSS.',
    footerLeft: 'TinyPod Tales · Histoires audio douces pour les tout-petits',
    footerRight: 'Écoute libre en ligne · Export MP3 128 kbps',
  },
  en: {
    brand: 'TinyPod Tales',
    navStories: 'Stories',
    navPlaylist: 'My Playlist',
    navCreator: 'Creator Studio',
    heroEyebrow: 'Personalized Audio Stories · Ages 2–4',
    heroTitle: 'Gentle stories where your toddler becomes the hero.',
    heroSubtitle:
      'Enter your child’s name, listen to the personalized narration for free, and download a tailored MP3 story or bedtime playlist.',
    personalizeLabel: 'Personalize for your child',
    childNameLabel: 'Child first name',
    childNamePlaceholder: 'e.g., Leo, Maya, Arthur…',
    genderLabel: 'Pronouns & agreements',
    genderBoy: 'Boy (he / him)',
    genderGirl: 'Girl (she / her)',
    filterAll: 'All',
    filterLangAll: 'All languages',
    moodLabels: {
      bedtime: 'Calm Bedtime',
      morning: 'Playful Morning',
      adventure: 'Gentle Adventure',
    },
    languageLabels: {
      fr: 'Français',
      en: 'English',
      zh: '中文',
    },
    listenFree: 'Listen for free',
    getMp3: 'Get MP3',
    addToPlaylist: 'Add to playlist',
    addedToPlaylist: 'In playlist',
    emptyCatalogTitle: 'Stories are being prepared',
    emptyCatalogSubtitle:
      'New toddler stories will appear here as soon as the creator publishes them.',
    playlistTitle: 'My Custom Playlist',
    playlistSubtitle:
      'Order multiple stories for continuous listening or compile them into a single MP3 file.',
    playlistEmpty:
      'Your playlist is empty. Add stories from the catalog to build a custom listening ritual.',
    playlistListenAll: 'Listen to Playlist (Free)',
    playlistGetMp3: 'Download Playlist MP3',
    listenFirstNote:
      'Testing phase: listen online for free first. MP3 downloads are complimentary during beta.',
    previewReading: 'Personalized Story Text',
    summaryLabel: 'Summary & Lesson',
    lessonLabel: 'Lesson',
    audioPreparing: 'Preparing voice narration…',
    audioReady: 'Audio ready to play',
    playButton: 'Play',
    pauseButton: 'Pause',
    modalBetaTitle: 'Download Your Personalized MP3',
    modalBetaSubtitle:
      'Personalized MP3 downloads will be a paid offering soon. During our current testing phase, your download is unlocked free of charge.',
    modalBetaPriceLabel: 'Planned future price',
    modalBetaBadge: 'Free during testing phase',
    modalBetaDownloadBtn: 'Download MP3 Free (Beta)',
    modalCloseBtn: 'Close',
    exportSectionTitle: 'Per-Track MP3 Export (Spotify, Yoto, Toniebox) & Private Podcast RSS',
    exportSectionSubtitle:
      'Export each story as its own numbered MP3 with ID3 tags (01, 02…) plus a private RSS feed for Yoto MYO cards and podcast apps.',
    exportPrepareBtn: 'Prepare Per-Track MP3s + RSS Feed',
    exportPreparingBtn: 'Preparing tracks…',
    exportZipBtn: 'Download All Tracks (.ZIP)',
    exportTrackMp3Btn: 'MP3',
    rssTitle: 'Private Podcast RSS Feed (Yoto MYO & Podcast Apps)',
    rssSubtitle:
      'Paste this URL into yotoplay.com/create → Podcasts, Apple Podcasts, or Pocket Casts.',
    rssCopyBtn: 'Copy RSS Link',
    rssCopiedBtn: 'Copied!',
    spotifyYotoTip:
      'Spotify: enable Local Files in Spotify settings and add the downloaded MP3s to any playlist. Yoto: upload the MP3s to a Make Your Own card or paste the RSS link.',
    footerLeft: 'TinyPod Tales · Gentle Personalized Toddler Stories',
    footerRight: 'Free Online Preview · 128 kbps MP3 Export',
  },
  zh: {
    brand: 'TinyPod Tales',
    navStories: '故事馆',
    navPlaylist: '我的歌单',
    navCreator: '创作者后台',
    heroEyebrow: '2–4岁幼儿定制有声故事',
    heroTitle: '让宝宝成为故事里的小主角。',
    heroSubtitle:
      '输入宝宝的名字，先免费在线试听定制语音，再下载专属 MP3 故事或睡前合集。',
    personalizeLabel: '为宝宝定制故事',
    childNameLabel: '宝宝名字',
    childNamePlaceholder: '例如：乐乐、朵朵、Léo…',
    genderLabel: '人称与语法适配',
    genderBoy: '男孩 (他)',
    genderGirl: '女孩 (她)',
    filterAll: '全部',
    filterLangAll: '全部语言',
    moodLabels: {
      bedtime: '睡前安抚',
      morning: '清晨趣事',
      adventure: '温柔小冒险',
    },
    languageLabels: {
      fr: 'Français',
      en: 'English',
      zh: '中文',
    },
    listenFree: '免费试听',
    getMp3: '下载 MP3',
    addToPlaylist: '加入歌单',
    addedToPlaylist: '已在歌单中',
    emptyCatalogTitle: '故事正在精心准备中',
    emptyCatalogSubtitle: '创作者发布故事后，您即可在此输入宝宝名字并试听。',
    playlistTitle: '我的定制歌单',
    playlistSubtitle: '自由排序多个故事，连续试听或合并导出为一个 MP3 文件。',
    playlistEmpty: '歌单还是空的，请先从故事馆添加喜欢的篇章。',
    playlistListenAll: '免费连播歌单',
    playlistGetMp3: '下载合集 MP3',
    listenFirstNote: '当前为测试阶段：先免费在线试听，MP3 下载限时免费体验。',
    previewReading: '定制故事文本预览',
    summaryLabel: '故事简介与成长主题',
    lessonLabel: '主题',
    audioPreparing: '正在生成语音…',
    audioReady: '语音已准备就绪',
    playButton: '播放',
    pauseButton: '暂停',
    modalBetaTitle: '下载专属 MP3 音频',
    modalBetaSubtitle: '该服务未来将采用付费模式；当前测试期间，您可以免费下载体验完整 MP3 文件。',
    modalBetaPriceLabel: '未来参考定价',
    modalBetaBadge: '测试期免费体验',
    modalBetaDownloadBtn: '免费下载 MP3（测试版）',
    modalCloseBtn: '关闭',
    exportSectionTitle: '分集 MP3 导出（Spotify / Yoto / Toniebox）与私人播客 RSS',
    exportSectionSubtitle:
      '按故事顺序生成带 ID3 标题标签的独立编号 MP3（01、02…），并生成支持 Yoto 与播客应用的私人 RSS 订阅源。',
    exportPrepareBtn: '生成分集 MP3 + 私人 RSS',
    exportPreparingBtn: '正在生成分集…',
    exportZipBtn: '打包下载全部单集 (.ZIP)',
    exportTrackMp3Btn: 'MP3',
    rssTitle: '私人播客 RSS 链接（Yoto MYO / Apple Podcasts）',
    rssSubtitle: '复制到 yotoplay.com/create → Podcasts、Apple Podcasts 或 Pocket Casts 即可订阅。',
    rssCopyBtn: '复制 RSS 链接',
    rssCopiedBtn: '已复制！',
    spotifyYotoTip:
      'Spotify：在设置中开启“本地文件”后即可把下载的 MP3 加入歌单。Yoto：上传分集 MP3 到 MYO 卡或直接粘贴 RSS 链接。',
    footerLeft: 'TinyPod Tales · 2–4岁幼儿定制有声故事',
    footerRight: '免费在线试听 · 128 kbps MP3 导出',
  },
};
