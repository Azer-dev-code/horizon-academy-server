import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router, type Request, type Response } from 'express';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { requireAuth, verifyToken } from './auth.js';
import { execute, getSetting, queryAll, queryOne } from './db.js';
import { DATA_ROOT } from './storage.js';

export const languageRouter = Router();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TTS_DISK_CACHE_DIR = path.join(DATA_ROOT, 'tts-cache');
try {
  fs.mkdirSync(TTS_DISK_CACHE_DIR, { recursive: true });
} catch {
  // ignore
}

// Studio-grade Natural Neural Human Voices (Ava & Andrew Multilingual = flagship lifelike human narrators)
const NEURAL_VOICES: Record<string, { primary: string; alt: string }> = {
  en: { primary: 'en-US-AvaMultilingualNeural', alt: 'en-US-AndrewMultilingualNeural' },
  ja: { primary: 'ja-JP-NanamiNeural', alt: 'ja-JP-KeitaNeural' },
  zh: { primary: 'zh-CN-XiaoxiaoNeural', alt: 'zh-CN-YunxiNeural' },
  ko: { primary: 'ko-KR-SunHiNeural', alt: 'ko-KR-InJoonNeural' },
  fa: { primary: 'fa-IR-DilaraNeural', alt: 'fa-IR-FaridNeural' },
  ar: { primary: 'ar-SA-ZariyahNeural', alt: 'ar-SA-HamedNeural' },
  ru: { primary: 'ru-RU-SvetlanaNeural', alt: 'ru-RU-DmitryNeural' },
  es: { primary: 'es-ES-ElviraNeural', alt: 'es-ES-AlvaroNeural' },
  de: { primary: 'de-DE-KatjaNeural', alt: 'de-DE-ConradNeural' },
  fr: { primary: 'fr-FR-DeniseNeural', alt: 'fr-FR-HenriNeural' },
  ur: { primary: 'ur-PK-UzmaNeural', alt: 'ur-PK-AsadNeural' },
  tr: { primary: 'tr-TR-EmelNeural', alt: 'tr-TR-AhmetNeural' },
};

function sanitizeForNeuralSsml(input: string): string {
  return input
    .replace(/&/g, ' and ')
    .replace(/[<>]/g, ' ')
    .replace(/[“”"]/g, '')
    .replace(/[‘’]/g, "'")
    .replace(/[—–]/g, ', ')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ttsCache = new Map<string, Buffer>();

async function callAcademyAiJson(
  prompt: string,
  temperature = 0.4,
  maxTokens = 900,
): Promise<string> {
  const aiProvider = (getSetting('ai_provider') || 'gemini').toLowerCase();
  const aiApiKey = (getSetting('ai_api_key') || '').trim();
  const aiModel =
    (getSetting('ai_model') || '').trim() ||
    (aiProvider === 'openai' ? 'gpt-4o-mini' : 'gemini-3.5-flash-lite');

  if (!aiApiKey) return '';
  try {
    let raw = '';
    if (aiProvider === 'openai') {
      const r = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiApiKey}` },
        body: JSON.stringify({
          model: aiModel,
          messages: [{ role: 'user', content: prompt }],
          temperature,
          max_tokens: maxTokens,
          response_format: { type: 'json_object' },
        }),
      });
      if (r.ok) {
        const d = (await r.json()) as { choices?: Array<{ message?: { content?: string } }> };
        raw = d.choices?.[0]?.message?.content || '';
      }
    } else {
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(aiModel)}:generateContent?key=${encodeURIComponent(aiApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              temperature,
              maxOutputTokens: maxTokens,
              responseMimeType: 'application/json',
            },
          }),
        },
      );
      if (r.ok) {
        const d = (await r.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        raw = d.candidates?.[0]?.content?.parts?.[0]?.text || '';
      }
    }
    const stripped = raw
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const objMatch = stripped.match(/\{[\s\S]*\}/);
    return objMatch ? objMatch[0] : stripped;
  } catch {
    return '';
  }
}

interface LangDef {
  code: string;
  name: string;
  nativeName: string;
  speechLang: string;
  rtl?: boolean;
  sampleConv: Array<{
    native: string;
    romanized: string;
    english: string;
    photoQuery: string;
    tip: string;
  }>;
  sampleAcad: Array<{
    native: string;
    romanized: string;
    english: string;
    photoQuery: string;
    tip: string;
  }>;
}

const LANGUAGES_CATALOG: Record<string, LangDef> = {
  en: {
    code: 'en',
    name: 'English',
    nativeName: 'English',
    speechLang: 'en-US',
    sampleConv: [
      { native: 'Could I have a cup of coffee, please?', romanized: 'kud aɪ hæv ə kʌp əv ˈkɒfi pliːz', english: 'Polite café order', photoQuery: 'Coffee', tip: 'Using "Could I have..." sounds polite and natural in daily English.' },
      { native: 'How has your week been going?', romanized: 'haʊ hæz jʊər wiːk biːn ˈɡəʊɪŋ', english: 'Friendly conversation opener', photoQuery: 'Conversation', tip: 'Present Perfect Continuous asks about recent ongoing experiences.' },
      { native: 'I am looking forward to meeting you.', romanized: 'aɪ æm ˈlʊkɪŋ ˈfɔːwəd tuː ˈmiːtɪŋ juː', english: 'Expressing warm anticipation', photoQuery: 'Handshake', tip: 'Always follow "look forward to" with a verb-ing (gerund).' },
    ],
    sampleAcad: [
      { native: 'The empirical evidence strongly supports this hypothesis.', romanized: 'ði ɪmˈpɪrɪkəl ˈɛvɪdəns ˈstrɒŋli səˈpɔːts ðɪs haɪˈpɒθəsɪs', english: 'Presenting research support', photoQuery: 'Library', tip: '"Empirical evidence" refers to data gathered through observation or experiment.' },
      { native: 'Nevertheless, several methodological limitations warrant further investigation.', romanized: 'ˌnɛvəðəˈlɛs ˈsɛvrəl ˌmɛθədəˈlɒdʒɪkəl ˌlɪmɪˈteɪʃənz', english: 'Acknowledging study limits formally', photoQuery: 'University', tip: '"Nevertheless" is a high-register academic contrast connector.' },
      { native: 'In conclusion, sustainable policy requires interdisciplinary collaboration.', romanized: 'ɪn kənˈkluːʒən səˈsteɪnəbəl ˈpɒlɪsi', english: 'Formal academic summary statement', photoQuery: 'Science', tip: 'Use precise nominal phrases in academic conclusions.' },
    ],
  },
  ja: {
    code: 'ja',
    name: 'Japanese',
    nativeName: '日本語',
    speechLang: 'ja-JP',
    sampleConv: [
      { native: 'おはようございます。お元気ですか？', romanized: 'Ohayō gozaimasu. O-genki desu ka?', english: 'Good morning. How are you?', photoQuery: 'Tokyo', tip: 'Add "gozaimasu" to make greetings polite with teachers and new friends.' },
      { native: 'コーヒーを一つお願いします。', romanized: 'Kōhī o hitotsu onegaishimasu.', english: 'One coffee, please.', photoQuery: 'Coffee', tip: '"Onegaishimasu" is the golden polite phrase for ordering anything.' },
      { native: '駅はどこですか？', romanized: 'Eki wa doko desu ka?', english: 'Where is the train station?', photoQuery: 'Train station', tip: 'Place "wa" after the topic and "doko desu ka" to ask where it is.' },
    ],
    sampleAcad: [
      { native: 'この研究の目的は言語習得を分析することです。', romanized: 'Kono kenkyū no mokuteki wa gengo shūtoku o bunseki suru koto desu.', english: 'The purpose of this research is to analyze language acquisition.', photoQuery: 'University', tip: '"Kenkyū no mokuteki" (purpose of research) opens Japanese academic papers.' },
      { native: 'したがって、さらなる調査が必要です。', romanized: 'Shitagatte, saranaru chōsa ga hitsuyō desu.', english: 'Therefore, further investigation is necessary.', photoQuery: 'Library', tip: '"Shitagatte" is the formal academic equivalent of "therefore".' },
      { native: 'データによると、顕著な改善が見られました。', romanized: 'Dēta ni yoru to, kencho na kaizen ga miraremashita.', english: 'According to the data, remarkable improvement was observed.', photoQuery: 'Statistics', tip: '"Ni yoru to" cites a source or dataset formally.' },
    ],
  },
  zh: {
    code: 'zh',
    name: 'Chinese',
    nativeName: '中文',
    speechLang: 'zh-CN',
    sampleConv: [
      { native: '你好！很高兴认识你。', romanized: 'Nǐ hǎo! Hěn gāoxìng rènshi nǐ.', english: 'Hello! Very happy to meet you.', photoQuery: 'Beijing', tip: 'Use "hěn" (very) before adjectives like "gāoxìng" (happy) for natural flow.' },
      { native: '请问，这杯茶多少钱？', romanized: 'Qǐngwèn, zhè bēi chá duōshao qián?', english: 'Excuse me, how much is this cup of tea?', photoQuery: 'Tea', tip: '"Qǐngwèn" politely gets attention before asking any question.' },
      { native: '今天天气真不错！', romanized: 'Jīntiān tiānqì zhēn bùcuò!', english: 'The weather today is really nice!', photoQuery: 'Sunshine', tip: '"Bùcuò" literally means "not bad" and naturally means "pretty good".' },
    ],
    sampleAcad: [
      { native: '本研究探讨了人工智能对教育的影响。', romanized: 'Běn yánjiū tàntǎo le réngōng zhìnéng duì jiàoyù de yǐngxiǎng.', english: 'This study explores the impact of artificial intelligence on education.', photoQuery: 'Library', tip: '"Běn yánjiū" (this study) is standard formal Chinese academic style.' },
      { native: '综上所述，该方法具有显著优势。', romanized: 'Zōngshàng suǒshù, gāi fāngfǎ jùyǒu xiǎnzhù yōushì.', english: 'In summary, this method has significant advantages.', photoQuery: 'University', tip: '"Zōngshàng suǒshù" is a classic 4-character academic conclusion idiom.' },
      { native: '实验结果证实了我们的假设。', romanized: 'Shíyàn jiéguǒ zhèngshí le wǒmen de jiǎshè.', english: 'The experimental results confirmed our hypothesis.', photoQuery: 'Laboratory', tip: '"Zhèngshí" (confirm/verify) pairs naturally with "jiǎshè" (hypothesis).' },
    ],
  },
  ko: {
    code: 'ko',
    name: 'Korean',
    nativeName: '한국어',
    speechLang: 'ko-KR',
    sampleConv: [
      { native: '안녕하세요! 만나서 반갑습니다.', romanized: 'Annyeonghaseyo! Mannaseo bangapseumnida.', english: 'Hello! Nice to meet you.', photoQuery: 'Seoul', tip: 'The "-seumnida" ending shows warm respect to new people.' },
      { native: '물 한 잔 주세요.', romanized: 'Mul han jan juseyo.', english: 'Please give me a glass of water.', photoQuery: 'Water', tip: '"Juseyo" politely means "please give me".' },
      { native: '오늘 기분이 아주 좋아요!', romanized: 'Oneul gibuni aju joayo!', english: 'I feel really good today!', photoQuery: 'Smile', tip: '"Gibun" means mood/feeling, paired with the subject marker "-i".' },
    ],
    sampleAcad: [
      { native: '이 논문의 목적은 학습 효율을 높이는 것입니다.', romanized: 'I nonmun-ui mokjeogeun hakseup hyoyureul nopineun geosimnida.', english: 'The purpose of this paper is to increase learning efficiency.', photoQuery: 'University', tip: '"Nonmun" means academic thesis or research paper.' },
      { native: '따라서 추가적인 분석이 필요합니다.', romanized: 'Ttaraseo chugajeogin bunseogi piryohamnida.', english: 'Therefore, additional analysis is required.', photoQuery: 'Analytics', tip: '"Ttaraseo" cleanly links cause and academic conclusion.' },
      { native: '통계 자료는 명확한 상관관계를 보여줍니다.', romanized: 'Tonggye jaryoneun myeonghwakhan sanggwangwangyereul boyeojumnida.', english: 'Statistical data shows a clear correlation.', photoQuery: 'Statistics', tip: '"Sanggwangwangye" is the formal term for correlation.' },
    ],
  },
  fa: {
    code: 'fa',
    name: 'Persian',
    nativeName: 'فارسی',
    speechLang: 'fa-IR',
    rtl: true,
    sampleConv: [
      { native: 'سلام! حال شما چطور است؟', romanized: 'Salām! Hāl-e shomā chetor ast?', english: 'Hello! How are you?', photoQuery: 'Isfahan', tip: 'Using "shomā" (you, polite) is warm and respectful in Persian.' },
      { native: 'لطفاً یک فنجان چای بدهید.', romanized: 'Lotfan yek fenjān chāy bedahid.', english: 'Please give me a cup of tea.', photoQuery: 'Tea', tip: '"Lotfan" means please and softens any request.' },
      { native: 'از آشنایی با شما خیلی خوشحالم.', romanized: 'Az āshnāyi bā shomā kheyli khoshhālam.', english: 'I am very glad to meet you.', photoQuery: 'Handshake', tip: '"Kheyli khoshhālam" expresses sincere warmth.' },
    ],
    sampleAcad: [
      { native: 'هدف این پژوهش بررسی روش‌های نوین آموزش است.', romanized: 'Hadaf-e in pazhuhesh barresi-ye ravesh-hā-ye novin-e āmuzesh ast.', english: 'The aim of this research is to examine modern teaching methods.', photoQuery: 'Library', tip: '"Pazhuhesh" is the formal academic word for research.' },
      { native: 'نتایج نشان می‌دهد که تمرین مداوم مؤثر است.', romanized: 'Natāyej neshān midahad ke tamrin-e modāvem moasser ast.', english: 'The results indicate that consistent practice is effective.', photoQuery: 'University', tip: '"Neshān midahad ke" introduces academic findings cleanly.' },
      { native: 'در نتیجه، همکاری علمی ضروری است.', romanized: 'Dar natijeh, hamkāri-ye elmi zaruri ast.', english: 'Consequently, scholarly collaboration is essential.', photoQuery: 'Science', tip: '"Dar natijeh" is the formal transition for "consequently".' },
    ],
  },
  ar: {
    code: 'ar',
    name: 'Arabic',
    nativeName: 'العربية',
    speechLang: 'ar-SA',
    rtl: true,
    sampleConv: [
      { native: 'مرحباً! كيف حالك اليوم؟', romanized: 'Marḥaban! Kayfa ḥāluka al-yawm?', english: 'Hello! How are you today?', photoQuery: 'Coffee', tip: '"Marḥaban" is universally understood across the Arabic-speaking world.' },
      { native: 'أريد كوباً من القهوة، من فضلك.', romanized: 'Urīdu kūban min al-qahwah, min faḍlik.', english: 'I would like a cup of coffee, please.', photoQuery: 'Arabic coffee', tip: '"Min faḍlik" means "please" and shows courtesy.' },
      { native: 'شكراً جزيلاً على مساعدتك.', romanized: 'Shukran jazīlan ʿalā musāʿadatik.', english: 'Thank you very much for your help.', photoQuery: 'Handshake', tip: '"Shukran jazīlan" expresses deep appreciation.' },
    ],
    sampleAcad: [
      { native: 'تهدف هذه الدراسة إلى تحليل أثر التعليم الرقمي.', romanized: 'Tahdifu hādhihi al-dirāsah ilā taḥlīl athar al-taʿlīm al-raqamī.', english: 'This study aims to analyze the impact of digital education.', photoQuery: 'Library', tip: 'Modern Standard Arabic (Fuṣḥā) is used in all academic writing.' },
      { native: 'تُشير البيانات إلى تحسن ملحوظ في الأداء.', romanized: 'Tushīru al-bayānāt ilā taḥassun malḥūẓ fī al-adāʾ.', english: 'The data indicates a notable improvement in performance.', photoQuery: 'Statistics', tip: '"Al-bayānāt" means data; "malḥūẓ" means notable/significant.' },
      { native: 'ختاماً، يتطلب التقدم العلمي بحثاً مستمراً.', romanized: 'Khitāman, yataṭallabu al-taqaddum al-ʿilmī baḥthan mustamirran.', english: 'In conclusion, scientific progress requires continuous research.', photoQuery: 'University', tip: '"Khitāman" is an elegant formal conclusion marker.' },
    ],
  },
  ru: {
    code: 'ru',
    name: 'Russian',
    nativeName: 'Русский',
    speechLang: 'ru-RU',
    sampleConv: [
      { native: 'Здравствуйте! Как ваши дела?', romanized: 'Zdravstvuyte! Kak vashi dela?', english: 'Hello! How are you?', photoQuery: 'Moscow', tip: '"Zdravstvuyte" is the polite greeting for adults and teachers.' },
      { native: 'Можно мне чашку чая, пожалуйста?', romanized: 'Mozhno mne chashku chaya, pozhaluysta?', english: 'May I have a cup of tea, please?', photoQuery: 'Tea', tip: '"Mozhno mne..." is the natural polite way to ask for something.' },
      { native: 'Очень приятно познакомиться!', romanized: 'Ochen priyatno poznakomitsya!', english: 'Very pleased to meet you!', photoQuery: 'Handshake', tip: 'Used immediately after exchanging names.' },
    ],
    sampleAcad: [
      { native: 'Цель данного исследования — изучить влияние среды.', romanized: 'Tsel dannogo issledovaniya — izuchit vliyaniye sredy.', english: 'The goal of this study is to examine environmental influence.', photoQuery: 'University', tip: 'Russian uses a dash (—) in place of "is" in formal definitions.' },
      { native: 'Таким образом, гипотеза была подтверждена.', romanized: 'Takim obrazom, gipoteza byla podtverzhdena.', english: 'Thus, the hypothesis was confirmed.', photoQuery: 'Science', tip: '"Takim obrazom" is the standard academic connector for "thus".' },
      { native: 'Результаты анализа демонстрируют устойчивый рост.', romanized: 'Rezultaty analiza demonstriruyut ustoychivyy rost.', english: 'The analysis results demonstrate steady growth.', photoQuery: 'Statistics', tip: '"Demonstriruyut" elevates your academic register.' },
    ],
  },
  es: {
    code: 'es',
    name: 'Spanish',
    nativeName: 'Español',
    speechLang: 'es-ES',
    sampleConv: [
      { native: '¡Hola! ¿Cómo te va hoy?', romanized: 'OH-lah! KOH-moh teh vah oy?', english: 'Hi! How is it going for you today?', photoQuery: 'Madrid', tip: '"¿Cómo te va?" sounds warmer and more natural than textbook phrasing.' },
      { native: '¿Me podría traer un café, por favor?', romanized: 'Meh poh-DREE-ah trah-EHR oon kah-FEH, por fah-VOR?', english: 'Could you bring me a coffee, please?', photoQuery: 'Coffee', tip: 'Conditional "podría" makes requests very polite.' },
      { native: '¡Mucho gusto en conocerte!', romanized: 'MOO-choh GOOS-toh ehn koh-noh-SEHR-teh!', english: 'Great pleasure meeting you!', photoQuery: 'Handshake', tip: 'Works in both Spain and Latin America.' },
    ],
    sampleAcad: [
      { native: 'El presente estudio analiza el desarrollo lingüístico.', romanized: 'Ehl preh-SEHN-teh ehs-TOO-dyoh ah-nah-LEE-sah...', english: 'The present study analyzes linguistic development.', photoQuery: 'Library', tip: '"El presente estudio" is classic Spanish academic prose.' },
      { native: 'Sin embargo, los hallazgos requieren mayor verificación.', romanized: 'Seen ehm-BAR-goh, lohs ah-YAHS-gohs...', english: 'However, the findings require further verification.', photoQuery: 'University', tip: '"Hallazgos" is the exact scholarly term for research findings.' },
      { native: 'En conclusión, la evidencia respalda esta teoría.', romanized: 'Ehn kohn-kloo-SYOHN, lah eh-vee-DEHN-syah...', english: 'In conclusion, the evidence supports this theory.', photoQuery: 'Science', tip: '"Respalda" (backs/supports) sounds natural in academic Spanish.' },
    ],
  },
  de: {
    code: 'de',
    name: 'German',
    nativeName: 'Deutsch',
    speechLang: 'de-DE',
    sampleConv: [
      { native: 'Guten Morgen! Wie geht es Ihnen?', romanized: 'GOO-ten MOR-gen! Vee gayt ess EE-nen?', english: 'Good morning! How are you?', photoQuery: 'Berlin', tip: '"Ihnen" is the polite formal form in German.' },
      { native: 'Ich hätte gern einen Kaffee, bitte.', romanized: 'Ikh HET-teh gehrn EYE-nen KAF-feh, BIT-teh.', english: 'I would like a coffee, please.', photoQuery: 'Coffee', tip: '"Ich hätte gern..." is much more polite than "Ich will".' },
      { native: 'Es freut mich sehr, Sie kennenzulernen.', romanized: 'Ess froyt mikh zehr, zee KEN-nen-tsoo-lehr-nen.', english: 'I am very pleased to meet you.', photoQuery: 'Handshake', tip: 'Note how the infinitive "kennenzulernen" goes to the end.' },
    ],
    sampleAcad: [
      { native: 'Diese Studie untersucht die Auswirkungen der Digitalisierung.', romanized: 'DEE-zeh SHTOO-dyeh oon-ter-ZOOKHT...', english: 'This study investigates the effects of digitalization.', photoQuery: 'University', tip: 'All German nouns are capitalized!' },
      { native: 'Darüber hinaus zeigen die Daten einen klaren Trend.', romanized: 'dah-RUE-ber hee-NOWS TSY-gen dee DAH-ten...', english: 'Furthermore, the data shows a clear trend.', photoQuery: 'Statistics', tip: '"Darüber hinaus" is a polished academic transition for "furthermore".' },
      { native: 'Zusammenfassend lässt sich feststellen, dass Fortschritte erzielt wurden.', romanized: 'tsoo-ZAM-men-fas-send lest zikh FEST-shtel-len...', english: 'In summary, it can be stated that progress was achieved.', photoQuery: 'Library', tip: '"Lässt sich feststellen" is quintessential German academic style.' },
    ],
  },
  fr: {
    code: 'fr',
    name: 'French',
    nativeName: 'Français',
    speechLang: 'fr-FR',
    sampleConv: [
      { native: 'Bonjour ! Comment allez-vous aujourd’hui ?', romanized: 'Bohn-ZHOOR! Koh-mahn tah-lay VOO oh-zhoor-DWEE?', english: 'Hello! How are you today?', photoQuery: 'Paris', tip: 'Always open with "Bonjour" before asking anything in French.' },
      { native: 'Je voudrais un café, s’il vous plaît.', romanized: 'Zhuh voo-DREH uhn kah-FAY, seel voo PLEH.', english: 'I would like a coffee, please.', photoQuery: 'Coffee', tip: '"Je voudrais" (conditional) is the polite way to order.' },
      { native: 'Enchanté de faire votre connaissance.', romanized: 'Ahn-shahn-TAY duh fehr voh-truh koh-neh-SAHNS.', english: 'Delighted to make your acquaintance.', photoQuery: 'Handshake', tip: 'Elegant and warm when meeting someone new.' },
    ],
    sampleAcad: [
      { native: 'Cette recherche examine l’évolution des méthodes pédagogiques.', romanized: 'Set ruh-SHERSH eg-zah-MEEN...', english: 'This research examines the evolution of pedagogical methods.', photoQuery: 'Library', tip: 'French academic writing favors precise nominalizations.' },
      { native: 'Néanmoins, certaines limites méthodologiques demeurent.', romanized: 'Nay-ahn-MWAN, sehr-TEN lee-MEET...', english: 'Nevertheless, certain methodological limitations remain.', photoQuery: 'University', tip: '"Néanmoins" is a high-register equivalent of "nevertheless".' },
      { native: 'En conclusion, les résultats confirment notre hypothèse.', romanized: 'Ahn kohn-kloo-ZYOHN, lay ray-zool-TAH...', english: 'In conclusion, the results confirm our hypothesis.', photoQuery: 'Science', tip: 'Clear, direct, and scholarly.' },
    ],
  },
  ur: {
    code: 'ur',
    name: 'Urdu',
    nativeName: 'اردو',
    speechLang: 'ur-PK',
    rtl: true,
    sampleConv: [
      { native: 'السلام علیکم! آپ کیسے ہیں؟', romanized: 'Assalām-o-Alaikum! Āp kaise hain?', english: 'Peace be upon you! How are you?', photoQuery: 'Lahore', tip: '"Āp" is the respectful, polite form of "you" in Urdu.' },
      { native: 'براہِ کرم ایک کپ چائے دیجیے۔', romanized: 'Barāh-e-karam ek kap chāye dījiye.', english: 'Please give me a cup of tea.', photoQuery: 'Tea', tip: '"Dījiye" is the polite imperative form for "please give".' },
      { native: 'آپ سے مل کر بہت خوشی ہوئی۔', romanized: 'Āp se mil kar bohat khushi hui.', english: 'Very happy to meet you.', photoQuery: 'Handshake', tip: 'A warm, courteous closing after introductions.' },
    ],
    sampleAcad: [
      { native: 'اس تحقیق کا مقصد جدید تعلیمی طریقوں کا جائزہ لینا ہے۔', romanized: 'Is tahqīq kā maqsad jadīd taʿlīmī tarīqon kā jāʾizah lenā hai.', english: 'The aim of this research is to review modern educational methods.', photoQuery: 'Library', tip: '"Tahqīq" is the formal scholarly word for research.' },
      { native: 'نتائج سے واضح ہوتا ہے کہ مستقل مشق کامیابی دلاتی ہے۔', romanized: 'Natāʾij se wāzih hotā hai ke mustaqil mashq kāmyābī dilātī hai.', english: 'The results make clear that consistent practice brings success.', photoQuery: 'University', tip: '"Wāzih hotā hai" introduces formal evidence.' },
      { native: 'خلاصہ یہ ہے کہ علمی تعاون بے حد ضروری ہے۔', romanized: 'Khulāsah yeh hai ke ʿilmī taʿāwun behad zarūrī hai.', english: 'In summary, academic cooperation is essential.', photoQuery: 'Science', tip: '"Khulāsah" means formal summary/conclusion.' },
    ],
  },
  tr: {
    code: 'tr',
    name: 'Turkish',
    nativeName: 'Türkçe',
    speechLang: 'tr-TR',
    sampleConv: [
      { native: 'Merhaba! Bugün nasılsınız?', romanized: 'Mehr-hah-BAH! Boo-GUEN nah-suhl-suh-nuhz?', english: 'Hello! How are you today?', photoQuery: 'Istanbul', tip: 'The "-sınız" ending makes "How are you?" polite and respectful.' },
      { native: 'Bir fincan kahve alabilir miyim, lütfen?', romanized: 'Beer feen-JAHN kah-VEH ah-lah-bee-LEER mee-yeem, luet-FEN?', english: 'May I have a cup of coffee, please?', photoQuery: 'Turkish coffee', tip: '"Alabilir miyim" politely asks "May I take/have?".' },
      { native: 'Tanıştığımıza çok memnun oldum!', romanized: 'Tah-nuhsh-tuh-uh-muh-ZAH chok mem-NOON ohl-DOOM!', english: 'Very pleased to meet you!', photoQuery: 'Handshake', tip: 'Turkish builds meaning by adding harmonious suffixes.' },
    ],
    sampleAcad: [
      { native: 'Bu çalışma, dil öğreniminde teknolojinin rolünü incelemektedir.', romanized: 'Boo chah-luhsh-MAH, deel oe-reh-nee-meen-DEH...', english: 'This study examines the role of technology in language learning.', photoQuery: 'University', tip: 'The "-mektedir" suffix is the hallmark of formal Turkish academic writing.' },
      { native: 'Dolayısıyla, daha kapsamlı araştırmalar gerekmektedir.', romanized: 'Doh-lah-yuh-suy-LAH, dah-HAH kahp-sahm-LUH...', english: 'Therefore, more comprehensive research is required.', photoQuery: 'Library', tip: '"Dolayısıyla" is the formal academic word for "therefore".' },
      { native: 'Sonuç olarak, veriler hipotezimizi desteklemektedir.', romanized: 'Soh-NOOCH oh-lah-RAHK, veh-ree-LEHR...', english: 'In conclusion, the data supports our hypothesis.', photoQuery: 'Science', tip: '"Sonuç olarak" cleanly signals your final conclusion.' },
    ],
  },
};

const UNIT_THEMES: Record<string, string[]> = {
  conversational: [
    'Warm Greetings & First Impressions',
    'Café, Food & Daily Ordering',
    'Travel, Directions & City Life',
    'Making Friends & Telling Stories',
    'Confident Real-World Fluency',
  ],
  academic: [
    'Academic Foundations & Key Terms',
    'Research & Analytical Reading',
    'Formal Essay & Argument Structure',
    'Presentations & Scholarly Speaking',
    'Critical Mastery & Peer Review',
  ],
};

async function fetchWikiPhoto(query: string): Promise<string> {
  if (!query.trim()) return '';
  try {
    const r = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query.trim())}`,
      { headers: { 'User-Agent': 'HorizonAcademyHub/1.0' } },
    );
    if (!r.ok) return '';
    const d = (await r.json()) as { thumbnail?: { source?: string }; originalimage?: { source?: string } };
    return d.thumbnail?.source || d.originalimage?.source || '';
  } catch {
    return '';
  }
}

languageRouter.get('/language-lab/progress', requireAuth, (req: Request, res: Response) => {
  const userId = req.user!.id;
  const rows = queryAll<Record<string, unknown>>(
    'SELECT * FROM language_progress WHERE user_id = ? ORDER BY xp DESC',
    [userId],
  );
  const history = queryAll<Record<string, unknown>>(
    'SELECT * FROM language_lesson_history WHERE user_id = ? ORDER BY id DESC LIMIT 20',
    [userId],
  );
  const totalXp = rows.reduce((sum, r) => sum + Number(r.xp || 0), 0);
  const totalLessons = rows.reduce((sum, r) => sum + Number(r.lessons_completed || 0), 0);
  const bestStreak = rows.reduce((max, r) => Math.max(max, Number(r.streak_days || 0)), 0);

  res.json({
    summary: { totalXp, totalLessons, bestStreak },
    progress: rows,
    history,
  });
});

languageRouter.post('/language-lab/generate-lesson', requireAuth, async (req: Request, res: Response) => {
  const langCode = String(req.body?.languageCode || 'en').toLowerCase();
  const track = req.body?.track === 'academic' ? 'academic' : 'conversational';
  const skill = String(req.body?.skill || 'vocabulary').toLowerCase();
  const cefrLevel = String(req.body?.cefrLevel || 'A1').toUpperCase();
  const unit = Math.max(1, Math.min(5, Number(req.body?.unit || 1)));

  const lang = LANGUAGES_CATALOG[langCode] || LANGUAGES_CATALOG.en;
  const unitTitle = (UNIT_THEMES[track] || UNIT_THEMES.conversational)[unit - 1] || 'Unit 1';

  interface LessonExercise {
    type: 'flashcard' | 'quiz' | 'builder' | 'listening' | 'speaking' | 'writing';
    prompt: string;
    nativeText: string;
    romanized: string;
    englishMeaning: string;
    options?: string[];
    correctAnswer: string;
    wordTiles?: string[];
    tip: string;
    photoQuery?: string;
    imageUrl?: string;
  }

  let exercises: LessonExercise[] = [];

  // 1. Try generating a fresh, rich, tailored lesson via the Academy's configured AI (Gemini / OpenAI)
  const aiProvider = (getSetting('ai_provider') || 'gemini').toLowerCase();
  const aiApiKey = (getSetting('ai_api_key') || '').trim();
  const aiModel =
    (getSetting('ai_model') || '').trim() ||
    (aiProvider === 'openai' ? 'gpt-4o-mini' : 'gemini-3.5-flash-lite');

  if (aiApiKey) {
    const aiPrompt = `Create a structured interactive ${lang.name} (${lang.nativeName}) language lesson for:
- CEFR Proficiency Level: ${cefrLevel} (strictly match vocabulary, grammar complexity, and sentence length to ${cefrLevel})
- Track: ${track.toUpperCase()} (${track === 'academic' ? 'formal scholarly, research, essay, and university style' : 'everyday natural conversation, real-life speech'})
- Skill Focus: ${skill.toUpperCase()}
- Unit ${unit}: ${unitTitle}

Return ONLY a valid JSON array (no markdown fences) of 4 exercises in this exact order:
1) {"type":"flashcard","prompt":"Learn this key expression","nativeText":"...","romanized":"...","englishMeaning":"...","correctAnswer":"...","tip":"...","photoQuery":"single English noun for Wikipedia photo"}
2) {"type":"quiz","prompt":"Choose the exact meaning","nativeText":"...","romanized":"...","englishMeaning":"...","options":["...","...","...","..."],"correctAnswer":"exact matching option","tip":"...","photoQuery":"single English noun"}
3) {"type":"${skill === 'speaking' ? 'speaking' : skill === 'listening' ? 'listening' : 'builder'}","prompt":"...","nativeText":"...","romanized":"...","englishMeaning":"...","wordTiles":["word1","word2","..."],"correctAnswer":"...","tip":"...","photoQuery":"single English noun"}
4) {"type":"${skill === 'writing' ? 'writing' : skill === 'speaking' ? 'speaking' : 'listening'}","prompt":"...","nativeText":"...","romanized":"...","englishMeaning":"...","options":["...","...","..."],"correctAnswer":"...","tip":"..."}`;

    try {
      let raw = '';
      if (aiProvider === 'openai') {
        const r = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiApiKey}` },
          body: JSON.stringify({
            model: aiModel,
            messages: [{ role: 'user', content: aiPrompt }],
            temperature: 0.4,
          }),
        });
        if (r.ok) {
          const d = (await r.json()) as { choices?: Array<{ message?: { content?: string } }> };
          raw = d.choices?.[0]?.message?.content || '';
        }
      } else {
        const r = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(aiModel)}:generateContent?key=${encodeURIComponent(aiApiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: aiPrompt }] }],
              generationConfig: { temperature: 0.4 },
            }),
          },
        );
        if (r.ok) {
          const d = (await r.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          raw = d.candidates?.[0]?.content?.parts?.[0]?.text || '';
        }
      }
      const cleaned = raw
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```$/i, '')
        .trim();
      if (cleaned.startsWith('[')) {
        const parsed = JSON.parse(cleaned) as LessonExercise[];
        if (Array.isArray(parsed) && parsed.length >= 3) {
          exercises = parsed.slice(0, 5);
        }
      }
    } catch {
      // fall back smoothly to curated 12-language library below
    }
  }

  // 2. Rich curated 12-language fallback (guarantees instant, smooth lessons for ALL 12 languages even without AI key!)
  if (exercises.length === 0) {
    const samples = track === 'academic' ? lang.sampleAcad : lang.sampleConv;
    const s0 = samples[0];
    const s1 = samples[1] || samples[0];
    const s2 = samples[2] || samples[0];

    const tiles = s1.english.split(/\s+/).filter(Boolean);
    exercises = [
      {
        type: 'flashcard',
        prompt: `${track === 'academic' ? 'Academic' : 'Conversational'} ${skill.toUpperCase()} · Tap 🔊 to listen & master`,
        nativeText: s0.native,
        romanized: s0.romanized,
        englishMeaning: s0.english,
        correctAnswer: s0.english,
        tip: s0.tip,
        photoQuery: s0.photoQuery,
      },
      {
        type: 'quiz',
        prompt: `What is the exact meaning of this ${lang.name} expression?`,
        nativeText: s1.native,
        romanized: s1.romanized,
        englishMeaning: s1.english,
        options: [
          s1.english,
          s0.english,
          s2.english,
          track === 'academic' ? 'Informal everyday farewell' : 'Formal conference introduction',
        ],
        correctAnswer: s1.english,
        tip: s1.tip,
        photoQuery: s1.photoQuery,
      },
      {
        type: skill === 'speaking' ? 'speaking' : skill === 'listening' ? 'listening' : 'builder',
        prompt:
          skill === 'speaking'
            ? `Listen to the native voice, then speak this ${lang.name} phrase aloud:`
            : skill === 'listening'
              ? 'Listen carefully (try Normal 1.0× or Slow 0.7×) and pick what you heard:'
              : 'Tap the tiles in order to match the meaning:',
        nativeText: s2.native,
        romanized: s2.romanized,
        englishMeaning: s2.english,
        options: [s2.english, s0.english, s1.english],
        wordTiles: [...tiles].sort(() => Math.random() - 0.5),
        correctAnswer: skill === 'builder' || skill === 'grammar' || skill === 'vocabulary' || skill === 'reading' ? s1.english : s2.english,
        tip: s2.tip,
        photoQuery: s2.photoQuery,
      },
      {
        type: skill === 'writing' ? 'writing' : 'speaking',
        prompt:
          skill === 'writing'
            ? `Write a ${track} sentence in ${lang.name} expressing: "${s0.english}"`
            : `Speaking Challenge: Read this ${lang.name} sentence aloud with clear pronunciation:`,
        nativeText: s0.native,
        romanized: s0.romanized,
        englishMeaning: s0.english,
        correctAnswer: s0.native,
        tip: s0.tip,
        photoQuery: s0.photoQuery,
      },
    ];
  }

  // Enrich first 2 exercises with live Wikipedia photos in parallel
  await Promise.all(
    exercises.slice(0, 3).map(async (ex) => {
      if (ex.photoQuery && !ex.imageUrl) {
        ex.imageUrl = await fetchWikiPhoto(ex.photoQuery);
      }
    }),
  );

  res.json({
    lesson: {
      languageCode: lang.code,
      languageName: lang.name,
      nativeName: lang.nativeName,
      speechLang: lang.speechLang,
      rtl: Boolean(lang.rtl),
      track,
      skill,
      cefrLevel,
      unit,
      unitTitle,
      exercises,
    },
  });
});

// Studio-grade Natural Human Neural Voice TTS (MP3 stream + permanent disk cache)
languageRouter.post('/language-lab/tts', requireAuth, async (req: Request, res: Response) => {
  const rawText = String(req.body?.text || '').trim().slice(0, 2600);
  const text = sanitizeForNeuralSsml(rawText);
  const langCode = String(req.body?.languageCode || 'en').toLowerCase();
  const voiceGender = req.body?.voice === 'male' ? 'alt' : 'primary';
  const rateNum = Number(req.body?.rate ?? 1.0);
  const ratePct = Math.max(-35, Math.min(35, Math.round((rateNum - 1.0) * 100)));
  const rateStr = `${ratePct >= 0 ? '+' : ''}${ratePct}%`;

  if (!text) {
    res.status(400).json({ error: 'Text is required for speech synthesis.' });
    return;
  }

  const voicePair = NEURAL_VOICES[langCode] || NEURAL_VOICES.en;
  const voiceName = voicePair[voiceGender];
  const cacheKey = `${voiceName}|${rateStr}|${text}`;
  const cached = ttsCache.get(cacheKey);
  if (cached) {
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.send(cached);
    return;
  }

  const hash = crypto.createHash('sha1').update(cacheKey).digest('hex');
  const diskPath = path.join(TTS_DISK_CACHE_DIR, `${hash}.mp3`);
  if (fs.existsSync(diskPath)) {
    try {
      const diskBuf = fs.readFileSync(diskPath);
      if (diskBuf.length > 200) {
        ttsCache.set(cacheKey, diskBuf);
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Cache-Control', 'private, max-age=86400');
        res.send(diskBuf);
        return;
      }
    } catch {
      // regenerate
    }
  }

  const saveAndSend = (buf: Buffer) => {
    if (ttsCache.size > 150) {
      const oldest = ttsCache.keys().next().value;
      if (oldest) ttsCache.delete(oldest);
    }
    ttsCache.set(cacheKey, buf);
    try {
      fs.writeFileSync(diskPath, buf);
    } catch {
      // ignore disk write errors
    }
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.send(buf);
  };

  // 1. Try OpenAI Neural TTS if an OpenAI API key is configured
  const aiProvider = (getSetting('ai_provider') || '').toLowerCase();
  const aiApiKey = (getSetting('ai_api_key') || '').trim();
  if (aiProvider === 'openai' && aiApiKey) {
    try {
      const r = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${aiApiKey}`,
        },
        body: JSON.stringify({
          model: 'tts-1',
          voice: voiceGender === 'alt' ? 'onyx' : 'nova',
          input: text,
          speed: Math.max(0.65, Math.min(1.35, rateNum)),
        }),
      });
      if (r.ok) {
        const buf = Buffer.from(await r.arrayBuffer());
        if (buf.length > 500) {
          saveAndSend(buf);
          return;
        }
      }
    } catch {
      // fall through seamlessly to Edge Neural Voices
    }
  }

  // 2. Microsoft Edge Studio Neural Human Voices (XML-sanitized + automatic retry for 100% reliability)
  const synthesizeEdge = async (voiceToUse: string): Promise<Buffer> => {
    let tts: MsEdgeTTS | null = null;
    try {
      tts = new MsEdgeTTS();
      await tts.setMetadata(voiceToUse, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
      const { audioStream } = tts.toStream(text, { rate: rateStr });
      const chunks: Buffer[] = [];
      for await (const chunk of audioStream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      return Buffer.concat(chunks);
    } finally {
      try {
        tts?.close();
      } catch {
        // ignore
      }
    }
  };

  try {
    let buf = await synthesizeEdge(voiceName);
    if (buf.length < 100 && langCode === 'en') {
      buf = await synthesizeEdge(voiceGender === 'alt' ? 'en-US-GuyNeural' : 'en-US-JennyNeural');
    }
    if (buf.length < 100) {
      res.status(502).json({ error: 'Neural voice returned empty audio.' });
      return;
    }
    saveAndSend(buf);
  } catch {
    // 1 clean retry with JennyNeural / GuyNeural fallback before failing
    try {
      const retryVoice =
        langCode === 'en'
          ? voiceGender === 'alt'
            ? 'en-US-GuyNeural'
            : 'en-US-JennyNeural'
          : voiceName;
      const buf = await synthesizeEdge(retryVoice);
      if (buf.length >= 100) {
        saveAndSend(buf);
        return;
      }
    } catch {
      // fall through
    }
    res.status(502).json({ error: 'Unable to generate neural voice audio right now.' });
  }
});

// Live HTTP Chunk-Streaming Neural Human Voice (starts playing in ~150ms on first chunk!)
languageRouter.get('/language-lab/tts-stream', async (req: Request, res: Response) => {
  const token = String(req.query.token || '').trim();
  if (!token || !verifyToken(token)) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const rawText = String(req.query.text || '').trim().slice(0, 2600);
  const text = sanitizeForNeuralSsml(rawText);
  const langCode = String(req.query.lang || 'en').toLowerCase();
  const voiceGender = req.query.voice === 'male' ? 'alt' : 'primary';
  const rateNum = Number(req.query.rate ?? 1.0);
  const ratePct = Math.max(-35, Math.min(35, Math.round((rateNum - 1.0) * 100)));
  const rateStr = `${ratePct >= 0 ? '+' : ''}${ratePct}%`;

  if (!text) {
    res.status(400).end();
    return;
  }

  const voicePair = NEURAL_VOICES[langCode] || NEURAL_VOICES.en;
  const voiceName = voicePair[voiceGender];
  const cacheKey = `${voiceName}|${rateStr}|${text}`;

  // 1. Instant RAM cache hit (<2ms!)
  const cached = ttsCache.get(cacheKey);
  if (cached) {
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Length', String(cached.length));
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.send(cached);
    return;
  }

  // 2. Instant Disk MP3 cache hit (<5ms!)
  const hash = crypto.createHash('sha1').update(cacheKey).digest('hex');
  const diskPath = path.join(TTS_DISK_CACHE_DIR, `${hash}.mp3`);
  if (fs.existsSync(diskPath)) {
    try {
      const diskBuf = fs.readFileSync(diskPath);
      if (diskBuf.length > 200) {
        ttsCache.set(cacheKey, diskBuf);
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Content-Length', String(diskBuf.length));
        res.setHeader('Cache-Control', 'private, max-age=86400');
        res.send(diskBuf);
        return;
      }
    } catch {
      // fall through to live stream
    }
  }

  // 3. Live Chunk-by-Chunk Neural MP3 Stream (browser plays on the very first chunk!)
  let tts: MsEdgeTTS | null = null;
  let headersSent = false;
  const chunks: Buffer[] = [];
  try {
    tts = new MsEdgeTTS();
    await tts.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text, { rate: rateStr });

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Transfer-Encoding', 'chunked');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    headersSent = true;

    for await (const chunk of audioStream) {
      if (res.writableEnded) break;
      const b = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      chunks.push(b);
      res.write(b);
    }
    res.end();

    const full = Buffer.concat(chunks);
    if (full.length > 200) {
      if (ttsCache.size > 150) {
        const oldest = ttsCache.keys().next().value;
        if (oldest) ttsCache.delete(oldest);
      }
      ttsCache.set(cacheKey, full);
      try {
        fs.writeFileSync(diskPath, full);
      } catch {
        // ignore
      }
    }
  } catch {
    if (!headersSent) {
      res.status(502).end();
    } else if (!res.writableEnded) {
      res.end();
    }
  } finally {
    try {
      tts?.close();
    } catch {
      // ignore
    }
  }
});

// Dedicated Skill Studio Pack (Vocabulary / Grammar / Listening / Reading / Writing / Speaking)
languageRouter.post('/language-lab/skill-pack', requireAuth, async (req: Request, res: Response) => {
  const langCode = String(req.body?.languageCode || 'en').toLowerCase();
  const cefrLevel = String(req.body?.cefrLevel || 'A1').toUpperCase();
  const track = req.body?.track === 'academic' ? 'academic' : 'conversational';
  const skill = String(req.body?.skill || 'vocabulary').toLowerCase();
  const lang = LANGUAGES_CATALOG[langCode] || LANGUAGES_CATALOG.en;
  const samples = track === 'academic' ? lang.sampleAcad : lang.sampleConv;
  const s0 = samples[0];
  const s1 = samples[1] || samples[0];
  const s2 = samples[2] || samples[0];

  if (skill === 'vocabulary') {
    const prompt = `Create a ${lang.name} (${lang.nativeName}) VOCABULARY deck for CEFR ${cefrLevel} (${track} track).
Return ONLY valid JSON (no markdown):
{"title":"short deck title","cards":[{"word":"native word/phrase","romanized":"pronunciation","english":"meaning","partOfSpeech":"Noun/Verb/Phrase","exampleNative":"natural sentence","exampleEnglish":"translation","photoQuery":"single English noun for photo"}]}
Provide 5 high-value cards matched strictly to ${cefrLevel}.`;
    const cleaned = await callAcademyAiJson(prompt, 0.45);
    if (cleaned.startsWith('{')) {
      try {
        const parsed = JSON.parse(cleaned) as { title?: string; cards?: Array<Record<string, string>> };
        if (Array.isArray(parsed.cards) && parsed.cards.length >= 3) {
          await Promise.all(
            parsed.cards.slice(0, 5).map(async (c) => {
              if (c.photoQuery && !c.imageUrl) c.imageUrl = await fetchWikiPhoto(c.photoQuery);
            }),
          );
          res.json({ skill: 'vocabulary', cefrLevel, languageCode: lang.code, speechLang: lang.speechLang, rtl: Boolean(lang.rtl), data: parsed });
          return;
        }
      } catch {
        // fall back
      }
    }
    const cards = await Promise.all(
      samples.map(async (s, i) => ({
        word: s.native,
        romanized: s.romanized,
        english: s.english,
        partOfSpeech: i === 0 ? 'Key Expression' : i === 1 ? 'Practical Phrase' : 'Core Pattern',
        exampleNative: s.native,
        exampleEnglish: s.english,
        tip: s.tip,
        photoQuery: s.photoQuery,
        imageUrl: await fetchWikiPhoto(s.photoQuery),
      })),
    );
    res.json({
      skill: 'vocabulary',
      cefrLevel,
      languageCode: lang.code,
      speechLang: lang.speechLang,
      rtl: Boolean(lang.rtl),
      data: { title: `${lang.name} ${cefrLevel} ${track === 'academic' ? 'Academic' : 'Essential'} Vocabulary`, cards },
    });
    return;
  }

  if (skill === 'grammar') {
    const prompt = `Create a structured ${lang.name} (${lang.nativeName}) GRAMMAR lesson for CEFR ${cefrLevel} (${track} track).
Return ONLY valid JSON (no markdown):
{"ruleTitle":"...","formula":"clear grammar pattern","explanation":"2-sentence easy explanation","correctExample":"native sentence","correctRomanized":"pronunciation","correctEnglish":"translation","commonMistake":"typical learner mistake","mistakeFix":"why the correct form works","drills":[{"question":"Fill in the blank or choose the right grammar form","sentence":"native sentence with ___","options":["opt1","opt2","opt3","opt4"],"correctAnswer":"exact matching option","explanation":"1-sentence grammar reason"}]}
Provide 3 drills matched strictly to ${cefrLevel}.`;
    const cleaned = await callAcademyAiJson(prompt, 0.35);
    if (cleaned.startsWith('{')) {
      try {
        const parsed = JSON.parse(cleaned);
        if (parsed.ruleTitle && Array.isArray(parsed.drills) && parsed.drills.length >= 2) {
          res.json({ skill: 'grammar', cefrLevel, languageCode: lang.code, speechLang: lang.speechLang, rtl: Boolean(lang.rtl), data: parsed });
          return;
        }
      } catch {
        // fall back
      }
    }
    res.json({
      skill: 'grammar',
      cefrLevel,
      languageCode: lang.code,
      speechLang: lang.speechLang,
      rtl: Boolean(lang.rtl),
      data: {
        ruleTitle: `${cefrLevel} ${track === 'academic' ? 'Formal Register & Connectors' : 'Polite Structure & Natural Word Order'}`,
        formula: track === 'academic' ? 'Formal Connector + Subject + Precise Verb Phrase' : 'Polite Opener + Core Request + Courteous Marker',
        explanation: s0.tip + ' ' + s1.tip,
        correctExample: s0.native,
        correctRomanized: s0.romanized,
        correctEnglish: s0.english,
        commonMistake: `Using overly direct word-for-word English order in ${lang.name}`,
        mistakeFix: s0.tip,
        drills: [
          {
            question: `Which ${lang.name} expression uses the right ${track} grammar for "${s0.english}"?`,
            sentence: `Choose the grammatically natural ${lang.name} form:`,
            options: [s0.native, s1.native, s2.native],
            correctAnswer: s0.native,
            explanation: s0.tip,
          },
          {
            question: `Which structure accurately conveys "${s1.english}"?`,
            sentence: `Select the correct ${cefrLevel} sentence:`,
            options: [s2.native, s1.native, s0.native],
            correctAnswer: s1.native,
            explanation: s1.tip,
          },
          {
            question: `Pick the best ${track} grammar pattern for "${s2.english}":`,
            sentence: `Identify the natural ${lang.name} form:`,
            options: [s0.native, s2.native, s1.native],
            correctAnswer: s2.native,
            explanation: s2.tip,
          },
        ],
      },
    });
    return;
  }

  if (skill === 'listening') {
    const prompt = `Create a ${lang.name} (${lang.nativeName}) LISTENING comprehension exercise for CEFR ${cefrLevel} (${track} track).
Return ONLY valid JSON (no markdown):
{"title":"short title","context":"1-sentence setting","audioScript":"3-4 natural spoken sentences in ${lang.name} appropriate for ${cefrLevel}","romanized":"pronunciation guide","englishTranslation":"natural English translation","questions":[{"question":"comprehension question in English","options":["opt1","opt2","opt3","opt4"],"correctAnswer":"exact matching option","explanation":"why this is right"}]}
Provide 3 listening comprehension questions.`;
    const cleaned = await callAcademyAiJson(prompt, 0.45);
    if (cleaned.startsWith('{')) {
      try {
        const parsed = JSON.parse(cleaned);
        if (parsed.audioScript && Array.isArray(parsed.questions) && parsed.questions.length >= 2) {
          res.json({ skill: 'listening', cefrLevel, languageCode: lang.code, speechLang: lang.speechLang, rtl: Boolean(lang.rtl), data: parsed });
          return;
        }
      } catch {
        // fall back
      }
    }
    const script = `${s0.native} ${s1.native} ${s2.native}`;
    res.json({
      skill: 'listening',
      cefrLevel,
      languageCode: lang.code,
      speechLang: lang.speechLang,
      rtl: Boolean(lang.rtl),
      data: {
        title: `${cefrLevel} ${lang.name} ${track === 'academic' ? 'Lecture Clip' : 'Everyday Audio Dialogue'}`,
        context: `Listen to the natural ${lang.name} speaker carefully. Try answering before revealing the transcript.`,
        audioScript: script,
        romanized: `${s0.romanized}  ${s1.romanized}  ${s2.romanized}`,
        englishTranslation: `${s0.english}. ${s1.english}. ${s2.english}.`,
        questions: [
          {
            question: 'What is the first idea the speaker expresses?',
            options: [s0.english, s1.english, s2.english, 'Asking for a taxi to the airport'],
            correctAnswer: s0.english,
            explanation: `The speaker opened with "${s0.native}" (${s0.english}).`,
          },
          {
            question: 'What does the speaker mention next in the audio?',
            options: [s2.english, s1.english, s0.english, 'Closing the library early'],
            correctAnswer: s1.english,
            explanation: `The second sentence was "${s1.native}" (${s1.english}).`,
          },
          {
            question: 'How does the speaker conclude the clip?',
            options: [s0.english, s2.english, s1.english, 'Ordering dinner for four'],
            correctAnswer: s2.english,
            explanation: `The clip ended with "${s2.native}" (${s2.english}).`,
          },
        ],
      },
    });
    return;
  }

  if (skill === 'reading') {
    const prompt = `Create a graded ${lang.name} (${lang.nativeName}) READING passage for CEFR ${cefrLevel} (${track} track).
Return ONLY valid JSON (no markdown):
{"title":"engaging title","genre":"Short Story / Cultural Article / Academic Excerpt","passage":"4-5 authentic sentences in ${lang.name} strictly at ${cefrLevel}","romanized":"pronunciation guide","englishTranslation":"accurate English translation","keyVocab":[{"term":"word from passage","romanized":"pronunciation","meaning":"clear definition"}],"questions":[{"question":"reading comprehension question","options":["opt1","opt2","opt3","opt4"],"correctAnswer":"exact matching option","explanation":"short text evidence"}]}
Provide 4 keyVocab items and 3 comprehension questions.`;
    const cleaned = await callAcademyAiJson(prompt, 0.45);
    if (cleaned.startsWith('{')) {
      try {
        const parsed = JSON.parse(cleaned);
        if (parsed.passage && Array.isArray(parsed.questions) && parsed.questions.length >= 2) {
          res.json({ skill: 'reading', cefrLevel, languageCode: lang.code, speechLang: lang.speechLang, rtl: Boolean(lang.rtl), data: parsed });
          return;
        }
      } catch {
        // fall back
      }
    }
    res.json({
      skill: 'reading',
      cefrLevel,
      languageCode: lang.code,
      speechLang: lang.speechLang,
      rtl: Boolean(lang.rtl),
      data: {
        title: `${cefrLevel} ${lang.name} ${track === 'academic' ? 'Scholarly Excerpt' : 'Cultural Mini-Story'}`,
        genre: track === 'academic' ? 'Academic Passage' : 'Real-Life Reading',
        passage: `${s0.native}\n\n${s1.native}\n\n${s2.native}`,
        romanized: `${s0.romanized} — ${s1.romanized} — ${s2.romanized}`,
        englishTranslation: `${s0.english}.\n\n${s1.english}.\n\n${s2.english}.`,
        keyVocab: samples.map((s) => ({
          term: s.native,
          romanized: s.romanized,
          meaning: s.english,
        })),
        questions: [
          {
            question: 'What is the main theme of the opening line?',
            options: [s0.english, s2.english, 'Weather forecast for next week', 'Booking a hotel room'],
            correctAnswer: s0.english,
            explanation: `The passage begins with "${s0.native}".`,
          },
          {
            question: 'Which key point appears in the middle of the passage?',
            options: [s0.english, s1.english, s2.english, 'Describing a sports match'],
            correctAnswer: s1.english,
            explanation: `The middle line states "${s1.native}" (${s1.english}).`,
          },
        ],
      },
    });
    return;
  }

  if (skill === 'writing') {
    const prompt = `Create a guided ${lang.name} (${lang.nativeName}) WRITING workshop task for CEFR ${cefrLevel} (${track} track).
Return ONLY valid JSON (no markdown):
{"promptTitle":"task title","instructions":"clear 2-sentence writing task suited to ${cefrLevel}","minWords":15,"starterPhrases":[{"native":"useful starter in ${lang.name}","romanized":"pronunciation","english":"meaning"}],"checklist":["criterion 1","criterion 2","criterion 3"],"modelAnswerNative":"excellent model response in ${lang.name}","modelAnswerEnglish":"English translation"}`;
    const cleaned = await callAcademyAiJson(prompt, 0.45);
    if (cleaned.startsWith('{')) {
      try {
        const parsed = JSON.parse(cleaned);
        if (parsed.promptTitle && parsed.instructions) {
          res.json({ skill: 'writing', cefrLevel, languageCode: lang.code, speechLang: lang.speechLang, rtl: Boolean(lang.rtl), data: parsed });
          return;
        }
      } catch {
        // fall back
      }
    }
    res.json({
      skill: 'writing',
      cefrLevel,
      languageCode: lang.code,
      speechLang: lang.speechLang,
      rtl: Boolean(lang.rtl),
      data: {
        promptTitle: `${cefrLevel} ${track === 'academic' ? 'Academic Mini-Paragraph' : 'Natural Message Writing'}`,
        instructions:
          track === 'academic'
            ? `Write 2–3 formal sentences in ${lang.name} introducing a study topic and stating a clear conclusion.`
            : `Write 2–3 friendly sentences in ${lang.name} greeting someone politely and making a natural request.`,
        minWords: cefrLevel === 'A1' ? 6 : cefrLevel === 'A2' ? 12 : 20,
        starterPhrases: samples.map((s) => ({
          native: s.native,
          romanized: s.romanized,
          english: s.english,
        })),
        checklist: [
          `Use appropriate ${cefrLevel} vocabulary and ${track} tone`,
          `Include at least one polite or structured ${lang.name} connector`,
          'Check spelling, punctuation, and natural word order',
        ],
        modelAnswerNative: `${s0.native} ${s1.native}`,
        modelAnswerEnglish: `${s0.english}. ${s1.english}.`,
      },
    });
    return;
  }

  // Speaking Studio metadata
  res.json({
    skill: 'speaking',
    cefrLevel,
    languageCode: lang.code,
    speechLang: lang.speechLang,
    rtl: Boolean(lang.rtl),
    data: {
      tutorName: 'Nova AI Tutor',
      scenarios:
        track === 'academic'
          ? [
              'University Seminar Discussion',
              'Defending a Research Thesis',
              'Academic Job Interview',
              'Conference Q&A Session',
              'Explaining Data & Trends',
            ]
          : [
              'Ordering at a Local Café',
              'Making a New Friend',
              'Airport Check-In & Travel',
              'Asking for Directions in the City',
              'Daily Life & Weekend Plans',
            ],
    },
  });
});

// Interactive AI Voice Tutor / Roleplay Conversation Coach (Memory + Live Tip + Suggested Reply)
languageRouter.post('/language-lab/roleplay', requireAuth, async (req: Request, res: Response) => {
  const langCode = String(req.body?.languageCode || 'en').toLowerCase();
  const cefrLevel = String(req.body?.cefrLevel || 'A1').toUpperCase();
  const scenario = String(req.body?.scenario || 'Café Conversation').trim();
  const studentMessage = String(req.body?.message || '').trim().slice(0, 600);
  const history = Array.isArray(req.body?.history)
    ? (req.body.history as Array<{ role?: string; native?: string }>).slice(-6)
    : [];
  const lang = LANGUAGES_CATALOG[langCode] || LANGUAGES_CATALOG.en;

  const historyText = history
    .map((t) => `${t.role === 'user' ? 'Student' : 'Nova'}: ${String(t.native || '')}`)
    .join('\n');

  const prompt = `You are Nova, a warm, intelligent, human-like ${lang.name} (${lang.nativeName}) live speaking partner.
Topic/Setting: "${scenario}" | Student Level: CEFR ${cefrLevel}.
${historyText ? `Conversation so far:\n${historyText}\n` : ''}
${studentMessage ? `The student just said: "${studentMessage}".
Reply directly and naturally to what they actually said in ${lang.name} (1-2 concise spoken sentences matched to ${cefrLevel}). Answer their question or react thoughtfully, then ask a natural follow-up question to keep the conversation flowing. Never repeat generic greetings.` : `Start a warm, natural live conversation in ${lang.name} for "${scenario}" (1-2 short spoken sentences matched to ${cefrLevel}) with an inviting opening question.`}
Return ONLY valid JSON with these exact keys:
"replyNative": your natural spoken reply in ${lang.name} (plain spoken text, no emojis or markdown),
"replyRomanized": clear pronunciation guide (or "" for English),
"replyEnglish": natural English translation,
"coachTip": 1 short, specific, encouraging tip on the student's phrasing or grammar in plain English,
"suggestedReply": 1 short natural ${lang.name} sentence the student could say next.`;

  const cleaned = await callAcademyAiJson(prompt, 0.65, 900);
  if (cleaned.startsWith('{')) {
    try {
      const parsed = JSON.parse(cleaned);
      res.json({
        replyNative: String(parsed.replyNative || lang.sampleConv[0].native),
        replyRomanized: String(parsed.replyRomanized || ''),
        replyEnglish: String(parsed.replyEnglish || ''),
        coachTip: String(parsed.coachTip || 'Great speaking flow — keep going!'),
        suggestedReply: String(parsed.suggestedReply || lang.sampleConv[1]?.native || ''),
        speechLang: lang.speechLang,
      });
      return;
    } catch {
      // fall back cleanly
    }
  }

  const turnIdx = history.length % lang.sampleConv.length;
  const fallback = lang.sampleConv[studentMessage ? (turnIdx + 1) % lang.sampleConv.length : 0] || lang.sampleConv[0];
  const nextSug = lang.sampleConv[(turnIdx + 2) % lang.sampleConv.length] || lang.sampleConv[0];
  res.json({
    replyNative: fallback.native,
    replyRomanized: fallback.romanized,
    replyEnglish: fallback.english,
    coachTip: studentMessage
      ? `Nice job speaking in ${lang.name}! Listen to Nova's natural tone and try replying again.`
      : `Nova is ready for "${scenario}" (${cefrLevel})! Tap the microphone to speak naturally.`,
    suggestedReply: nextSug.native,
    speechLang: lang.speechLang,
  });
});

languageRouter.post('/language-lab/evaluate', requireAuth, async (req: Request, res: Response) => {
  const languageName = String(req.body?.languageName || 'English');
  const expected = String(req.body?.expected || '').trim();
  const studentAnswer = String(req.body?.studentAnswer || '').trim();
  const mode = req.body?.mode === 'speaking' ? 'speaking' : 'writing';

  if (!studentAnswer) {
    res.status(400).json({ error: 'Please provide your answer first.' });
    return;
  }

  const aiProvider = (getSetting('ai_provider') || 'gemini').toLowerCase();
  const aiApiKey = (getSetting('ai_api_key') || '').trim();
  const aiModel =
    (getSetting('ai_model') || '').trim() ||
    (aiProvider === 'openai' ? 'gpt-4o-mini' : 'gemini-3.5-flash-lite');

  if (aiApiKey) {
    const prompt = `You are a warm, encouraging ${languageName} tutor evaluating a student's ${mode} practice.
Target phrase: "${expected}"
Student's ${mode} answer: "${studentAnswer}"
Return ONLY valid JSON (no markdown fences) with keys: "score" (integer 0-100), "feedback" (1-2 friendly sentences of praise + tip), "corrected" (the ideal natural ${languageName} sentence).`;

    try {
      let raw = '';
      if (aiProvider === 'openai') {
        const r = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiApiKey}` },
          body: JSON.stringify({ model: aiModel, messages: [{ role: 'user', content: prompt }] }),
        });
        if (r.ok) {
          const d = (await r.json()) as { choices?: Array<{ message?: { content?: string } }> };
          raw = d.choices?.[0]?.message?.content || '';
        }
      } else {
        const r = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(aiModel)}:generateContent?key=${encodeURIComponent(aiApiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }] }),
          },
        );
        if (r.ok) {
          const d = (await r.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          raw = d.candidates?.[0]?.content?.parts?.[0]?.text || '';
        }
      }
      const cleaned = raw.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
      if (cleaned.startsWith('{')) {
        const parsed = JSON.parse(cleaned);
        res.json({
          score: Math.max(0, Math.min(100, Number(parsed.score ?? 85))),
          feedback: String(parsed.feedback || 'Great effort!'),
          corrected: String(parsed.corrected || expected),
        });
        return;
      }
    } catch {
      // fall through to local similarity check
    }
  }

  // Smart local fallback scoring
  const a = studentAnswer.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').trim();
  const b = expected.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').trim();
  const exact = a === b;
  const overlap = b
    .split(/\s+/)
    .filter((w) => w && a.includes(w)).length;
  const ratio = b.split(/\s+/).length ? overlap / b.split(/\s+/).length : 0.7;
  const score = exact ? 100 : Math.max(55, Math.min(95, Math.round(ratio * 100)));

  res.json({
    score,
    feedback:
      score >= 90
        ? 'Excellent! Your phrasing and accuracy are spot-on.'
        : 'Good attempt! Compare your answer with the natural native form below and try saying it aloud.',
    corrected: expected,
  });
});

languageRouter.post('/language-lab/complete', requireAuth, (req: Request, res: Response) => {
  const userId = req.user!.id;
  const languageCode = String(req.body?.languageCode || 'en').toLowerCase();
  const track = req.body?.track === 'academic' ? 'academic' : 'conversational';
  const skill = String(req.body?.skill || 'vocabulary').toLowerCase();
  const unitNumber = Number(req.body?.unit || 1);
  const scorePercent = Math.max(0, Math.min(100, Number(req.body?.scorePercent ?? 100)));
  const xpEarned = Math.max(10, Math.round(25 + (scorePercent / 100) * 25));
  const today = new Date().toISOString().slice(0, 10);

  const existing = queryOne<{
    xp: number;
    lessons_completed: number;
    streak_days: number;
    last_practiced_date: string;
  }>(
    'SELECT * FROM language_progress WHERE user_id = ? AND language_code = ? AND track = ?',
    [userId, languageCode, track],
  );

  let nextStreak = 1;
  if (existing) {
    if (existing.last_practiced_date === today) {
      nextStreak = Math.max(1, existing.streak_days);
    } else {
      const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      nextStreak = existing.last_practiced_date === yesterday ? existing.streak_days + 1 : 1;
    }
    execute(
      `UPDATE language_progress
       SET xp = xp + ?, lessons_completed = lessons_completed + 1, streak_days = ?, last_practiced_date = ?
       WHERE user_id = ? AND language_code = ? AND track = ?`,
      [xpEarned, nextStreak, today, userId, languageCode, track],
    );
  } else {
    execute(
      `INSERT INTO language_progress (user_id, language_code, track, xp, lessons_completed, streak_days, last_practiced_date)
       VALUES (?, ?, ?, ?, 1, 1, ?)`,
      [userId, languageCode, track, xpEarned, today],
    );
  }

  execute(
    `INSERT INTO language_lesson_history (user_id, language_code, track, skill, unit_number, score_percent, xp_earned)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [userId, languageCode, track, skill, unitNumber, scorePercent, xpEarned],
  );

  res.json({ ok: true, xpEarned, streakDays: nextStreak });
});
