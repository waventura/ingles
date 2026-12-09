/**
 * ============================================================================
 * SINCRONIZADOR AUTOMÁTICO: GOOGLE CLASSROOM -> GEMINI AI -> GITHUB -> VERCEL
 * ============================================================================
 *
 * INSTRUCCIONES RÁPIDAS:
 * 1. Ve a https://script.google.com y crea un proyecto nuevo.
 * 2. Copia este archivo en Code.gs.
 * 3. En el menú izquierdo "Servicios (+)", agrega:
 *      - Google Classroom API (v1)
 *      - Drive API (v3)
 * 4. En Configuración del proyecto (⚙️) -> Propiedades de secuencia de comandos,
 *    agrega estas propiedades:
 *      - GITHUB_TOKEN   : Tu Personal Access Token de GitHub (permiso Contents: Read & Write)
 *      - GITHUB_OWNER   : waventura
 *      - GITHUB_REPO    : ingles
 *      - GITHUB_BRANCH  : main
 *      - COURSE_ID      : (Ejecuta primero `listarMisCursos` para ver el ID de tu clase)
 *      - GEMINI_API_KEY : (Opcional, gratis en https://aistudio.google.com/apikey)
 * 5. Ejecuta `sincronizarClassroom` una vez para probar.
 * 6. Ejecuta `configurarTriggerAutomatico` para que se sincronice cada hora solo.
 */

const DATA_FILE_PATH = 'data/classroom.json';
const GEMINI_MODEL = 'gemini-2.5-flash';
const MAX_ITEMS_PER_TYPE = 30;
const MAX_NEW_AI_ITEMS_PER_RUN = 5; // Evita timeouts en la primera sincronización

/**
 * 1) Ejecuta esta función primero para ver el ID de tus clases en Google Classroom.
 */
function listarMisCursos() {
  const res = Classroom.Courses.list({ courseStates: ['ACTIVE'] });
  const courses = res.courses || [];
  if (courses.length === 0) {
    Logger.log('No se encontraron cursos activos en tu cuenta.');
    return;
  }
  Logger.log('=== TUS CURSOS ACTIVOS EN GOOGLE CLASSROOM ===');
  courses.forEach(c => {
    Logger.log(`ID: ${c.id}  |  Nombre: ${c.name}  |  Sección: ${c.section || '-'}`);
  });
}

/**
 * 2) Ejecuta esta función una sola vez para activar la sincronización automática cada hora.
 */
function configurarTriggerAutomatico() {
  const triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(t => {
    if (t.getHandlerFunction() === 'sincronizarClassroom') {
      ScriptApp.deleteTrigger(t);
    }
  });
  ScriptApp.newTrigger('sincronizarClassroom')
    .timeBased()
    .everyHours(1)
    .create();
  Logger.log('✅ Trigger configurado: sincronizarClassroom se ejecutará cada 1 hora.');
}

/**
 * 3) Función principal: lee Classroom, procesa novedades con Gemini y actualiza GitHub.
 */
function sincronizarClassroom() {
  const props = PropertiesService.getScriptProperties();
  const cfg = {
    githubToken: props.getProperty('GITHUB_TOKEN'),
    githubOwner: props.getProperty('GITHUB_OWNER') || 'waventura',
    githubRepo: props.getProperty('GITHUB_REPO') || 'ingles',
    githubBranch: props.getProperty('GITHUB_BRANCH') || 'main',
    courseId: props.getProperty('COURSE_ID'),
    geminiApiKey: props.getProperty('GEMINI_API_KEY') || ''
  };

  if (!cfg.githubToken || !cfg.courseId) {
    throw new Error('Faltan propiedades obligatorias: GITHUB_TOKEN y/o COURSE_ID en Propiedades del Script.');
  }

  // 1. Obtener estado actual desde GitHub (para no reprocesar con IA lo ya procesado)
  const existingFile = fetchGitHubFile_(cfg, DATA_FILE_PATH);
  const existingData = existingFile.content || {
    lastSync: null,
    courseName: '',
    courseId: cfg.courseId,
    items: [],
    generatedFlashcards: [],
    generatedQuiz: [],
    generatedQuestions: [],
    generatedFillBlanks: [],
    generatedMistakes: [],
    generatedChallenges: []
  };

  const existingById = {};
  (existingData.items || []).forEach(it => {
    if (it.id && !String(it.id).startsWith('demo-')) {
      existingById[it.id] = it;
    }
  });

  // 2. Consultar Google Classroom
  const course = Classroom.Courses.get(cfg.courseId);
  const rawItems = collectClassroomItems_(cfg.courseId);
  Logger.log(`Curso: ${course.name} | Elementos encontrados: ${rawItems.length}`);

  // 3. Combinar con lo existente y procesar nuevos elementos con Gemini
  let aiProcessedCount = 0;
  let hasChanges = existingData.courseId !== cfg.courseId || existingData.courseName !== course.name;

  // Mapas para conservar contenido generado por sourceId
  const flashcardsBySource = groupBySourceId_(existingData.generatedFlashcards || []);
  const quizBySource = groupBySourceId_(existingData.generatedQuiz || []);
  const questionsBySource = groupBySourceId_(existingData.generatedQuestions || []);
  const fillBlanksBySource = groupBySourceId_(existingData.generatedFillBlanks || []);
  const mistakesBySource = groupBySourceId_(existingData.generatedMistakes || []);
  const challengesBySource = groupBySourceId_(existingData.generatedChallenges || []);

  const finalItems = rawItems.map(item => {
    const prev = existingById[item.id];
    const unchanged = prev && prev.updateTime === item.updateTime && (prev.aiSummary || !cfg.geminiApiKey);

    if (unchanged) {
      return prev;
    }

    hasChanges = true;
    const enriched = Object.assign({}, item);

    if (cfg.geminiApiKey && aiProcessedCount < MAX_NEW_AI_ITEMS_PER_RUN) {
      try {
        const extraText = extractMaterialsText_(item.materials || []);
        const aiResult = generateStudyContentWithGemini_(cfg.geminiApiKey, item, extraText);
        if (aiResult) {
          if (aiResult.aiSummary) enriched.aiSummary = aiResult.aiSummary;

          flashcardsBySource[item.id] = (aiResult.flashcards || []).map(fc => ({
            sourceId: item.id,
            cat: fc.cat || '📚 Classroom',
            en: fc.en || '',
            es: fc.es || '',
            pron: fc.pron || '',
            ex: fc.ex || ''
          })).filter(fc => fc.en && fc.es);

          quizBySource[item.id] = (aiResult.quiz || []).map(q => ({
            sourceId: item.id,
            level: 'Classroom',
            q: q.q || '',
            opts: Array.isArray(q.opts) ? q.opts.slice(0, 4) : [],
            ans: typeof q.ans === 'number' ? q.ans : 0,
            exp: q.exp || ''
          })).filter(q => q.q && q.opts.length >= 2);

          questionsBySource[item.id] = (aiResult.speakingQuestions || []).map(sq => ({
            sourceId: item.id,
            sourceTitle: item.title,
            tense: sq.tense || 'Classroom',
            q: sq.q || '',
            qEs: sq.qEs || '',
            formula: sq.formula || '',
            keywords: Array.isArray(sq.keywords) ? sq.keywords : [],
            tip: sq.tip || '',
            ansEn: sq.ansEn || '',
            ansEs: sq.ansEs || ''
          })).filter(sq => sq.q && sq.ansEn);

          fillBlanksBySource[item.id] = (aiResult.fillBlanks || []).map(fb => ({
            sourceId: item.id,
            level: 'Classroom',
            topic: fb.topic || (aiResult.aiSummary && aiResult.aiSummary.topic) || item.title,
            sentence: fb.sentence || '',
            answer: fb.answer || '',
            options: Array.isArray(fb.options) ? fb.options.slice(0, 4) : [],
            hint: fb.hint || '',
            exp: fb.exp || ''
          })).filter(fb => fb.sentence && fb.answer && fb.options.length >= 2);

          mistakesBySource[item.id] = ((aiResult.aiSummary && aiResult.aiSummary.commonMistakes) || []).map(m => ({
            sourceId: item.id,
            level: 'Classroom',
            topic: (aiResult.aiSummary && aiResult.aiSummary.topic) || item.title,
            wrong: m.wrong || '',
            right: m.right || '',
            why: m.why || ''
          })).filter(m => m.wrong && m.right);

          const mc = aiResult.aiSummary && aiResult.aiSummary.miniChallenge;
          challengesBySource[item.id] = mc && mc.promptEs && mc.answerEn ? [{
            sourceId: item.id,
            level: 'Classroom',
            topic: (aiResult.aiSummary && aiResult.aiSummary.topic) || item.title,
            promptEs: mc.promptEs,
            hintEn: mc.hintEn || '',
            answerEn: mc.answerEn
          }] : [];

          aiProcessedCount++;
          Logger.log(`🤖 Procesado con Gemini: ${item.title}`);
        }
      } catch (err) {
        Logger.log(`⚠️ Error con Gemini en "${item.title}": ${err.message}`);
      }
    }

    return enriched;
  });

  // Detectar si se eliminó algún elemento del Classroom
  const currentIds = new Set(finalItems.map(i => i.id));
  if (Object.keys(existingById).some(id => !currentIds.has(id))) {
    hasChanges = true;
  }

  // Si todavía existía el demo-welcome, reemplazarlo
  if ((existingData.items || []).some(it => String(it.id).startsWith('demo-'))) {
    hasChanges = true;
  }

  if (!hasChanges) {
    Logger.log('✨ Sin cambios nuevos en Classroom. No se requiere commit en GitHub.');
    return;
  }

  // Reconstruir arrays globales manteniendo solo los IDs activos
  const allFlashcards = [];
  const allQuiz = [];
  const allQuestions = [];
  const allFillBlanks = [];
  const allMistakes = [];
  const allChallenges = [];
  finalItems.forEach(it => {
    if (flashcardsBySource[it.id]) allFlashcards.push(...flashcardsBySource[it.id]);
    if (quizBySource[it.id]) allQuiz.push(...quizBySource[it.id]);
    if (questionsBySource[it.id]) allQuestions.push(...questionsBySource[it.id]);
    if (fillBlanksBySource[it.id]) allFillBlanks.push(...fillBlanksBySource[it.id]);
    if (mistakesBySource[it.id]) allMistakes.push(...mistakesBySource[it.id]);
    if (challengesBySource[it.id]) allChallenges.push(...challengesBySource[it.id]);
  });

  const payload = {
    lastSync: new Date().toISOString(),
    courseName: course.name || 'Mi Curso de Inglés',
    courseId: cfg.courseId,
    items: finalItems,
    generatedFlashcards: allFlashcards,
    generatedQuiz: allQuiz,
    generatedQuestions: allQuestions,
    generatedFillBlanks: allFillBlanks,
    generatedMistakes: allMistakes,
    generatedChallenges: allChallenges
  };

  // 4. Subir a GitHub (esto dispara automáticamente el deploy en Vercel)
  const commitMsg = `chore(classroom): sync ${finalItems.length} items (${aiProcessedCount} nuevos con IA)`;
  commitGitHubFile_(cfg, DATA_FILE_PATH, JSON.stringify(payload, null, 2), existingFile.sha, commitMsg);
  Logger.log(`🚀 Actualizado ${DATA_FILE_PATH} en GitHub. Vercel desplegará en unos segundos.`);
}

/**
 * Recolecta anuncios, tareas y materiales del curso ordenados del más reciente al más antiguo.
 */
function collectClassroomItems_(courseId) {
  const items = [];

  // A) Tareas (CourseWork)
  try {
    const cwRes = Classroom.Courses.CourseWork.list(courseId, { pageSize: MAX_ITEMS_PER_TYPE });
    (cwRes.courseWork || []).forEach(cw => {
      items.push({
        id: 'cw-' + cw.id,
        type: 'assignment',
        title: cw.title || 'Tarea sin título',
        description: cw.description || '',
        createdAt: cw.creationTime || cw.updateTime || new Date().toISOString(),
        updateTime: cw.updateTime || cw.creationTime || '',
        dueDate: formatDueDate_(cw.dueDate, cw.dueTime),
        alternateLink: cw.alternateLink || '',
        materials: normalizeMaterials_(cw.materials || [])
      });
    });
  } catch (e) {
    Logger.log('Aviso CourseWork: ' + e.message);
  }

  // B) Materiales (CourseWorkMaterials)
  try {
    const matRes = Classroom.Courses.CourseWorkMaterials.list(courseId, { pageSize: MAX_ITEMS_PER_TYPE });
    (matRes.courseWorkMaterial || []).forEach(m => {
      items.push({
        id: 'mat-' + m.id,
        type: 'material',
        title: m.title || 'Material de clase',
        description: m.description || '',
        createdAt: m.creationTime || m.updateTime || new Date().toISOString(),
        updateTime: m.updateTime || m.creationTime || '',
        dueDate: null,
        alternateLink: m.alternateLink || '',
        materials: normalizeMaterials_(m.materials || [])
      });
    });
  } catch (e) {
    Logger.log('Aviso CourseWorkMaterials: ' + e.message);
  }

  // C) Anuncios (Announcements)
  try {
    const annRes = Classroom.Courses.Announcements.list(courseId, { pageSize: MAX_ITEMS_PER_TYPE });
    (annRes.announcements || []).forEach(a => {
      const firstLine = (a.text || 'Anuncio de clase').split('\n')[0].trim();
      const shortTitle = firstLine.length > 70 ? firstLine.slice(0, 67) + '...' : firstLine;
      items.push({
        id: 'ann-' + a.id,
        type: 'announcement',
        title: shortTitle || 'Anuncio de clase',
        description: a.text || '',
        createdAt: a.creationTime || a.updateTime || new Date().toISOString(),
        updateTime: a.updateTime || a.creationTime || '',
        dueDate: null,
        alternateLink: a.alternateLink || '',
        materials: normalizeMaterials_(a.materials || [])
      });
    });
  } catch (e) {
    Logger.log('Aviso Announcements: ' + e.message);
  }

  // Ordenar por fecha de creación descendente
  items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return items;
}

function normalizeMaterials_(materials) {
  return materials.map(m => {
    if (m.driveFile && m.driveFile.driveFile) {
      const f = m.driveFile.driveFile;
      return {
        kind: 'drive',
        id: f.id || '',
        title: f.title || 'Archivo de Drive',
        url: f.alternateLink || ''
      };
    }
    if (m.youtubeVideo) {
      return {
        kind: 'youtube',
        id: m.youtubeVideo.id || '',
        title: m.youtubeVideo.title || 'Video de YouTube',
        url: m.youtubeVideo.alternateLink || ''
      };
    }
    if (m.link) {
      return {
        kind: 'link',
        id: '',
        title: m.link.title || m.link.url || 'Enlace',
        url: m.link.url || ''
      };
    }
    if (m.form) {
      return {
        kind: 'form',
        id: '',
        title: m.form.title || 'Formulario de Google',
        url: m.form.formUrl || ''
      };
    }
    return null;
  }).filter(Boolean);
}

function formatDueDate_(dueDate, dueTime) {
  if (!dueDate || !dueDate.year) return null;
  const y = dueDate.year;
  const m = String(dueDate.month || 1).padStart(2, '0');
  const d = String(dueDate.day || 1).padStart(2, '0');
  const hh = dueTime && dueTime.hours != null ? String(dueTime.hours).padStart(2, '0') : '23';
  const mm = dueTime && dueTime.minutes != null ? String(dueTime.minutes).padStart(2, '0') : '59';
  return `${y}-${m}-${d}T${hh}:${mm}:00Z`;
}

/**
 * Extrae texto legible de Google Docs y Google Slides adjuntos (límite seguro de caracteres).
 */
function extractMaterialsText_(materials) {
  const chunks = [];
  materials.slice(0, 3).forEach(mat => {
    if (mat.kind !== 'drive' || !mat.id) return;
    try {
      const file = DriveApp.getFileById(mat.id);
      const mime = file.getMimeType();
      if (mime === MimeType.GOOGLE_DOCS) {
        const text = DocumentApp.openById(mat.id).getBody().getText();
        if (text) chunks.push(`[Doc: ${mat.title}]\n${text.slice(0, 4000)}`);
      } else if (mime === MimeType.GOOGLE_SLIDES) {
        const pres = SlidesApp.openById(mat.id);
        const slideTexts = [];
        pres.getSlides().forEach(s => {
          s.getShapes().forEach(sh => {
            try {
              const t = sh.getText().asString().trim();
              if (t) slideTexts.push(t);
            } catch (_) {}
          });
        });
        if (slideTexts.length) {
          chunks.push(`[Slides: ${mat.title}]\n${slideTexts.join('\n').slice(0, 4000)}`);
        }
      } else if (mime === MimeType.PLAIN_TEXT) {
        const text = file.getBlob().getDataAsString();
        if (text) chunks.push(`[Texto: ${mat.title}]\n${text.slice(0, 3000)}`);
      }
    } catch (e) {
      Logger.log(`No se pudo leer archivo "${mat.title}": ${e.message}`);
    }
  });
  return chunks.join('\n\n').slice(0, 8000);
}

/**
 * Usa Gemini API para transformar una publicación de Classroom en material de estudio interactivo.
 */
function generateStudyContentWithGemini_(apiKey, item, extraText) {
  const prompt = [
    'Eres un profesor de inglés para estudiantes hispanohablantes de nivel B1/B2.',
    'Analiza el siguiente contenido publicado en Google Classroom y genera material completo de estudio Y REFUERZO para que el estudiante domine el tema.',
    'Devuelve EXCLUSIVAMENTE un objeto JSON válido con esta estructura exacta:',
    '{',
    '  "aiSummary": {',
    '    "level": "B1" o "B2",',
    '    "topic": "Nombre corto del tema (máx 5 palabras)",',
    '    "summaryEs": "Resumen claro y práctico en español de qué trata esta publicación y qué aprender (2-3 oraciones)",',
    '    "grammarRule": "Explicación clara de la regla o estructura clave en español con fórmula (ej. Afirm: Sujeto + verbo... / Neg: ...). Si es vocabulario, explica cuándo y cómo usarlo.",',
    '    "keyPoints": ["Punto clave 1 en español con ejemplo en inglés", "Punto clave 2", "Punto clave 3"],',
    '    "commonMistakes": [',
    '      { "wrong": "Oración incorrecta típica de hispanohablantes", "right": "Oración correcta en inglés", "why": "Explicación breve en español" }',
    '    ],',
    '    "examples": [',
    '      { "en": "Oración de ejemplo natural en inglés", "es": "Traducción clara al español" }',
    '    ],',
    '    "miniChallenge": {',
    '      "promptEs": "Reto activo: Di en inglés: \\"<oración práctica en español>\\"",',
    '      "hintEn": "Pista corta con palabras clave en inglés",',
    '      "answerEn": "Respuesta correcta en inglés"',
    '    },',
    '    "practiceSentenceEn": "Una oración modelo útil en inglés para practicar pronunciación relacionada con el tema"',
    '  },',
    '  "flashcards": [',
    '    { "cat": "Classroom: <tema corto>", "en": "Word or phrase", "es": "Traducción al español", "pron": "/pronunciación aproximada/", "ex": "Short example sentence in English." }',
    '  ],',
    '  "quiz": [',
    '    { "q": "Pregunta de opción múltiple en español sobre gramática o vocabulario del tema", "opts": ["Opción A", "Opción B", "Opción C"], "ans": 0, "exp": "Explicación corta en español de por qué es correcta" }',
    '  ],',
    '  "fillBlanks": [',
    '    { "topic": "<tema corto>", "sentence": "Oración en inglés con ___ donde falta la palabra clave.", "answer": "palabra exacta", "options": ["palabra exacta", "distractor 1", "distractor 2"], "hint": "Pista corta en español", "exp": "Explicación corta en español" }',
    '  ],',
    '  "speakingQuestions": [',
    '    { "tense": "Tiempo verbal o tema", "q": "Pregunta en inglés si el post incluye práctica oral o tarea", "qEs": "Traducción al español", "formula": "Estructura fácil para responder", "keywords": ["word1", "word2", "word3"], "tip": "Consejo práctico", "ansEn": "Respuesta modelo en inglés (3-5 oraciones)", "ansEs": "Traducción al español" }',
    '  ]',
    '}',
    'Reglas:',
    '- Si el contenido es académico (gramática, vocabulario, lectura, tarea), genera: 2-5 flashcards, 1-3 preguntas de quiz, 2-3 ejercicios fillBlanks, 1-2 commonMistakes, 2-3 examples y 1 miniChallenge.',
    '- Si es solo un aviso administrativo (ej. cambio de horario), deja flashcards, quiz, fillBlanks, commonMistakes, examples y speakingQuestions como arrays vacíos [] y miniChallenge en null.',
    '- En fillBlanks, asegúrate de que "answer" coincida exactamente con una de las opciones en "options".',
    '- Asegúrate de que "ans" en quiz sea el índice numérico (0, 1 o 2) de la respuesta correcta.',
    '- No menciones nombres de academias o instituciones (como "EduCourse") en las preguntas, resúmenes o ejemplos generados.',
    '',
    '=== PUBLICACIÓN DE CLASSROOM ===',
    `Tipo: ${item.type}`,
    `Título: ${item.title}`,
    `Descripción:\n${item.description || '(sin descripción)'}`,
    extraText ? `\n=== CONTENIDO DE ARCHIVOS ADJUNTOS ===\n${extraText}` : ''
  ].join('\n');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const body = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.3
    }
  };

  const resp = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(body),
    muteHttpExceptions: true
  });

  const code = resp.getResponseCode();
  if (code !== 200) {
    throw new Error(`Gemini HTTP ${code}: ${resp.getContentText().slice(0, 300)}`);
  }

  const json = JSON.parse(resp.getContentText());
  const text = json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts && json.candidates[0].content.parts[0].text;
  if (!text) return null;
  return JSON.parse(text);
}

/**
 * Lee un archivo de GitHub (contenido JSON + sha actual).
 */
function fetchGitHubFile_(cfg, path) {
  const url = `https://api.github.com/repos/${cfg.githubOwner}/${cfg.githubRepo}/contents/${path}?ref=${cfg.githubBranch}`;
  const resp = UrlFetchApp.fetch(url, {
    method: 'get',
    headers: {
      Authorization: 'Bearer ' + cfg.githubToken,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'Ingles-Classroom-Sync'
    },
    muteHttpExceptions: true
  });

  if (resp.getResponseCode() === 404) {
    return { sha: null, content: null };
  }
  if (resp.getResponseCode() !== 200) {
    throw new Error(`GitHub GET error ${resp.getResponseCode()}: ${resp.getContentText()}`);
  }

  const data = JSON.parse(resp.getContentText());
  const decoded = Utilities.newBlob(Utilities.base64Decode(data.content.replace(/\n/g, ''))).getDataAsString('UTF-8');
  return {
    sha: data.sha,
    content: JSON.parse(decoded)
  };
}

/**
 * Crea o actualiza un archivo en GitHub via Contents API.
 */
function commitGitHubFile_(cfg, path, contentString, sha, message) {
  const url = `https://api.github.com/repos/${cfg.githubOwner}/${cfg.githubRepo}/contents/${path}`;
  const payload = {
    message: message,
    content: Utilities.base64Encode(Utilities.newBlob(contentString, 'application/json').getBytes()),
    branch: cfg.githubBranch
  };
  if (sha) payload.sha = sha;

  const resp = UrlFetchApp.fetch(url, {
    method: 'put',
    contentType: 'application/json',
    headers: {
      Authorization: 'Bearer ' + cfg.githubToken,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'Ingles-Classroom-Sync'
    },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });

  const code = resp.getResponseCode();
  if (code !== 200 && code !== 201) {
    throw new Error(`GitHub PUT error ${code}: ${resp.getContentText()}`);
  }
}

function groupBySourceId_(arr) {
  const map = {};
  arr.forEach(item => {
    if (!item || !item.sourceId) return;
    if (!map[item.sourceId]) map[item.sourceId] = [];
    map[item.sourceId].push(item);
  });
  return map;
}
