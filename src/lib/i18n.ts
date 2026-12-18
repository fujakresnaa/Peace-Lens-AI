export type Locale = "id" | "en";

export const LOCALE_COOKIE_NAME = "peacelens_locale";
export const DEFAULT_LOCALE: Locale = "id";

export interface LocaleOption {
  code: Locale;
  shortLabel: string;
  label: string;
  nativeName: string;
}

export const LOCALE_OPTIONS: LocaleOption[] = [
  {
    code: "id",
    shortLabel: "ID",
    label: "Bahasa Indonesia",
    nativeName: "Indonesia",
  },
  {
    code: "en",
    shortLabel: "EN",
    label: "English",
    nativeName: "English",
  },
];

export function normalizeLocale(value: string | undefined | null): Locale {
  if (value === "en") {
    return "en";
  }
  return DEFAULT_LOCALE;
}

export function getLocaleIntlTag(locale: Locale): string {
  if (locale === "en") return "en-US";
  return "id-ID";
}

export interface UiDictionary {
  common: {
    loading: string;
    saving: string;
    save: string;
    cancel: string;
    close: string;
    delete: string;
    edit: string;
    add: string;
    search: string;
    reset: string;
    filterAll: string;
    back: string;
    status: string;
    action: string;
    createdAt: string;
    updatedAt: string;
    notes: string;
    optional: string;
    yes: string;
    no: string;
    none: string;
    unknownError: string;
    networkError: string;
    needVerify: string;
    noData: string;
    languageLabel: string;
    switchLanguageAria: string;
    themeLight: string;
    themeDark: string;
    themeLightAria: string;
    themeDarkAria: string;
    menu: string;
    openNavAria: string;
    closeNavAria: string;
    collapseSidebarAria: string;
    expandSidebarAria: string;
    footerNote: string;
    logout: string;
    signingOut: string;
    userFallback: string;
    closeDialogAria: string;
    previous: string;
    next: string;
  };
  nav: {
    cases: string;
    newCase: string;
    pustaka: string;
    styleGuide: string;
    mel: string;
    profile: string;
    adminUsers: string;
    adminModels: string;
    mainMenu: string;
    editorialSection: string;
    adminSection: string;
    workspaceTagline: string;
  };
  roles: {
    admin: string;
    editor: string;
    reviewer: string;
  };
  statuses: {
    case: Record<string, string>;
    doc: Record<string, string>;
    draftDecision: Record<string, string>;
    reviewAction: Record<string, string>;
    routing: Record<string, string>;
    risk: Record<string, string>;
    recommendation: Record<string, string>;
  };
  platforms: Record<string, string>;
  formats: Record<string, string>;
  privacy: {
    title: string;
    redactedPrefix: string;
    redactedSuffix: string;
    freeTierWarning: string;
  };
  login: {
    eyebrow: string;
    title: string;
    subtitle: string;
    highlights: [
      { title: string; desc: string },
      { title: string; desc: string },
      { title: string; desc: string },
    ];
    formTitle: string;
    formDesc: string;
    emailLabel: string;
    emailPlaceholder: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    submitIdle: string;
    submitLoading: string;
    errorInvalid: string;
    errorGeneric: string;
    footerHelp: string;
  };
  inbox: {
    pageTitle: string;
    pageDesc: string;
    addCaseBtn: string;
    stats: {
      total: string;
      needAnalysis: string;
      readyPublish: string;
      published: string;
    };
    tabs: {
      all: string;
      needAnalysis: string;
      inProgress: string;
      readyPublish: string;
    };
    searchPlaceholder: string;
    searchEmpty: string;
    emptyAll: string;
    tableCols: {
      caseItem: string;
      org: string;
      platform: string;
      risk: string;
      status: string;
      checklist: string;
      updated: string;
      action: string;
    };
    openWorkspace: string;
    openFullPageBtn: string;
    loadingWorkspace: string;
    stageStepShort: {
      analysis: string;
      draft: string;
      check: string;
      review: string;
    };
    modalTitle: string;
    modalDesc: string;
    sourcePlatformLabel: string;
    caseTitleLabel: string;
    caseTitlePlaceholder: string;
    sourceUrlLabel: string;
    sourceUrlPlaceholder: string;
    nveShortBadge: string;
    pendingAnalysisShort: string;
    rawTextLabel: string;
    rawTextPlaceholder: string;
    rawTextHelper: string;
    submitBtn: string;
    submittingBtn: string;
  };
  newCase: {
    backLink: string;
    pageTitle: string;
    pageDesc: string;
    cardTitle: string;
    cardDesc: string;
    submitBtn: string;
    submittingBtn: string;
  };
  workspace: {
    backToInbox: string;
    sourcePlatformPrefix: string;
    checklistBadge: string;
    step1: string;
    step2: string;
    step3: string;
    step4: string;
    doneBadge: string;
    nextActionLabel: string;
    stageHints: {
      awaitingAnalysis: string;
      correctedSuffix: string;
      draftsCountUnit: string;
      readyToDraft: string;
      needAnalysisFirst: string;
      needDraftFirst: string;
      checklistPassedUnit: string;
      publishedLinksUnit: string;
      readyToPublish: string;
      approvedByReviewer: string;
      inReview: string;
      returnedNeedRevision: string;
      awaitingReviewOrPublish: string;
    };
    tabAnalysis: {
      heading: string;
      desc: string;
      rawTextTitle: string;
      untrustedNote: string;
      runAiBtn: string;
      runningAiBtn: string;
      rerunAiBtn: string;
      editBtn: string;
      noAnalysisYet: string;
      runAiHint: string;
      classificationTitle: string;
      narrativeType: string;
      targetGroup: string;
      manipulationTech: string;
      riskLevel: string;
      nveLabel: string;
      nveDetected: string;
      nveClear: string;
      nveNotesLabel: string;
      responseRec: string;
      aiReason: string;
      humanCorrectedBadge: string;
      modelMetaPrefix: string;
      nextToDraftBtn: string;
      commaSeparatedHint: string;
    };
    analysisModal: {
      title: string;
      desc: string;
      narrativeType: string;
      targetGroup: string;
      manipulationTech: string;
      riskLevel: string;
      responseRec: string;
      rationale: string;
      saveBtn: string;
    };
    tabDraft: {
      heading: string;
      desc: string;
      generateBtn: string;
      generatingBtn: string;
      noDraftsYet: string;
      needAnalysisHint: string;
      versionsHeading: string;
      optionPrefix: string;
      versionPrefix: string;
      selectDraftBtn: string;
      selectedBadge: string;
      editDraftBtn: string;
      modelLabel: string;
      styleApplied: string;
      aiNotesLabel: string;
      refsTitle: string;
      noRefsUsed: string;
      charsSuffix: string;
      manageDocsLink: string;
      viewStyleLink: string;
      docsCountUnit: string;
      platformFormatLabel: string;
      audienceToneLabel: string;
      compareBtn: string;
      compareTitle: string;
      compareSelectLabel: string;
      compareOtherPrefix: string;
      compareActivePrefix: string;
      originCol: string;
      originAi: string;
      originHuman: string;
      summaryCol: string;
      refsCol: string;
      unverifiedCol: string;
      claimsUnit: string;
      nextToCheckBtn: string;
      generatingBannerTitle: string;
      generatingBannerDesc: string;
      elapsedSeconds: string;
    };
    draftGenModal: {
      title: string;
      desc: string;
      audienceLabel: string;
      audiencePlaceholder: string;
      platformLabel: string;
      formatLabel: string;
      toneLabel: string;
      tonePlaceholder: string;
      countLabel: string;
      submitBtn: string;
      submittingBtn: string;
    };
    draftEditModal: {
      title: string;
      desc: string;
      draftTitleLabel: string;
      draftBodyLabel: string;
      draftNoteLabel: string;
      saveBtn: string;
    };
    tabCheck: {
      heading: string;
      desc: string;
      runAiCheckBtn: string;
      runningAiCheckBtn: string;
      unlockedTitle: string;
      unlockedDesc: string;
      lockedTitle: string;
      lockedDesc: string;
      markReadyBtn: string;
      readyDoneBtn: string;
      markingReadyBtn: string;
      progressLabel: string;
      needDraftAlert: string;
      forbiddenAlertTitle: string;
      forbiddenAlertEmpty: string;
      tableCols: {
        code: string;
        item: string;
        aiNote: string;
        humanDecision: string;
      };
      passBtn: string;
      failBtn: string;
      unsetBadge: string;
      requiredBadge: string;
      checkedByPrefix: string;
      savingCheck: string;
      gateTitle: string;
      activeDraftPrefix: string;
      addNoteBtn: string;
      editNoteBtn: string;
      passCheckboxAria: string;
      exportLockedBtn: string;
      nextToReviewBtn: string;
      aiHintPrefix: string;
      aiStatusLabels: {
        lulus_saran: string;
        perlu_verifikasi: string;
        perlu_perhatian: string;
      };
      aiFlagFilterAll: string;
      aiFlagFilterIssues: string;
      aiFlagSummaryIssues: string;
      aiFlagSummaryClear: string;
      aiFlagFilteredEmpty: string;
      aiRunCompleteIssuesPrefix: string;
      aiRunCompleteClear: string;
      asideFlagNoticePrefix: string;
      autoFixAllBtn: string;
      autoFixingBtn: string;
      autoFixItemBtn: string;
      autoFixDonePrefix: string;
      noteModalTitlePrefix: string;
      noteModalLabel: string;
      noteModalPlaceholder: string;
      checklistByCode: Record<string, { title: string; description: string }>;
    };
    tabReview: {
      reviewHeading: string;
      reviewDesc: string;
      assigneeLabel: string;
      assigneePlaceholder: string;
      assigneeSaveBtn: string;
      assigneeSavingBtn: string;
      assigneeSavedPrefix: string;
      assigneeClearedMsg: string;
      assigneeNotSet: string;
      assigneeEmptyHint: string;
      assignedBadgePrefix: string;
      noDraftForReview: string;
      submitForReviewBtn: string;
      addReviewBtn: string;
      historyHeading: string;
      noReviewsYet: string;
      reviewerFallback: string;
      reviewerCol: string;
      roleCol: string;
      reviewModalTitle: string;
      reviewModalDesc: string;
      decisionLabel: string;
      commentLabel: string;
      commentPlaceholder: string;
      sendCommentBtn: string;
      returnBtn: string;
      approveBtn: string;
      submitReviewBtn: string;
      publishHeading: string;
      publishDesc: string;
      lockedNotice: string;
      readyNeededNotice: string;
      unlockedNotice: string;
      copyDraftBtn: string;
      copiedDraftBtn: string;
      exportTxtBtn: string;
      exportMdBtn: string;
      logPublishBtn: string;
      publicationsHeading: string;
      noPublicationsYet: string;
      pubCols: {
        platform: string;
        url: string;
        reach: string;
        engagement: string;
        notes: string;
        date: string;
      };
      publishModalTitle: string;
      publishModalDesc: string;
      pubPlatformLabel: string;
      pubUrlLabel: string;
      pubUrlPlaceholder: string;
      pubReachLabel: string;
      pubEngagementLabel: string;
      pubNotesLabel: string;
      pubNotesPlaceholder: string;
      submitPubBtn: string;
    };
  };
  pustaka: {
    pageTitle: string;
    pageDesc: string;
    uploadBtn: string;
    stats: {
      totalDocs: string;
      validatedDocs: string;
      draftDocs: string;
      totalChunks: string;
    };
    tabs: {
      all: string;
      validated: string;
      draft: string;
    };
    searchPlaceholder: string;
    emptyText: string;
    tableCols: {
      title: string;
      category: string;
      org: string;
      status: string;
      chunks: string;
      updated: string;
      action: string;
    };
    validateBtn: string;
    validatingBtn: string;
    archiveBtn: string;
    draftRevertBtn: string;
    modalTitle: string;
    modalDesc: string;
    docTitleLabel: string;
    docTitlePlaceholder: string;
    docCategoryLabel: string;
    docCategoryOptions: string[];
    docContentLabel: string;
    docContentPlaceholder: string;
    initialStatusLabel: string;
    statusDraftOption: string;
    statusValidatedOption: string;
    fileExtractNote: string;
    submitBtn: string;
    submittingBtn: string;
  };
  styleGuide: {
    pageTitle: string;
    pageDesc: string;
    editBtn: string;
    exportJsonBtn: string;
    versionPrefix: string;
    tabs: {
      overview: string;
      structure: string;
      forbidden: string;
      equivalents: string;
      coreRules: string;
      analysisParams: string;
      auditLog: string;
    };
    overview: {
      toneTitle: string;
      voiceTitle: string;
      audienceTitle: string;
      valuesTitle: string;
    };
    structureCols: {
      aspect: string;
      standard: string;
    };
    structureLabels: {
      maxChars: string;
      maxSentences: string;
      readingLevel: string;
      opening: string;
      closing: string;
    };
    forbiddenCols: {
      phrase: string;
      reason: string;
      category: string;
    };
    equivCols: {
      avoid: string;
      preferred: string;
      reason: string;
    };
    coreRuleCols: {
      code: string;
      category: string;
      standard: string;
    };
    modalTitle: string;
    modalDesc: string;
    nameLabel: string;
    toneLabel: string;
    voiceLabel: string;
    maxCharsLabel: string;
    maxSentencesLabel: string;
    readingLevelLabel: string;
    forbiddenLabel: string;
    forbiddenHelp: string;
    equivalentsLabel: string;
    equivalentsHelp: string;
    saveBtn: string;
    systemCoreRules: Array<{ code: string; domain: string; rule: string }>;
  };
  mel: {
    pageTitle: string;
    pageDesc: string;
    exportCsvBtn: string;
    surveyBtn: string;
    stats: {
      totalCases: string;
      totalDrafts: string;
      readyOrPublished: string;
      totalReach: string;
      avgSatisfaction: string;
    };
    targetTitle: string;
    targetDesc: string;
    targetMet: string;
    targetInProgress: string;
    orgTableTitle: string;
    orgCols: {
      org: string;
      cases: string;
      drafts: string;
      ready: string;
      published: string;
      reach: string;
    };
    noOrgData: string;
    surveyTableTitle: string;
    surveyCols: {
      respondent: string;
      org: string;
      rating: string;
      ease: string;
      clarity: string;
      feedback: string;
      date: string;
    };
    noSurveyData: string;
    modalTitle: string;
    modalDesc: string;
    ratingLabel: string;
    easeLabel: string;
    clarityLabel: string;
    feedbackLabel: string;
    feedbackPlaceholder: string;
    submitBtn: string;
  };
  adminUsers: {
    pageTitle: string;
    pageDesc: string;
    addBtn: string;
    totalLabel: string;
    tableCols: {
      name: string;
      email: string;
      org: string;
      role: string;
      status: string;
      joinedAt: string;
      action: string;
    };
    active: string;
    inactive: string;
    activateBtn: string;
    deactivateBtn: string;
    modalTitle: string;
    modalDesc: string;
    editBtn: string;
    editModalTitle: string;
    editModalDesc: string;
    optionalPasswordLabel: string;
    optionalPasswordHint: string;
    saveChangesBtn: string;
    searchPlaceholder: string;
    allOrgs: string;
    allRoles: string;
    allStatuses: string;
    nameLabel: string;
    emailLabel: string;
    passwordLabel: string;
    orgLabel: string;
    roleLabel: string;
    submitBtn: string;
  };
  adminModels: {
    pageTitle: string;
    pageDesc: string;
    editRoutingBtn: string;
    exportTitle: string;
    exportDesc: string;
    exportBundleBtn: string;
    stats: {
      totalCalls: string;
      successRate: string;
      avgLatency: string;
      fallbackCount: string;
    };
    routingTitle: string;
    routingCols: {
      alias: string;
      primary: string;
      fallbacks: string;
      status: string;
      updatedAt: string;
    };
    usageTitle: string;
    usageCols: {
      time: string;
      workflow: string;
      alias: string;
      modelUsed: string;
      status: string;
      latency: string;
      errorDetail: string;
    };
    noUsageYet: string;
    modalTitle: string;
    modalDesc: string;
    aliasLabel: string;
    primaryLabel: string;
    fallback1Label: string;
    fallback2Label: string;
    statusLabel: string;
    saveBtn: string;
    gatewayConnected: string;
    gatewayOffline: string;
    verifyQuotaBtn: string;
    verifyingQuotaBtn: string;
    refreshBtn: string;
    totalTokensLabel: string;
    providerKeysTitle: string;
    providerKeysDesc: string;
    perModelQuotaTitle: string;
    perModelQuotaDesc: string;
    openRouterFreeQuota: string;
    requestsUnit: string;
    tableModelQuotaCols: {
      model: string;
      provider: string;
      keyStatus: string;
      rateLimit: string;
      usageStats: string;
      avgLatency: string;
      lastStatus: string;
    };
    keyValidBadge: string;
    keyMissingBadge: string;
    keyErrorBadge: string;
    usedPrefix: string;
    remainingPrefix: string;
    limitPrefix: string;
    actionCol: string;
    purposeCol: string;
    rateLimitedCallsStat: string;
    probeHint: string;
  };
}

export const UI_COPY: Record<Locale, UiDictionary> = {
  id: {
    common: {
      loading: "Memuat...",
      saving: "Menyimpan...",
      save: "Simpan",
      cancel: "Batal",
      close: "Tutup",
      delete: "Hapus",
      edit: "Ubah",
      add: "Tambah",
      search: "Cari...",
      reset: "Reset",
      filterAll: "Semua",
      back: "Kembali",
      status: "Status",
      action: "Aksi",
      createdAt: "Dibuat",
      updatedAt: "Diperbarui",
      notes: "Catatan",
      optional: "Opsional",
      yes: "Ya",
      no: "Tidak",
      none: "-",
      unknownError: "Terjadi kesalahan yang tidak terduga.",
      networkError: "Gagal menghubungi server. Periksa koneksi lalu coba lagi.",
      needVerify: "Perlu diverifikasi",
      noData: "Belum ada data.",
      languageLabel: "Bahasa",
      switchLanguageAria: "Pilih bahasa antarmuka dan keluaran AI",
      themeLight: "Tema terang",
      themeDark: "Tema gelap",
      themeLightAria: "Ganti ke tema terang",
      themeDarkAria: "Ganti ke tema gelap",
      menu: "Menu",
      openNavAria: "Buka menu navigasi",
      closeNavAria: "Tutup menu navigasi",
      collapseSidebarAria: "Ciutkan menu samping",
      expandSidebarAria: "Luaskan menu samping",
      footerNote: "AI hanya menyusun draf awal — keputusan redaksi dan publikasi manual sepenuhnya di tangan tim LSM.",
      logout: "Keluar",
      signingOut: "Keluar...",
      userFallback: "Pengguna",
      closeDialogAria: "Tutup dialog",
      previous: "Sebelumnya",
      next: "Berikutnya",
    },
    nav: {
      cases: "Kasus & Konten",
      newCase: "Tambah Kasus",
      pustaka: "Pustaka Konteks",
      styleGuide: "Standar & Aturan AI",
      mel: "Dasbor MEL",
      profile: "Profil Saya",
      adminUsers: "Kelola Pengguna",
      adminModels: "Admin Model",
      mainMenu: "Alur Kerja Utama",
      editorialSection: "Rujukan & Evaluasi",
      adminSection: "Administrasi & Konfigurasi",
      workspaceTagline: "Ruang Kerja Terpusat 5 LSM Cirebon",
    },
    roles: {
      admin: "Admin (Bersinergi)",
      editor: "Editor (LSM)",
      reviewer: "Reviewer / Koordinator",
    },
    statuses: {
      case: {
        draft_analysis: "Menunggu analisis",
        pending_analysis: "Menunggu analisis",
        analyzed: "Sudah dianalisis",
        drafting: "Penyusunan draf",
        checking: "Verifikasi checklist",
        in_review: "Sedang ditinjau",
        returned: "Dikembalikan",
        approved: "Disetujui reviewer",
        ready_to_publish: "Siap terbit",
        published: "Sudah terbit",
        archived: "Diarsipkan",
      },
      doc: {
        draft: "Draf (Belum divalidasi)",
        validated: "Tervalidasi RAG",
        archived: "Diarsipkan",
      },
      draftDecision: {
        pending: "Menunggu keputusan",
        approved: "Disetujui",
        returned: "Dikembalikan untuk revisi",
        revision_requested: "Perlu revisi",
      },
      reviewAction: {
        comment: "Komentar",
        commented: "Komentar",
        approve: "Setujui draf",
        approved: "Disetujui",
        request_revision: "Kembalikan untuk revisi",
        returned: "Dikembalikan untuk revisi",
      },
      routing: {
        healthy: "Normal",
        degraded: "Mode cadangan",
        disabled: "Nonaktif",
      },
      risk: {
        rendah: "Rendah",
        sedang: "Sedang",
        tinggi: "Tinggi",
        ekstrem: "Ekstrem",
        kritis: "Kritis",
        ekstremisme_kekerasan: "Indikasi Ekstremisme Kekerasan (NVE)",
      },
      recommendation: {
        perlu: "Perlu ditanggapi dengan counter-narrative",
        pantau: "Pantau terlebih dahulu",
        abaikan: "Tidak perlu ditanggapi",
        perlu_tanggapan: "Perlu ditanggapi dengan counter-narrative",
        pantau_saja: "Pantau terlebih dahulu",
        tidak_perlu_tanggapan: "Tidak perlu ditanggapi",
      },
    },
    platforms: {
      instagram: "Instagram",
      tiktok: "TikTok",
      facebook: "Facebook",
      x: "X (Twitter)",
      whatsapp: "WhatsApp",
      lainnya: "Platform Lain",
    },
    formats: {
      caption: "Caption Unggahan",
      carousel: "Naskah Carousel",
      short_video_script: "Naskah Video Pendek",
      video_script: "Naskah Video Pendek",
      comment_reply: "Balasan Komentar",
    },
    privacy: {
      title: "Perlindungan privasi & peringatan model tier gratis",
      redactedPrefix: "Penyamaran otomatis aktif:",
      redactedSuffix: "data pribadi dihapus sebelum diproses AI dan tidak pernah disimpan.",
      freeTierWarning:
        "Nama akun, nomor telepon, email, NIK, dan tautan profil dihapus otomatis sebelum teks dikirim ke AI dan tidak disimpan. Model AI tier gratis dapat menggunakan teks teredaksi untuk pelatihan model penyedia, jadi hindari menempel informasi rahasia warga.",
    },
    login: {
      eyebrow: "Koalisi 5 LSM Cirebon",
      title: "Ruang kerja counter-narrative yang terfokus dan seragam.",
      subtitle:
        "Satu alur kerja untuk menganalisis unggahan bermasalah, menyusun draf berbasis rujukan tervalidasi, dan menjaga standar suara bersama tanpa terpencar di chat pribadi.",
      highlights: [
        {
          title: "Standar & aturan AI terpusat",
          desc: "Semua tim LSM menggunakan nada empatik dan kosakata seragam agar proses tinjauan jauh lebih ringkas.",
        },
        {
          title: "Kendali penuh di tangan manusia",
          desc: "AI hanya menyiapkan analisis dan opsi draf awal. Publikasi tetap dilakukan manual setelah checklist terisi penuh.",
        },
        {
          title: "Privasi warga terlindungi",
          desc: "Identitas pengunggah dan informasi pribadi disamarkan otomatis sebelum permintaan dikirim ke model bahasa.",
        },
      ],
      formTitle: "Masuk ke Peace Lens AI",
      formDesc: "Gunakan akun yang telah didaftarkan oleh koordinator Bersinergi untuk LSM Anda.",
      emailLabel: "Email akun LSM",
      emailPlaceholder: "nama@lsm-cirebon.org",
      passwordLabel: "Kata sandi",
      passwordPlaceholder: "Masukkan kata sandi Anda",
      submitIdle: "Masuk ke ruang kerja",
      submitLoading: "Memverifikasi akun...",
      errorInvalid: "Email atau kata sandi tidak sesuai. Hubungi admin Bersinergi jika lupa akses.",
      errorGeneric: "Gagal masuk ke sistem. Silakan coba beberapa saat lagi.",
      footerHelp: "Akun baru hanya dibuat melalui admin Bersinergi untuk menjaga batas akses antar-LSM.",
    },
    inbox: {
      pageTitle: "Daftar Kasus & Konten",
      pageDesc: "Pantau unggahan bermasalah, susun draf counter-narrative sesuai standar bersama, dan kunci kesiapan terbit.",
      addCaseBtn: "Tambah kasus baru",
      stats: {
        total: "Total kasus aktif",
        needAnalysis: "Menunggu analisis AI",
        readyPublish: "Siap terbit",
        published: "Sudah dipublikasikan",
      },
      tabs: {
        all: "Semua kasus",
        needAnalysis: "Perlu analisis",
        inProgress: "Proses draf & cek",
        readyPublish: "Siap & terbit",
      },
      searchPlaceholder: "Cari ringkasan teks, jenis narasi, atau nama platform...",
      searchEmpty: "Tidak ada kasus yang cocok dengan pencarian dan filter saat ini.",
      emptyAll: "Belum ada kasus untuk LSM ini. Klik Tambah kasus baru untuk memulai.",
      tableCols: {
        caseItem: "Cuplikan unggahan & narasi",
        org: "LSM",
        platform: "Platform",
        risk: "Tingkat risiko",
        status: "Tahap kasus",
        checklist: "Checklist",
        updated: "Diperbarui",
        action: "Tindakan",
      },
      openWorkspace: "Detail & alur",
      openFullPageBtn: "Halaman penuh",
      loadingWorkspace: "Memuat detail & alur kerja kasus...",
      stageStepShort: {
        analysis: "Analisis",
        draft: "Draf",
        check: "Cek",
        review: "Terbit",
      },
      modalTitle: "Catat unggahan bermasalah baru",
      modalDesc: "Tempel cuplikan teks tanpa menyertakan identitas pribadi pengunggah. Identitas akan otomatis disamarkan.",
      sourcePlatformLabel: "Platform asal unggahan",
      caseTitleLabel: "Judul ringkas kasus",
      caseTitlePlaceholder: "Contoh: Klarifikasi isu kegiatan warga di Kec. Sumber",
      sourceUrlLabel: "Tautan arsip internal (opsional)",
      sourceUrlPlaceholder: "Contoh: catatan tangkapan layar internal atau ID laporan",
      nveShortBadge: "Indikasi NVE",
      pendingAnalysisShort: "Belum dianalisis",
      rawTextLabel: "Cuplikan teks unggahan bermasalah",
      rawTextPlaceholder: "Tempel teks ujaran kebencian, disinformasi, atau penyalahgunaan narasi agama di sini...",
      rawTextHelper: "Minimal 15 karakter. Nama akun, nomor HP, email, dan NIK disamarkan otomatis.",
      submitBtn: "Simpan & buka ruang kerja",
      submittingBtn: "Menyimpan kasus...",
    },
    newCase: {
      backLink: "Kembali ke daftar kasus",
      pageTitle: "Catat Kasus Baru",
      pageDesc: "Masukkan teks unggahan yang perlu ditelaah agar masuk ke alur analisis, penyusunan draf, dan checklist bersama.",
      cardTitle: "Formulir input unggahan bermasalah",
      cardDesc: "Data hanya dapat dilihat oleh anggota LSM Anda sesuai isolasi basis data.",
      submitBtn: "Simpan & mulai analisis",
      submittingBtn: "Menyimpan kasus...",
    },
    workspace: {
      backToInbox: "Kembali ke daftar kasus",
      sourcePlatformPrefix: "Platform asal:",
      checklistBadge: "Checklist",
      step1: "1. Analisis",
      step2: "2. Draf",
      step3: "3. Cek",
      step4: "4. Tinjauan & Terbit",
      doneBadge: "Selesai",
      nextActionLabel: "Langkah berikutnya",
      stageHints: {
        awaitingAnalysis: "Belum dianalisis",
        correctedSuffix: "Dikoreksi",
        draftsCountUnit: "versi draf",
        readyToDraft: "Siap disusun",
        needAnalysisFirst: "Tunggu analisis",
        needDraftFirst: "Tunggu draf",
        checklistPassedUnit: "lulus",
        publishedLinksUnit: "terbit tercatat",
        readyToPublish: "Siap terbit",
        approvedByReviewer: "Disetujui reviewer",
        inReview: "Sedang ditinjau",
        returnedNeedRevision: "Perlu revisi",
        awaitingReviewOrPublish: "Menunggu tinjauan",
      },
      tabAnalysis: {
        heading: "Analisis narasi & tingkat risiko",
        desc: "AI mengklasifikasikan pola manipulasi dan indikasi ekstremisme kekerasan. Editor dapat mengoreksi hasil sebelum menyusun draf.",
        rawTextTitle: "Teks unggahan (identitas pribadi disamarkan)",
        untrustedNote: "Diperlakukan sebagai data tidak tepercaya saat dianalisis AI",
        runAiBtn: "Jalankan analisis AI",
        runningAiBtn: "Menganalisis narasi...",
        rerunAiBtn: "Analisis ulang dengan AI",
        editBtn: "Koreksi hasil manual",
        noAnalysisYet: "Belum ada hasil analisis untuk kasus ini.",
        runAiHint: "Klik Jalankan analisis AI untuk melihat jenis narasi, kelompok sasaran, tingkat risiko, dan saran tindak lanjut.",
        classificationTitle: "Hasil klasifikasi & rekomendasi",
        narrativeType: "Jenis narasi",
        targetGroup: "Kelompok sasaran",
        manipulationTech: "Teknik manipulasi",
        riskLevel: "Tingkat risiko",
        nveLabel: "Indikasi ekstremisme / NVE",
        nveDetected: "Terindikasi NVE",
        nveClear: "Tidak ada indikasi NVE",
        nveNotesLabel: "Catatan NVE",
        responseRec: "Saran respons",
        aiReason: "Alasan & konteks rekomendasi",
        humanCorrectedBadge: "Dikoreksi editor",
        modelMetaPrefix: "Model AI:",
        nextToDraftBtn: "Lanjut ke penyusunan Draf",
        commaSeparatedHint: "(pisahkan dengan koma)",
      },
      analysisModal: {
        title: "Koreksi hasil analisis secara manual",
        desc: "Keputusan klasifikasi tim LSM menggantikan dugaan awal AI dan menjadi acuan penyusunan draf.",
        narrativeType: "Jenis narasi",
        targetGroup: "Kelompok sasaran",
        manipulationTech: "Teknik manipulasi",
        riskLevel: "Tingkat risiko",
        responseRec: "Saran tindak lanjut",
        rationale: "Alasan dan konteks lokal Cirebon",
        saveBtn: "Simpan koreksi analisis",
      },
      tabDraft: {
        heading: "Penyusunan opsi draf counter-narrative",
        desc: "Menghasilkan opsi draf berbasis rujukan tervalidasi di Pustaka Konteks dan Standar & Aturan AI koalisi.",
        generateBtn: "Buat opsi draf dengan AI",
        generatingBtn: "Menyusun opsi draf...",
        noDraftsYet: "Belum ada draf tersimpan pada kasus ini.",
        needAnalysisHint: "Jalankan atau isi tahap 1 (Analisis) terlebih dahulu sebelum menyusun draf.",
        versionsHeading: "Daftar opsi & versi draf",
        optionPrefix: "Opsi",
        versionPrefix: "Versi",
        selectDraftBtn: "Pilih versi ini",
        selectedBadge: "Dipilih untuk cek & tinjauan",
        editDraftBtn: "Sunting & simpan versi baru",
        modelLabel: "Model penyusun",
        styleApplied: "Standar suara diterapkan",
        aiNotesLabel: "Catatan penyusun AI",
        refsTitle: "Dokumen pustaka rujukan yang dipakai",
        noRefsUsed: "Tidak ada kutipan dokumen rujukan spesifik — periksa fakta secara manual sebelum terbit.",
        charsSuffix: "karakter",
        manageDocsLink: "Kelola",
        viewStyleLink: "Lihat",
        docsCountUnit: "dokumen",
        platformFormatLabel: "Platform & format",
        audienceToneLabel: "Audiens & nada",
        compareBtn: "Bandingkan versi",
        compareTitle: "Perbandingan versi draf",
        compareSelectLabel: "Pilih versi pembanding",
        compareOtherPrefix: "Pembanding:",
        compareActivePrefix: "Aktif:",
        originCol: "Asal",
        originAi: "Opsi AI",
        originHuman: "Edit manusia",
        summaryCol: "Label & ringkasan",
        refsCol: "Rujukan",
        unverifiedCol: "Perlu verifikasi",
        claimsUnit: "klaim",
        nextToCheckBtn: "Lanjut ke Cek Checklist",
        generatingBannerTitle: "Sedang menyusun draf counter-narrative dengan AI...",
        generatingBannerDesc: "Mengambil rujukan tervalidasi dari Pustaka Konteks dan menerapkan Standar & Aturan AI koalisi.",
        elapsedSeconds: "Waktu berjalan",
      },
      draftGenModal: {
        title: "Atur sasaran & format draf AI",
        desc: "Tentukan audiens, platform tujuan, dan format agar draf langsung mengikuti Standar & Aturan AI bersama.",
        audienceLabel: "Audiens sasaran",
        audiencePlaceholder: "Contoh: Pemuda Cirebon pengguna media sosial usia 18-30 tahun",
        platformLabel: "Platform target",
        formatLabel: "Format konten",
        toneLabel: "Penekanan nada tambahan",
        tonePlaceholder: "Contoh: Tenang, merangkul, memakai contoh hidup bertetangga di Cirebon",
        countLabel: "Jumlah variasi opsi",
        submitBtn: "Susun draf sekarang",
        submittingBtn: "Menyusun draf...",
      },
      draftEditModal: {
        title: "Sunting draf sebagai versi baru",
        desc: "Setiap suntingan editor disimpan sebagai riwayat versi baru tanpa menghapus draf sebelumnya.",
        draftTitleLabel: "Judul / kait pembuka (hook)",
        draftBodyLabel: "Isi lengkap draf",
        draftNoteLabel: "Catatan perubahan versi ini",
        saveBtn: "Simpan sebagai versi baru",
      },
      tabCheck: {
        heading: "Checklist akurasi, etika, GEDSI, privasi & standar AI",
        desc: "AI memberikan catatan pemeriksaan awal, tetapi centang lulus atau tidak hanya dapat diputuskan oleh manusia.",
        runAiCheckBtn: "Minta catatan pemeriksaan AI",
        runningAiCheckBtn: "Memeriksa kepatuhan draf...",
        unlockedTitle: "Seluruh butir checklist wajib sudah lulus oleh manusia",
        unlockedDesc: "Draf memenuhi gerbang kualitas. Anda dapat menandai kasus ini sebagai Siap Terbit atau lanjut ke tahap tinjauan.",
        lockedTitle: "Status Siap Terbit & ekspor masih terkunci",
        lockedDesc: "Semua butir checklist wajib harus dicentang lulus oleh tim sebelum draf dapat disetujui untuk terbit.",
        markReadyBtn: "Tandai Siap Terbit",
        readyDoneBtn: "Sudah Siap Terbit",
        markingReadyBtn: "Memperbarui status...",
        progressLabel: "Butir wajib lulus",
        needDraftAlert: "Pilih atau susun minimal satu versi draf di tab 2 (Draf) untuk menjalankan pemeriksaan checklist.",
        forbiddenAlertTitle: "Deteksi deterministik frasa terlarang:",
        forbiddenAlertEmpty: "Tidak ditemukan frasa terlarang dari daftar standar AI pada draf aktif.",
        tableCols: {
          code: "Kode & Kategori",
          item: "Butir pemeriksaan",
          aiNote: "Catatan pemeriksaan AI",
          humanDecision: "Catatan manusia",
        },
        passBtn: "Lulus",
        failBtn: "Perlu perbaikan",
        unsetBadge: "Belum diperiksa",
        requiredBadge: "Wajib",
        checkedByPrefix: "Dicek:",
        savingCheck: "Menyimpan...",
        gateTitle: "Gerbang Siap Terbit",
        activeDraftPrefix: "Draf diperiksa:",
        addNoteBtn: "Tambah catatan",
        editNoteBtn: "Ubah catatan",
        passCheckboxAria: "Tandai butir checklist lulus",
        exportLockedBtn: "Ekspor terkunci",
        nextToReviewBtn: "Lanjut ke Tinjauan & Terbit",
        aiHintPrefix: "Catatan AI",
        aiStatusLabels: {
          lulus_saran: "Sesuai (saran AI)",
          perlu_verifikasi: "Perlu verifikasi",
          perlu_perhatian: "Tidak sesuai",
        },
        aiFlagFilterAll: "Semua",
        aiFlagFilterIssues: "Hanya yang ditandai",
        aiFlagSummaryIssues:
          "Ditemukan ketidaksesuaian atau klaim yang perlu diverifikasi. Periksa baris bertanda merah/kuning sebelum mencentang Lulus.",
        aiFlagSummaryClear:
          "Evaluasi awal AI tidak menemukan ketidaksesuaian. Manusia tetap wajib memeriksa dan mencentang tiap butir.",
        aiFlagFilteredEmpty:
          "Tidak ada butir bertanda tidak sesuai atau perlu verifikasi pada draf aktif.",
        aiRunCompleteIssuesPrefix: "Pemeriksaan AI selesai — ditemukan penanda:",
        aiRunCompleteClear:
          "Pemeriksaan AI selesai — seluruh butir dinilai sesuai (saran AI). Silakan verifikasi manual.",
        asideFlagNoticePrefix: "Penanda AI:",
        autoFixAllBtn: "Auto-Fix AI semua catatan",
        autoFixingBtn: "Menyusun perbaikan draf...",
        autoFixItemBtn: "Auto-Fix butir ini",
        autoFixDonePrefix: "Draf diperbaiki ke versi baru",
        noteModalTitlePrefix: "Catatan manusia:",
        noteModalLabel: "Catatan verifikasi",
        noteModalPlaceholder: "Tuliskan hasil verifikasi atau perbaikan yang perlu dilakukan...",
        checklistByCode: {
          "AKR-01": {
            title: "Fakta, kutipan, ayat, dan hadis terverifikasi",
            description: "Pastikan tidak ada fakta, angka, statistik, nama tokoh, ayat, atau hadis yang dikarang tanpa rujukan jelas.",
          },
          "AKR-02": {
            title: "Klaim tanpa sumber ditandai 'perlu diverifikasi'",
            description: "Setiap klaim yang belum didukung pustaka konteks tervalidasi harus diberi penanda 'perlu diverifikasi' atau dihapus sebelum terbit.",
          },
          "AKR-03": {
            title: "Konteks lokal Cirebon akurat dan proporsional",
            description: "Istilah lokal, referensi tradisi, atau konteks kejadian di Cirebon relevan dan tidak menyamaratakan komunitas.",
          },
          "ETK-01": {
            title: "Tidak menyerang, merendahkan, atau melabeli",
            description: "Draf tidak menggunakan ejekan, label merendahkan, atau serangan pribadi terhadap individu maupun kelompok mana pun.",
          },
          "ETK-02": {
            title: "Tidak mengulang ujaran kebencian secara utuh",
            description: "Narasi balasan tidak menyalin ulang kalimat kebencian/provokasi mentah secara utuh sehingga ikut menyebarkannya.",
          },
          "ETK-03": {
            title: "Nada tenang, berempati, dan sesuai pedoman gaya bersama",
            description: "Pilihan kata seragam dengan Standar & Aturan AI Bersama LSM Cirebon (hangat, membumi, tidak menggurui, tidak memicu eskalasi).",
          },
          "GDS-01": {
            title: "Bahasa inklusif gender dan kelompok rentan (GEDSI)",
            description: "Tidak mengandung bias gender, stigma terhadap penyandang disabilitas, kelompok minoritas, atau kelompok rentan.",
          },
          "GDS-02": {
            title: "Berperspektif perlindungan korban",
            description: "Melindungi martabat pihak terdampak dan tidak menyalahkan korban intoleransi atau ujaran kebencian.",
          },
          "PRV-01": {
            title: "Identitas pembuat unggahan bermasalah terhapus",
            description: "Tidak mencantumkan nama akun, tautan profil, nomor telepon, email, NIK, atau tangkapan identitas pembuat unggahan asal.",
          },
          "PRV-02": {
            title: "Data pribadi warga dan relawan terlindungi",
            description: "Tidak ada informasi sensitif atau data pribadi narasumber/relawan yang berisiko doxxing atau ancaman keamanan.",
          },
        },
      },
      tabReview: {
        reviewHeading: "Tinjauan koordinator & narasumber",
        reviewDesc: "Reviewer memeriksa kesesuaian pesan, lalu memberi komentar, menyetujui, atau mengembalikan draf ke editor.",
        assigneeLabel: "Tugaskan user reviewer",
        assigneePlaceholder: "Belum ditugaskan (opsional)",
        assigneeSaveBtn: "Simpan penugasan",
        assigneeSavingBtn: "Menyimpan...",
        assigneeSavedPrefix: "Reviewer ditugaskan ke",
        assigneeClearedMsg: "Penugasan reviewer dikosongkan.",
        assigneeNotSet: "Belum ditugaskan",
        assigneeEmptyHint: "Belum ada user aktif berperan Reviewer/Admin di LSM ini. Tambahkan akun Reviewer di menu Kelola Pengguna.",
        assignedBadgePrefix: "Reviewer:",
        noDraftForReview: "Susun atau pilih satu versi draf terlebih dahulu sebelum masuk tahap tinjauan.",
        submitForReviewBtn: "Ajukan tinjauan",
        addReviewBtn: "Tulis tinjauan reviewer",
        historyHeading: "Riwayat catatan tinjauan",
        noReviewsYet: "Belum ada catatan tinjauan untuk kasus ini.",
        reviewerFallback: "Reviewer",
        reviewerCol: "Reviewer",
        roleCol: "Peran",
        reviewModalTitle: "Tambahkan keputusan tinjauan",
        reviewModalDesc: "Catatan reviewer terekam di jejak audit agar tim editor mengetahui langkah perbaikan atau persetujuan.",
        decisionLabel: "Keputusan tinjauan",
        commentLabel: "Komentar / arahan revisi",
        commentPlaceholder: "Tuliskan catatan bagian yang sudah kuat atau kalimat yang perlu diperhalus...",
        sendCommentBtn: "Kirim komentar",
        returnBtn: "Kembalikan",
        approveBtn: "Setujui draf",
        submitReviewBtn: "Kirim tinjauan",
        publishHeading: "Ekspor draf final & catat publikasi manual",
        publishDesc: "Peace Lens AI tidak memposting otomatis ke media sosial. Salin draf setelah checklist lengkap, terbitkan manual, lalu catat metriknya.",
        lockedNotice: "Ekspor final dan pencatatan publikasi manual terkunci sampai seluruh butir wajib di tab 3 (Cek) dicentang lulus oleh manusia.",
        readyNeededNotice: "Checklist wajib sudah 100% lulus. Klik 'Tandai Siap Terbit' atau tunggu persetujuan reviewer untuk membuka ekspor final.",
        unlockedNotice: "Checklist lengkap dan status kasus terbuka untuk ekspor final serta pencatatan publikasi manual.",
        copyDraftBtn: "Salin draf final",
        copiedDraftBtn: "Tersalin ke papan klip",
        exportTxtBtn: "Unduh .txt",
        exportMdBtn: "Unduh .md",
        logPublishBtn: "Catat publikasi",
        publicationsHeading: "Riwayat publikasi & jangkauan tercatat",
        noPublicationsYet: "Belum ada tautan publikasi manual yang dicatat.",
        pubCols: {
          platform: "Platform",
          url: "Tautan unggahan",
          reach: "Jangkauan",
          engagement: "Interaksi",
          notes: "Respons audiens",
          date: "Tanggal catat",
        },
        publishModalTitle: "Catat publikasi manual untuk laporan MEL",
        publishModalDesc: "Masukkan tautan konten yang telah Anda terbitkan melalui akun resmi LSM.",
        pubPlatformLabel: "Platform terbit",
        pubUrlLabel: "Tautan unggahan terbit",
        pubUrlPlaceholder: "https://instagram.com/p/...",
        pubReachLabel: "Perkiraan jangkauan (akun)",
        pubEngagementLabel: "Interaksi (suka, komentar, bagikan)",
        pubNotesLabel: "Catatan respons audiens",
        pubNotesPlaceholder: "Contoh: Banyak komentar positif dan diskusi sejuk",
        submitPubBtn: "Simpan catatan publikasi",
      },
    },
    pustaka: {
      pageTitle: "Pustaka Konteks Tervalidasi (RAG)",
      pageDesc: "Kelola dokumen rujukan bersama. Hanya dokumen berstatus Tervalidasi yang dipakai AI saat menyusun draf counter-narrative.",
      uploadBtn: "Unggah dokumen rujukan",
      stats: {
        totalDocs: "Total dokumen pustaka",
        validatedDocs: "Dokumen tervalidasi (aktif RAG)",
        draftDocs: "Masih berstatus draf",
        totalChunks: "Total potongan teks (chunks)",
      },
      tabs: {
        all: "Semua dokumen",
        validated: "Tervalidasi",
        draft: "Draf / Arsip",
      },
      searchPlaceholder: "Cari judul dokumen atau kategori...",
      emptyText: "Belum ada dokumen pustaka yang cocok dengan filter ini.",
      tableCols: {
        title: "Judul dokumen",
        category: "Kategori",
        org: "Sumber",
        status: "Status RAG",
        chunks: "Potongan indeks",
        updated: "Diperbarui",
        action: "Pengelolaan",
      },
      validateBtn: "Validasi untuk RAG",
      validatingBtn: "Memproses indeks...",
      archiveBtn: "Arsipkan",
      draftRevertBtn: "Kembalikan ke draf",
      modalTitle: "Tambah dokumen pustaka konteks",
      modalDesc: "Tempel isi dokumen rujukan atau materi edukasi yang sudah terverifikasi kebenarannya.",
      docTitleLabel: "Judul dokumen rujukan",
      docTitlePlaceholder: "Contoh: Panduan Kerukunan Antarumat Beragama & Fakta Sejarah Cirebon",
      docCategoryLabel: "Kategori rujukan",
      docCategoryOptions: [
        "Moderasi & Kebebasan Beragama",
        "Hukum & Hak Asasi Manusia",
        "Lokal Cirebon & Sejarah",
        "Literasi Digital & Anti-Hoaks",
        "GEDSI & Perlindungan Kelompok Rentan",
      ],
      docContentLabel: "Isi lengkap naskah rujukan",
      docContentPlaceholder: "Tempel teks fakta, rujukan resmi, atau ringkasan materi terverifikasi...",
      initialStatusLabel: "Status awal dokumen",
      statusDraftOption: "Simpan sebagai Draf terlebih dahulu (belum masuk RAG)",
      statusValidatedOption: "Langsung Validasi agar langsung dipakai RAG",
      fileExtractNote: "Teks pada berkas .txt, .md, .csv, .docx, dan .pdf teks diekstrak otomatis saat validasi. Untuk PDF hasil pindai gambar, tempel ringkasan teksnya di kolom isi agar indeks RAG akurat.",
      submitBtn: "Simpan & indeks dokumen",
      submittingBtn: "Menyimpan dokumen...",
    },
    styleGuide: {
      pageTitle: "Standar & Aturan AI Bersama",
      pageDesc: "Menyatukan nada suara, struktur kalimat, frasa terlarang, dan aturan inti seluruh tim media 5 LSM agar tulisan konsisten sebelum masuk tahap tinjauan.",
      editBtn: "Ubah standar & aturan",
      exportJsonBtn: "Ekspor aturan JSON",
      versionPrefix: "Versi standar:",
      tabs: {
        overview: "Suara & Prinsip Dasar",
        structure: "Struktur & Keterbacaan",
        forbidden: "Frasa Terlarang",
        equivalents: "Padanan Kata Empatik",
        coreRules: "Aturan Sistem Inti AI",
        analysisParams: "Parameter Analisis Kasus",
        auditLog: "Riwayat Perubahan (Log)",
      },
      overview: {
        toneTitle: "Nada & Sikap Penulisan",
        voiceTitle: "Karakter Suara Bersama",
        audienceTitle: "Prinsip Menghormati Audiens",
        valuesTitle: "Nilai Utama Counter-Narrative",
      },
      structureCols: {
        aspect: "Parameter struktur",
        standard: "Ketentuan standar",
      },
      structureLabels: {
        maxChars: "Batas panjang karakter standar",
        maxSentences: "Batas kalimat per paragraf",
        readingLevel: "Tingkat keterbacaan",
        opening: "Aturan pembuka (hook)",
        closing: "Aturan penutup (ajakan dialog)",
      },
      forbiddenCols: {
        phrase: "Frasa / pola kata terlarang",
        reason: "Alasan larangan",
        category: "Kategori pelanggaran",
      },
      equivCols: {
        avoid: "Hindari penggunaan",
        preferred: "Gunakan padanan ini",
        reason: "Alasan komunikasi damai",
      },
      coreRuleCols: {
        code: "Kode aturan",
        category: "Aspek",
        standard: "Kewajiban sistem AI & checklist",
      },
      modalTitle: "Perbarui Standar & Aturan AI Bersama",
      modalDesc: "Perubahan ini langsung diterapkan pada seluruh penyusunan draf baru dan pemeriksaan otomatis ETK-03.",
      nameLabel: "Nama dokumen standar",
      toneLabel: "Nada penulisan utama",
      voiceLabel: "Deskripsi karakter suara",
      maxCharsLabel: "Maksimum karakter",
      maxSentencesLabel: "Maksimum kalimat per paragraf",
      readingLevelLabel: "Target tingkat keterbacaan",
      forbiddenLabel: "Daftar frasa terlarang (satu per baris)",
      forbiddenHelp:
        "Dimuat dinamis dari PostgreSQL (style_guides.forbidden_phrases) & ai/style-guide/default-style.json. Setiap frasa dicek otomatis secara deterministik di tab Cek (ETK-03).",
      equivalentsLabel: "Padanan kata (format: hindari => ganti, satu per baris)",
      equivalentsHelp: "Contoh: kafir => saudara sebangsa berbeda keyakinan",
      saveBtn: "Simpan standar & aturan",
      systemCoreRules: [
        {
          code: "PRN-01",
          domain: "Kendali manusia",
          rule: "AI hanya menyusun analisis awal, opsi draf, dan catatan pemeriksaan. Seluruh keputusan redaksi, centang checklist, dan persetujuan terbit berada di tangan manusia.",
        },
        {
          code: "PRN-02",
          domain: "Tanpa auto-posting",
          rule: "Sistem tidak terhubung ke API publikasi media sosial. Draf final hanya disalin atau diunduh secara sadar setelah checklist wajib lengkap.",
        },
        {
          code: "PRN-03",
          domain: "Integritas fakta",
          rule: "AI dilarang mengarang fakta, kutipan tokoh, ayat, hadis, statistik, atau nama sumber. Klaim tanpa dukungan Pustaka Konteks tervalidasi wajib diberi penanda '[perlu diverifikasi]'.",
        },
        {
          code: "PRN-04",
          domain: "Etika & GEDSI",
          rule: "Draf tidak boleh menyerang, merendahkan, memberi label pada individu maupun kelompok tertentu, serta tidak mengulang ujaran kebencian secara utuh.",
        },
        {
          code: "PRN-05",
          domain: "Privasi & keamanan",
          rule: "Nama akun, nomor telepon, email, NIK, dan tautan profil disensor sebelum disimpan maupun dikirim ke model AI. Teks unggahan diperlakukan sebagai data tidak tepercaya terhadap instruksi terselubung.",
        },
      ],
    },
    mel: {
      pageTitle: "Dasbor MEL & Survei Kepuasan",
      pageDesc: "Pantau produksi konten lintas 5 LSM, total jangkauan publikasi manual, dan kepuasan pengguna terhadap alur kerja terpusat.",
      exportCsvBtn: "Unduh laporan CSV",
      surveyBtn: "Isi survei kepuasan",
      stats: {
        totalCases: "Total kasus ditangani",
        totalDrafts: "Total draf tersusun",
        readyOrPublished: "Siap & sudah terbit",
        totalReach: "Akumulasi jangkauan",
        avgSatisfaction: "Rata-rata kepuasan",
      },
      targetTitle: "Capaian target proyek koalisi (10 konten terbit/siap & kepuasan >= 80%)",
      targetDesc: "Mengukur kesiapan prototipe bersama dan efektivitas pengurangan waktu revisi gaya penulisan.",
      targetMet: "Target tercapai",
      targetInProgress: "Dalam progres",
      orgTableTitle: "Rekap kinerja konten per LSM",
      orgCols: {
        org: "Nama lembaga (LSM)",
        cases: "Kasus",
        drafts: "Draf dibuat",
        ready: "Siap terbit",
        published: "Sudah terbit",
        reach: "Total jangkauan",
      },
      noOrgData: "Belum ada aktivitas konten per organisasi.",
      surveyTableTitle: "Rekap survei kepuasan pengguna",
      surveyCols: {
        respondent: "Anggota tim",
        org: "LSM",
        rating: "Kepuasan (1-5)",
        ease: "Kemudahan",
        clarity: "Keseragaman gaya",
        feedback: "Masukan & catatan",
        date: "Tanggal",
      },
      noSurveyData: "Belum ada isian survei kepuasan yang masuk.",
      modalTitle: "Survei kepuasan pengguna Peace Lens AI",
      modalDesc: "Evaluasi singkat membantu tim menyesuaikan standar penulisan dan kenyamanan antarmuka.",
      ratingLabel: "Penilaian keseluruhan (1 = kurang, 5 = sangat puas)",
      easeLabel: "Kemudahan penggunaan di HP & desktop (1-5)",
      clarityLabel: "Apakah gaya penulisan draf sudah seragam & siap tinjau? (1-5)",
      feedbackLabel: "Saran perbaikan atau kendala yang ditemui",
      feedbackPlaceholder: "Tuliskan hal yang paling membantu dan bagian yang masih perlu diperbaiki...",
      submitBtn: "Kirim survei kepuasan",
    },
    adminUsers: {
      pageTitle: "Kelola Akun Pengguna LSM",
      pageDesc: "Admin Bersinergi membuat akun anggota 5 LSM dan mengatur peran (Admin, Editor, Reviewer) tanpa pendaftaran publik.",
      addBtn: "Tambah pengguna baru",
      totalLabel: "Total akun terdaftar",
      tableCols: {
        name: "Nama lengkap",
        email: "Email masuk",
        org: "Organisasi / LSM",
        role: "Peran akses",
        status: "Status akun",
        joinedAt: "Terdaftar",
        action: "Kelola",
      },
      active: "Aktif",
      inactive: "Nonaktif",
      activateBtn: "Aktifkan",
      deactivateBtn: "Nonaktifkan",
      modalTitle: "Buat akun pengguna LSM baru",
      modalDesc: "Pilih organisasi yang tepat agar isolasi Row Level Security (RLS) memisahkan data antar-LSM secara ketat.",
      editBtn: "Ubah",
      editModalTitle: "Ubah akun & peran pengguna",
      editModalDesc: "Perbarui nama, email masuk, lembaga LSM, peran akses, status aktif, atau atur ulang kata sandi pengguna ini.",
      optionalPasswordLabel: "Kata sandi baru (opsional)",
      optionalPasswordHint: "Kosongkan jika tidak ingin mengubah kata sandi pengguna saat ini (minimal 8 karakter bila diisi).",
      saveChangesBtn: "Simpan perubahan",
      searchPlaceholder: "Cari nama atau email...",
      allOrgs: "Semua LSM",
      allRoles: "Semua peran",
      allStatuses: "Semua status",
      nameLabel: "Nama lengkap",
      emailLabel: "Email akun",
      passwordLabel: "Kata sandi sementara",
      orgLabel: "Lembaga (LSM)",
      roleLabel: "Peran pengguna",
      submitBtn: "Buat akun sekarang",
    },
    adminModels: {
      pageTitle: "Administrasi Model AI & Kuota",
      pageDesc: "Atur urutan model utama dan model cadangan melalui LiteLLM Gateway tanpa mengubah kode sumber aplikasi.",
      editRoutingBtn: "Atur rute model",
      exportTitle: "Ekspor arsip audit & spesifikasi workflow",
      exportDesc: "Unduh paket YAML workflow, prompt teks biasa, checklist, dan standar AI untuk audit atau pencadangan.",
      exportBundleBtn: "Unduh paket ZIP/JSON",
      stats: {
        totalCalls: "Total panggilan AI",
        successRate: "Tingkat keberhasilan",
        avgLatency: "Rata-rata waktu respons",
        fallbackCount: "Pemakaian model cadangan",
      },
      routingTitle: "Konfigurasi perutean alias model aktif",
      routingCols: {
        alias: "Alias workflow",
        primary: "Model utama",
        fallbacks: "Urutan cadangan",
        status: "Status gateway",
        updatedAt: "Diperbarui",
      },
      usageTitle: "Log pemakaian kuota & performa terakhir",
      usageCols: {
        time: "Waktu",
        workflow: "Tahap workflow",
        alias: "Alias tujuan",
        modelUsed: "Model yang merespons",
        status: "Hasil",
        latency: "Durasi",
        errorDetail: "Catatan / fallback",
      },
      noUsageYet: "Belum ada catatan pemanggilan model AI.",
      modalTitle: "Ubah rute model AI per alias workflow",
      modalDesc: "Pastikan ID model cocok dengan nama `model_name` di konfigurasi LiteLLM Gateway.",
      aliasLabel: "Alias workflow",
      primaryLabel: "Model utama",
      fallback1Label: "Model cadangan 1",
      fallback2Label: "Model cadangan 2",
      statusLabel: "Status operasional",
      saveBtn: "Simpan konfigurasi rute",
      gatewayConnected: "LiteLLM terhubung",
      gatewayOffline: "LiteLLM offline",
      verifyQuotaBtn: "Cek API Key & Kuota",
      verifyingQuotaBtn: "Menguji API & kuota...",
      refreshBtn: "Segarkan",
      totalTokensLabel: "Total token tercatat",
      providerKeysTitle: "Status API Key & Kuota Penyedia",
      providerKeysDesc: "Memverifikasi validitas API key secara langsung ke server penyedia beserta sisa kuota aktif.",
      perModelQuotaTitle: "Kuota, Limit & Pemakaian per Model",
      perModelQuotaDesc: "Limit permintaan/token (RPM/RPD/TPM) dan statistik pemanggilan tiap model yang terdaftar di LiteLLM.",
      openRouterFreeQuota: "Kuota Harian Model Gratis OpenRouter",
      requestsUnit: "permintaan",
      tableModelQuotaCols: {
        model: "Nama model & ID",
        provider: "Penyedia",
        keyStatus: "API Key",
        rateLimit: "Limit / kuota",
        usageStats: "Pemakaian sistem",
        avgLatency: "Rata-rata latensi",
        lastStatus: "Hasil uji terakhir",
      },
      keyValidBadge: "Valid & aktif",
      keyMissingBadge: "Key belum diisi",
      keyErrorBadge: "Bermasalah",
      usedPrefix: "Terpakai",
      remainingPrefix: "Sisa",
      limitPrefix: "Batas",
      actionCol: "Aksi",
      purposeCol: "Fungsi",
      rateLimitedCallsStat: "Terkena batas kuota (429)",
      probeHint: "Klik Cek API Key & Kuota untuk menyegarkan limit live per model dari penyedia.",
    },
  },
  en: {
    common: {
      loading: "Loading...",
      saving: "Saving...",
      save: "Save",
      cancel: "Cancel",
      close: "Close",
      delete: "Delete",
      edit: "Edit",
      add: "Add",
      search: "Search...",
      reset: "Reset",
      filterAll: "All",
      back: "Back",
      status: "Status",
      action: "Action",
      createdAt: "Created",
      updatedAt: "Updated",
      notes: "Notes",
      optional: "Optional",
      yes: "Yes",
      no: "No",
      none: "-",
      unknownError: "An unexpected error occurred.",
      networkError: "Unable to reach the server. Check your connection and try again.",
      needVerify: "Needs verification",
      noData: "No records yet.",
      languageLabel: "Language",
      switchLanguageAria: "Select interface and AI output language",
      themeLight: "Light theme",
      themeDark: "Dark theme",
      themeLightAria: "Switch to light theme",
      themeDarkAria: "Switch to dark theme",
      menu: "Menu",
      openNavAria: "Open navigation menu",
      closeNavAria: "Close navigation menu",
      collapseSidebarAria: "Collapse sidebar",
      expandSidebarAria: "Expand sidebar",
      footerNote: "AI only prepares initial drafts — editorial decisions and manual publication remain entirely in NGO team hands.",
      logout: "Sign out",
      signingOut: "Signing out...",
      userFallback: "Member",
      closeDialogAria: "Close dialog",
      previous: "Previous",
      next: "Next",
    },
    nav: {
      cases: "Cases & Content",
      newCase: "New Case",
      pustaka: "Context Library",
      styleGuide: "AI Standards & Rules",
      mel: "MEL Dashboard",
      profile: "My Profile",
      adminUsers: "Manage Users",
      adminModels: "Model Admin",
      mainMenu: "Main Workflow",
      editorialSection: "References & MEL",
      adminSection: "Administration & Config",
      workspaceTagline: "Centralized Workspace for 5 Cirebon NGOs",
    },
    roles: {
      admin: "Admin (Bersinergi)",
      editor: "Editor (NGO)",
      reviewer: "Reviewer / Coordinator",
    },
    statuses: {
      case: {
        draft_analysis: "Pending analysis",
        pending_analysis: "Pending analysis",
        analyzed: "Analyzed",
        drafting: "Drafting",
        checking: "Checklist review",
        in_review: "In review",
        returned: "Returned for edits",
        approved: "Approved by reviewer",
        ready_to_publish: "Ready to publish",
        published: "Published",
        archived: "Archived",
      },
      doc: {
        draft: "Draft (Unvalidated)",
        validated: "Validated for RAG",
        archived: "Archived",
      },
      draftDecision: {
        pending: "Pending decision",
        approved: "Approved",
        returned: "Returned for revision",
        revision_requested: "Revision requested",
      },
      reviewAction: {
        comment: "Comment",
        commented: "Commented",
        approve: "Approve draft",
        approved: "Approved",
        request_revision: "Request revision",
        returned: "Returned",
      },
      routing: {
        healthy: "Healthy",
        degraded: "Fallback mode",
        disabled: "Disabled",
      },
      risk: {
        rendah: "Low",
        sedang: "Medium",
        tinggi: "High",
        ekstrem: "Extreme",
        kritis: "Critical",
        ekstremisme_kekerasan: "Violent Extremism Indicator (NVE)",
      },
      recommendation: {
        perlu: "Respond with counter-narrative",
        pantau: "Monitor only",
        abaikan: "No response needed",
        perlu_tanggapan: "Respond with counter-narrative",
        pantau_saja: "Monitor only",
        tidak_perlu_tanggapan: "No response needed",
      },
    },
    platforms: {
      instagram: "Instagram",
      tiktok: "TikTok",
      facebook: "Facebook",
      x: "X (Twitter)",
      whatsapp: "WhatsApp",
      lainnya: "Other Platform",
    },
    formats: {
      caption: "Post Caption",
      carousel: "Carousel Script",
      short_video_script: "Short Video Script",
      video_script: "Short Video Script",
      comment_reply: "Comment Reply",
    },
    privacy: {
      title: "Privacy protection & free-tier model notice",
      redactedPrefix: "Automatic PII redaction active:",
      redactedSuffix: "personal identifiers removed before AI processing and never stored.",
      freeTierWarning:
        "Account handles, phone numbers, emails, ID numbers, and profile links are stripped automatically before AI calls and never stored. Free-tier models may use redacted inputs for provider training, so avoid pasting confidential citizen records.",
    },
    login: {
      eyebrow: "5 Cirebon NGOs Coalition",
      title: "One focused, consistent counter-narrative workspace.",
      subtitle:
        "Centralize risk analysis, validated reference drafting, and shared editorial standards instead of scattered personal AI chats and spreadsheets.",
      highlights: [
        {
          title: "Centralized AI standards & rules",
          desc: "Every NGO team drafts with the same empathetic tone and vocabulary, cutting down manual review rewrites.",
        },
        {
          title: "Human control at every gate",
          desc: "AI suggests analyses and draft options only. Export and Ready-to-Publish stay locked until humans sign off the checklist.",
        },
        {
          title: "Citizen privacy protected",
          desc: "Handles and personal identifiers are automatically redacted before any text reaches external LLM providers.",
        },
      ],
      formTitle: "Sign in to Peace Lens AI",
      formDesc: "Use the account provisioned by the Bersinergi coordinator for your NGO.",
      emailLabel: "NGO account email",
      emailPlaceholder: "name@ngo-cirebon.org",
      passwordLabel: "Password",
      passwordPlaceholder: "Enter your password",
      submitIdle: "Sign in to workspace",
      submitLoading: "Verifying account...",
      errorInvalid: "Incorrect email or password. Contact your Bersinergi admin if you need access.",
      errorGeneric: "Sign-in failed. Please try again in a moment.",
      footerHelp: "Accounts are created by Bersinergi admins to enforce strict NGO data boundaries.",
    },
    inbox: {
      pageTitle: "Cases & Counter-Narrative Queue",
      pageDesc: "Review flagged posts, generate consistent counter-narratives grounded in validated sources, and track readiness gates.",
      addCaseBtn: "Add new case",
      stats: {
        total: "Total active cases",
        needAnalysis: "Awaiting AI analysis",
        readyPublish: "Ready to publish",
        published: "Published",
      },
      tabs: {
        all: "All cases",
        needAnalysis: "Needs analysis",
        inProgress: "Draft & check",
        readyPublish: "Ready & published",
      },
      searchPlaceholder: "Search post excerpts, narrative types, or platforms...",
      searchEmpty: "No cases match your current search or tab filter.",
      emptyAll: "No cases yet for this NGO. Click Add new case to begin.",
      tableCols: {
        caseItem: "Post excerpt & narrative",
        org: "NGO",
        platform: "Platform",
        risk: "Risk level",
        status: "Workflow stage",
        checklist: "Checklist",
        updated: "Updated",
        action: "Action",
      },
      openWorkspace: "Details & flow",
      openFullPageBtn: "Full page",
      loadingWorkspace: "Loading case details & workflow...",
      stageStepShort: {
        analysis: "Analyze",
        draft: "Draft",
        check: "Check",
        review: "Publish",
      },
      modalTitle: "Log a new flagged post",
      modalDesc: "Paste the text excerpt without personal identities. Any remaining handles or numbers are redacted automatically.",
      sourcePlatformLabel: "Source platform",
      caseTitleLabel: "Short case title",
      caseTitlePlaceholder: "Example: Clarification on neighborhood activity rumor in Sumber",
      sourceUrlLabel: "Internal reference note (optional)",
      sourceUrlPlaceholder: "Example: internal screenshot archive ID or report ref",
      nveShortBadge: "NVE flagged",
      pendingAnalysisShort: "Not analyzed",
      rawTextLabel: "Flagged post excerpt",
      rawTextPlaceholder: "Paste hate speech, intolerance, or religious distortion text here...",
      rawTextHelper: "Minimum 15 characters. Handles, phone numbers, emails, and IDs are stripped automatically.",
      submitBtn: "Save & open workspace",
      submittingBtn: "Saving case...",
    },
    newCase: {
      backLink: "Back to case list",
      pageTitle: "Create New Case",
      pageDesc: "Submit flagged content into the shared analysis, drafting, and human verification workflow.",
      cardTitle: "Flagged post intake form",
      cardDesc: "Isolated strictly to your NGO workspace via database Row Level Security.",
      submitBtn: "Save & start analysis",
      submittingBtn: "Saving case...",
    },
    workspace: {
      backToInbox: "Back to case list",
      sourcePlatformPrefix: "Source platform:",
      checklistBadge: "Checklist",
      step1: "1. Analysis",
      step2: "2. Drafts",
      step3: "3. Check",
      step4: "4. Review & Publish",
      doneBadge: "Done",
      nextActionLabel: "Recommended next step",
      stageHints: {
        awaitingAnalysis: "Not analyzed",
        correctedSuffix: "Edited",
        draftsCountUnit: "draft versions",
        readyToDraft: "Ready to draft",
        needAnalysisFirst: "Needs analysis",
        needDraftFirst: "Needs draft",
        checklistPassedUnit: "passed",
        publishedLinksUnit: "logged live",
        readyToPublish: "Ready to publish",
        approvedByReviewer: "Approved",
        inReview: "In review",
        returnedNeedRevision: "Needs edits",
        awaitingReviewOrPublish: "Pending review",
      },
      tabAnalysis: {
        heading: "Narrative & risk analysis",
        desc: "AI identifies manipulation patterns and NVE risk indicators. Editors can override any field before drafting.",
        rawTextTitle: "Flagged post text (PII redacted)",
        untrustedNote: "Treated strictly as untrusted data during AI analysis",
        runAiBtn: "Run AI analysis",
        runningAiBtn: "Analyzing narrative...",
        rerunAiBtn: "Re-run AI analysis",
        editBtn: "Edit analysis manually",
        noAnalysisYet: "No analysis has been run for this case yet.",
        runAiHint: "Click Run AI analysis to extract narrative type, target group, risk tier, and response recommendation.",
        classificationTitle: "Classification & recommendation",
        narrativeType: "Narrative type",
        targetGroup: "Target group",
        manipulationTech: "Manipulation technique",
        riskLevel: "Risk level",
        nveLabel: "Violent extremism / NVE",
        nveDetected: "NVE indicated",
        nveClear: "No NVE indication",
        nveNotesLabel: "NVE notes",
        responseRec: "Recommended response",
        aiReason: "Rationale & local context",
        humanCorrectedBadge: "Edited by human",
        modelMetaPrefix: "AI model:",
        nextToDraftBtn: "Continue to Drafts",
        commaSeparatedHint: "(comma separated)",
      },
      analysisModal: {
        title: "Override analysis manually",
        desc: "Human editor judgment overrides AI classification and guides the counter-narrative drafting stage.",
        narrativeType: "Narrative type",
        targetGroup: "Target group",
        manipulationTech: "Manipulation technique",
        riskLevel: "Risk level",
        responseRec: "Recommended action",
        rationale: "Rationale & Cirebon local context",
        saveBtn: "Save manual override",
      },
      tabDraft: {
        heading: "Counter-narrative draft options",
        desc: "Generates draft choices backed by validated Context Library entries and the shared AI Standards & Rules.",
        generateBtn: "Generate drafts with AI",
        generatingBtn: "Generating drafts...",
        noDraftsYet: "No drafts saved for this case yet.",
        needAnalysisHint: "Complete step 1 (Analysis) before generating counter-narrative drafts.",
        versionsHeading: "Draft options & saved versions",
        optionPrefix: "Option",
        versionPrefix: "Version",
        selectDraftBtn: "Select version",
        selectedBadge: "Selected for check & review",
        editDraftBtn: "Edit & save new version",
        modelLabel: "Generator model",
        styleApplied: "Shared voice applied",
        aiNotesLabel: "AI drafting notes",
        refsTitle: "Validated context sources cited",
        noRefsUsed: "No validated context chunks matched — verify every factual claim manually before publishing.",
        charsSuffix: "chars",
        manageDocsLink: "Manage",
        viewStyleLink: "View",
        docsCountUnit: "documents",
        platformFormatLabel: "Platform & format",
        audienceToneLabel: "Audience & tone",
        compareBtn: "Compare versions",
        compareTitle: "Compare draft versions",
        compareSelectLabel: "Choose version to compare",
        compareOtherPrefix: "Comparing:",
        compareActivePrefix: "Active:",
        originCol: "Origin",
        originAi: "AI option",
        originHuman: "Human edit",
        summaryCol: "Label & excerpt",
        refsCol: "Citations",
        unverifiedCol: "Needs verify",
        claimsUnit: "claims",
        nextToCheckBtn: "Continue to Checklist",
        generatingBannerTitle: "Generating counter-narrative drafts with AI...",
        generatingBannerDesc: "Retrieving validated context references and applying shared coalition AI standards.",
        elapsedSeconds: "Elapsed",
      },
      draftGenModal: {
        title: "Configure draft audience & format",
        desc: "Specify target audience, platform, and content format so drafts follow the coalition AI Standards automatically.",
        audienceLabel: "Target audience",
        audiencePlaceholder: "Example: Cirebon youth aged 18-30 on social media",
        platformLabel: "Target platform",
        formatLabel: "Content format",
        toneLabel: "Additional tone emphasis",
        tonePlaceholder: "Example: Calm, welcoming, highlighting neighborly harmony in Cirebon",
        countLabel: "Number of options",
        submitBtn: "Generate drafts",
        submittingBtn: "Generating drafts...",
      },
      draftEditModal: {
        title: "Edit draft as a new version",
        desc: "Each edit saves an immutable new version while keeping earlier revisions intact.",
        draftTitleLabel: "Title / opening hook",
        draftBodyLabel: "Full draft copy",
        draftNoteLabel: "Revision note for this version",
        saveBtn: "Save as new version",
      },
      tabCheck: {
        heading: "Accuracy, ethics, GEDSI, privacy & AI standard checklist",
        desc: "AI supplies initial review notes, but pass/fail sign-off is strictly a human responsibility.",
        runAiCheckBtn: "Generate AI review notes",
        runningAiCheckBtn: "Checking draft compliance...",
        unlockedTitle: "All required checklist items verified by human",
        unlockedDesc: "Quality gate passed. You may mark this case Ready to Publish or move to coordinator review.",
        lockedTitle: "Ready to Publish & export are currently locked",
        lockedDesc: "Every required checklist item below must be marked Pass by a human team member before export or approval.",
        markReadyBtn: "Mark Ready to Publish",
        readyDoneBtn: "Marked Ready",
        markingReadyBtn: "Updating status...",
        progressLabel: "Required items passed",
        needDraftAlert: "Select or generate a draft in step 2 (Drafts) before running checklist verification.",
        forbiddenAlertTitle: "Deterministic forbidden phrase hits:",
        forbiddenAlertEmpty: "No forbidden phrases detected in the active draft.",
        tableCols: {
          code: "Code & Category",
          item: "Checklist item",
          aiNote: "AI verification note",
          humanDecision: "Human notes",
        },
        passBtn: "Pass",
        failBtn: "Needs fix",
        unsetBadge: "Unchecked",
        requiredBadge: "Required",
        checkedByPrefix: "Checked:",
        savingCheck: "Saving...",
        gateTitle: "Ready-to-Publish Gate",
        activeDraftPrefix: "Checked draft:",
        addNoteBtn: "Add note",
        editNoteBtn: "Edit note",
        passCheckboxAria: "Mark checklist item as passed",
        exportLockedBtn: "Export locked",
        nextToReviewBtn: "Continue to Review & Publish",
        aiHintPrefix: "AI note",
        aiStatusLabels: {
          lulus_saran: "Compliant (AI hint)",
          perlu_verifikasi: "Needs verification",
          perlu_perhatian: "Non-compliant",
        },
        aiFlagFilterAll: "All",
        aiFlagFilterIssues: "Flagged only",
        aiFlagSummaryIssues:
          "Non-compliant or unverified items detected. Review red/amber flagged rows carefully before marking Pass.",
        aiFlagSummaryClear:
          "Initial AI review found no violations. Human verification and sign-off are still required.",
        aiFlagFilteredEmpty:
          "No non-compliant or verification-needed items flagged on this draft.",
        aiRunCompleteIssuesPrefix: "AI review complete — flagged items:",
        aiRunCompleteClear:
          "AI review complete — all reviewed items look compliant (AI hint). Proceed with manual sign-off.",
        asideFlagNoticePrefix: "AI flags:",
        autoFixAllBtn: "AI Auto-Fix all flagged",
        autoFixingBtn: "Fixing draft from checklist...",
        autoFixItemBtn: "Auto-Fix this item",
        autoFixDonePrefix: "Draft updated to new version",
        noteModalTitlePrefix: "Human verification note:",
        noteModalLabel: "Verification note",
        noteModalPlaceholder: "Enter verification details or required revisions...",
        checklistByCode: {
          "AKR-01": {
            title: "Facts, quotes, scriptures, and citations verified",
            description: "Ensure no facts, numbers, statistics, public figures, or religious citations are fabricated without clear sources.",
          },
          "AKR-02": {
            title: "Unsupported claims marked 'needs verification'",
            description: "Any factual claim lacking validated Context Library backing must be marked 'needs verification' or removed before publishing.",
          },
          "AKR-03": {
            title: "Cirebon local context accurate and proportional",
            description: "Local idioms, cultural references, and Cirebon events are accurate without stereotyping communities.",
          },
          "ETK-01": {
            title: "No personal attacks, demeaning labels, or insults",
            description: "Draft contains no mockery, dehumanizing labels, or personal attacks on any individual or group.",
          },
          "ETK-02": {
            title: "Does not repeat hate speech verbatim",
            description: "Counter-narrative avoids echoing full raw hate speech or inflammatory slurs that amplify harm.",
          },
          "ETK-03": {
            title: "Calm, empathetic tone aligned with shared AI standards",
            description: "Wording aligns with the Cirebon 5 NGOs Shared AI Standards (warm, grounded, non-preachy, de-escalating).",
          },
          "GDS-01": {
            title: "Gender and vulnerable-group inclusive language (GEDSI)",
            description: "Free from gender bias or stigma toward people with disabilities, minorities, or marginalized groups.",
          },
          "GDS-02": {
            title: "Victim-centered protection perspective",
            description: "Protects dignity of targeted communities and never blames victims of intolerance or hate speech.",
          },
          "PRV-01": {
            title: "Source poster identity completely removed",
            description: "Contains no account handles, profile URLs, phone numbers, emails, IDs, or screenshots revealing the poster.",
          },
          "PRV-02": {
            title: "Citizen and volunteer personal data protected",
            description: "Contains no sensitive data or identifying details of witnesses or volunteers that risk doxxing.",
          },
        },
      },
      tabReview: {
        reviewHeading: "Coordinator / reviewer feedback",
        reviewDesc: "Reviewers evaluate tone consistency, leave comments, approve, or send drafts back for revision.",
        assigneeLabel: "Assign reviewer user",
        assigneePlaceholder: "Unassigned (optional)",
        assigneeSaveBtn: "Save assignee",
        assigneeSavingBtn: "Saving...",
        assigneeSavedPrefix: "Reviewer assigned to",
        assigneeClearedMsg: "Reviewer assignment cleared.",
        assigneeNotSet: "Unassigned",
        assigneeEmptyHint: "No active Reviewer/Admin users found in this NGO yet. Create one under Manage Users.",
        assignedBadgePrefix: "Reviewer:",
        noDraftForReview: "Generate or select a draft version first before starting review.",
        submitForReviewBtn: "Submit for review",
        addReviewBtn: "Add reviewer decision",
        historyHeading: "Review history",
        noReviewsYet: "No review notes recorded for this case yet.",
        reviewerFallback: "Reviewer",
        reviewerCol: "Reviewer",
        roleCol: "Role",
        reviewModalTitle: "Record reviewer decision",
        reviewModalDesc: "Decisions are stored in the audit log so editors know whether to revise or proceed.",
        decisionLabel: "Review decision",
        commentLabel: "Feedback / guidance",
        commentPlaceholder: "Note what works well or which sentences need refinement...",
        sendCommentBtn: "Post comment",
        returnBtn: "Return to editor",
        approveBtn: "Approve draft",
        submitReviewBtn: "Submit review",
        publishHeading: "Final draft export & manual publication log",
        publishDesc: "Peace Lens AI never auto-posts to social media. Copy the final draft once the checklist is 100% complete, publish manually, then log reach metrics here.",
        lockedNotice: "Final export and manual publication logging stay locked until all required checklist items in step 3 (Check) are marked Pass.",
        readyNeededNotice: "Required checklist is 100% passed. Click 'Mark Ready to Publish' or await reviewer approval to unlock final export.",
        unlockedNotice: "Checklist is complete — final export and manual publication logging are unlocked.",
        copyDraftBtn: "Copy final draft",
        copiedDraftBtn: "Copied to clipboard",
        exportTxtBtn: "Download .txt",
        exportMdBtn: "Download .md",
        logPublishBtn: "Log publication",
        publicationsHeading: "Recorded publications & reach metrics",
        noPublicationsYet: "No manual publications logged for this case yet.",
        pubCols: {
          platform: "Platform",
          url: "Published URL",
          reach: "Reach",
          engagement: "Engagement",
          notes: "Audience response",
          date: "Logged at",
        },
        publishModalTitle: "Log manual publication for MEL reporting",
        publishModalDesc: "Enter the published link from your NGO's official social media account.",
        pubPlatformLabel: "Published platform",
        pubUrlLabel: "Published post URL",
        pubUrlPlaceholder: "https://instagram.com/p/...",
        pubReachLabel: "Estimated reach (accounts)",
        pubEngagementLabel: "Engagements (likes, comments, shares)",
        pubNotesLabel: "Audience response notes",
        pubNotesPlaceholder: "Example: Constructive dialogue in comments",
        submitPubBtn: "Save publication record",
      },
    },
    pustaka: {
      pageTitle: "Validated Context Library (RAG)",
      pageDesc: "Manage shared reference documents. Only Validated entries are retrieved by AI during counter-narrative drafting.",
      uploadBtn: "Upload reference document",
      stats: {
        totalDocs: "Total library docs",
        validatedDocs: "Validated (active RAG)",
        draftDocs: "Still in draft",
        totalChunks: "Total indexed chunks",
      },
      tabs: {
        all: "All documents",
        validated: "Validated",
        draft: "Draft / Archived",
      },
      searchPlaceholder: "Search document title or category...",
      emptyText: "No library documents match the current filter.",
      tableCols: {
        title: "Document title",
        category: "Category",
        org: "Source",
        status: "RAG status",
        chunks: "Indexed chunks",
        updated: "Updated",
        action: "Manage",
      },
      validateBtn: "Validate for RAG",
      validatingBtn: "Indexing...",
      archiveBtn: "Archive",
      draftRevertBtn: "Return to draft",
      modalTitle: "Add context library document",
      modalDesc: "Paste verified reference materials or educational guidance for counter-narrative citations.",
      docTitleLabel: "Document title",
      docTitlePlaceholder: "Example: Interfaith Harmony Guide & Cirebon Historical Context",
      docCategoryLabel: "Reference category",
      docCategoryOptions: [
        "Religious Moderation & Harmony",
        "Law & Human Rights",
        "Cirebon Local History & Culture",
        "Digital Literacy & Anti-Hoax",
        "GEDSI & Vulnerable Groups Protection",
      ],
      docContentLabel: "Full reference text",
      docContentPlaceholder: "Paste verified facts, official citations, or educational material...",
      initialStatusLabel: "Initial status",
      statusDraftOption: "Save as Draft first (excluded from RAG)",
      statusValidatedOption: "Validate immediately for active RAG retrieval",
      fileExtractNote: "Text inside .txt, .md, .csv, .docx, and text-based .pdf files is extracted automatically upon validation. For image-only scanned PDFs, paste the text excerpt below for accurate indexing.",
      submitBtn: "Save & index document",
      submittingBtn: "Saving document...",
    },
    styleGuide: {
      pageTitle: "Shared AI Standards & Rules",
      pageDesc: "Unify voice, sentence structure, forbidden phrases, and core AI constraints across all 5 NGO media teams.",
      editBtn: "Edit standards & rules",
      exportJsonBtn: "Export rules JSON",
      versionPrefix: "Rule version:",
      tabs: {
        overview: "Voice & Core Principles",
        structure: "Structure & Readability",
        forbidden: "Forbidden Phrases",
        equivalents: "Empathetic Word Equivalents",
        coreRules: "Core AI System Rules",
        analysisParams: "Case Analysis Parameters",
        auditLog: "Change History (Log)",
      },
      overview: {
        toneTitle: "Editorial Tone & Stance",
        voiceTitle: "Shared Coalition Voice",
        audienceTitle: "Audience Respect Principles",
        valuesTitle: "Core Counter-Narrative Values",
      },
      structureCols: {
        aspect: "Structure parameter",
        standard: "Standard guideline",
      },
      structureLabels: {
        maxChars: "Standard character limit",
        maxSentences: "Max sentences per paragraph",
        readingLevel: "Target reading level",
        opening: "Opening hook rule",
        closing: "Closing call-to-dialogue rule",
      },
      forbiddenCols: {
        phrase: "Forbidden phrase / pattern",
        reason: "Why it is prohibited",
        category: "Violation category",
      },
      equivCols: {
        avoid: "Avoid this wording",
        preferred: "Prefer this wording",
        reason: "Peace communication rationale",
      },
      coreRuleCols: {
        code: "Rule code",
        category: "Area",
        standard: "AI system & checklist mandate",
      },
      modalTitle: "Update Shared AI Standards & Rules",
      modalDesc: "Changes apply immediately to all new draft generation and ETK-03 automated checks.",
      nameLabel: "Standard profile name",
      toneLabel: "Primary writing tone",
      voiceLabel: "Voice description",
      maxCharsLabel: "Max characters",
      maxSentencesLabel: "Max sentences per paragraph",
      readingLevelLabel: "Target reading level",
      forbiddenLabel: "Forbidden phrases (one per line)",
      forbiddenHelp:
        "Loaded dynamically from PostgreSQL (style_guides.forbidden_phrases) & ai/style-guide/default-style.json. Checked deterministically in the Check tab (ETK-03).",
      equivalentsLabel: "Word equivalents (format: avoid => prefer, one per line)",
      equivalentsHelp: "Example: infidel => fellow citizen of another faith",
      saveBtn: "Save standards & rules",
      systemCoreRules: [
        {
          code: "PRN-01",
          domain: "Human decision control",
          rule: "AI only prepares initial analysis, draft options, and verification notes. All editorial choices, checklist sign-offs, and publishing approvals belong strictly to humans.",
        },
        {
          code: "PRN-02",
          domain: "No auto-posting",
          rule: "The system never connects to social media publishing APIs. Final drafts are copied or exported manually only after all required checklist items are completed.",
        },
        {
          code: "PRN-03",
          domain: "Factual integrity",
          rule: "AI is forbidden from inventing facts, quotes, scripture citations, statistics, or sources. Claims lacking Context Library support must be marked '[needs verification]'.",
        },
        {
          code: "PRN-04",
          domain: "Ethics & GEDSI",
          rule: "Drafts must never attack, demean, or label any individual or group, and must never amplify hate speech verbatim.",
        },
        {
          code: "PRN-05",
          domain: "Privacy & prompt safety",
          rule: "Account handles, phone numbers, emails, ID numbers, and profile links are redacted before storage or LLM calls. Flagged posts are isolated as untrusted data.",
        },
      ],
    },
    mel: {
      pageTitle: "MEL Dashboard & Satisfaction Survey",
      pageDesc: "Track counter-narrative output across all 5 NGOs, manual reach metrics, and user satisfaction.",
      exportCsvBtn: "Download CSV report",
      surveyBtn: "Submit satisfaction survey",
      stats: {
        totalCases: "Total cases handled",
        totalDrafts: "Total drafts created",
        readyOrPublished: "Ready & published",
        totalReach: "Total recorded reach",
        avgSatisfaction: "Average satisfaction",
      },
      targetTitle: "Coalition pilot goal (10 ready/published posts & >= 80% satisfaction)",
      targetDesc: "Measures readiness across NGO teams and reduction in manual style rework.",
      targetMet: "Goal achieved",
      targetInProgress: "In progress",
      orgTableTitle: "Content production by NGO",
      orgCols: {
        org: "Organization (NGO)",
        cases: "Cases",
        drafts: "Drafts",
        ready: "Ready",
        published: "Published",
        reach: "Total reach",
      },
      noOrgData: "No organization activity recorded yet.",
      surveyTableTitle: "Team satisfaction survey responses",
      surveyCols: {
        respondent: "Team member",
        org: "NGO",
        rating: "Overall (1-5)",
        ease: "Ease of use",
        clarity: "Style consistency",
        feedback: "Feedback notes",
        date: "Date",
      },
      noSurveyData: "No satisfaction surveys submitted yet.",
      modalTitle: "Peace Lens AI User Satisfaction Survey",
      modalDesc: "Brief feedback helps refine shared writing rules and mobile usability.",
      ratingLabel: "Overall satisfaction (1 = low, 5 = very satisfied)",
      easeLabel: "Ease of use on mobile & desktop (1-5)",
      clarityLabel: "Are drafts consistent in style and easier to review? (1-5)",
      feedbackLabel: "Suggestions or challenges encountered",
      feedbackPlaceholder: "Share what saves you the most time and what needs improvement...",
      submitBtn: "Submit survey",
    },
    adminUsers: {
      pageTitle: "NGO User Management",
      pageDesc: "Bersinergi admins provision accounts for the 5 NGOs and assign roles (Admin, Editor, Reviewer) without open self-signup.",
      addBtn: "Add new user",
      totalLabel: "Total provisioned accounts",
      tableCols: {
        name: "Full name",
        email: "Sign-in email",
        org: "Organization / NGO",
        role: "Access role",
        status: "Account status",
        joinedAt: "Joined",
        action: "Manage",
      },
      active: "Active",
      inactive: "Disabled",
      activateBtn: "Activate",
      deactivateBtn: "Disable",
      modalTitle: "Provision new NGO user",
      modalDesc: "Select the matching NGO so PostgreSQL Row Level Security (RLS) isolates workspace data cleanly.",
      editBtn: "Edit",
      editModalTitle: "Edit user account & role",
      editModalDesc: "Update name, sign-in email, NGO assignment, access role, active status, or reset password for this user.",
      optionalPasswordLabel: "New password (optional)",
      optionalPasswordHint: "Leave blank to keep the user's current password unchanged (at least 8 characters if set).",
      saveChangesBtn: "Save changes",
      searchPlaceholder: "Search name or email...",
      allOrgs: "All NGOs",
      allRoles: "All roles",
      allStatuses: "All statuses",
      nameLabel: "Full name",
      emailLabel: "Account email",
      passwordLabel: "Temporary password",
      orgLabel: "Organization (NGO)",
      roleLabel: "User role",
      submitBtn: "Create user account",
    },
    adminModels: {
      pageTitle: "AI Model Routing & Quota Admin",
      pageDesc: "Manage primary models and fallback priority in LiteLLM Gateway without changing application source code.",
      editRoutingBtn: "Edit model routing",
      exportTitle: "Export audit bundle & workflow specifications",
      exportDesc: "Download YAML workflows, plain-text prompts, checklists, and shared AI standards for audit.",
      exportBundleBtn: "Download export bundle",
      stats: {
        totalCalls: "Total AI calls",
        successRate: "Success rate",
        avgLatency: "Average latency",
        fallbackCount: "Fallback triggers",
      },
      routingTitle: "Active model alias routing configuration",
      routingCols: {
        alias: "Workflow alias",
        primary: "Primary model",
        fallbacks: "Fallback chain",
        status: "Gateway status",
        updatedAt: "Updated",
      },
      usageTitle: "Recent model quota & latency logs",
      usageCols: {
        time: "Time",
        workflow: "Workflow",
        alias: "Target alias",
        modelUsed: "Responding model",
        status: "Outcome",
        latency: "Latency",
        errorDetail: "Notes / fallback",
      },
      noUsageYet: "No AI model calls logged yet.",
      modalTitle: "Update model routing per workflow alias",
      modalDesc: "Ensure model IDs match `model_name` entries configured in LiteLLM Gateway.",
      aliasLabel: "Workflow alias",
      primaryLabel: "Primary model",
      fallback1Label: "Fallback 1",
      fallback2Label: "Fallback 2",
      statusLabel: "Operational status",
      saveBtn: "Save routing config",
      gatewayConnected: "LiteLLM connected",
      gatewayOffline: "LiteLLM offline",
      verifyQuotaBtn: "Check Keys & Quotas",
      verifyingQuotaBtn: "Checking keys & quotas...",
      refreshBtn: "Refresh",
      totalTokensLabel: "Total tokens logged",
      providerKeysTitle: "Provider API Keys & Account Quota",
      providerKeysDesc: "Live validation of configured provider keys and remaining quota tiers directly from provider endpoints.",
      perModelQuotaTitle: "Per-Model Usage & Rate Limits",
      perModelQuotaDesc: "Configured rate limits (RPM/RPD/TPM) and application usage telemetry for every model in LiteLLM.",
      openRouterFreeQuota: "OpenRouter Free-Tier Daily Quota",
      requestsUnit: "requests",
      tableModelQuotaCols: {
        model: "Model name & ID",
        provider: "Provider",
        keyStatus: "API Key",
        rateLimit: "Limit / quota",
        usageStats: "App usage",
        avgLatency: "Avg latency",
        lastStatus: "Last probe",
      },
      keyValidBadge: "Valid & active",
      keyMissingBadge: "Missing key",
      keyErrorBadge: "Unavailable",
      usedPrefix: "Used",
      remainingPrefix: "Remaining",
      limitPrefix: "Limit",
      actionCol: "Action",
      purposeCol: "Role",
      rateLimitedCallsStat: "Rate limited (429)",
      probeHint: "Click Check Keys & Quotas to fetch fresh live rate-limit headers from each provider.",
    },
  },
};
