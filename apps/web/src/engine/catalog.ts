/** Pinned, so a file never changes under the name it is stored by. */
const REVISION = "0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239"
export const MODEL_BASE = `https://huggingface.co/TelegramMessenger/TinyASR/resolve/${REVISION}/models/`

export type ModelFile = { name: string; bytes: number }

export const VAD: ModelFile = { name: "silero_vad.onnx.gz", bytes: 1936861 }
export const LANGUAGE_ID: ModelFile = { name: "tinylid.bin.gz", bytes: 3877996 }
export const PARAGRAPHS: ModelFile = { name: "tinypar.tpar.gz", bytes: 714826 }
export const sharedFiles = [VAD, LANGUAGE_ID, PARAGRAPHS]

export type Variant = { code: string; label: string }
export type Language = {
  id: string
  name: string
  native: string
  pack: ModelFile
  /** The code the model takes; the first is the default. More than one is a choice of script or dialect. */
  variants: Variant[]
}

const language = (id: string, name: string, native: string, variants?: [string, string][]): Omit<Language, "pack"> => ({
  id,
  name,
  native,
  variants: variants?.map(([code, label]) => ({ code, label })) ?? [{ code: id, label: name }],
})

const packs: [string, number, Omit<Language, "pack">[]][] = [
  ["am", 36730123, [language("am", "Amharic", "አማርኛ")]],
  [
    "ar",
    31288180,
    [
      language("ar", "Arabic", "العربية", [
        ["ar", "Standard"],
        ["ar-DZ", "Algeria"],
        ["ar-EG", "Egypt"],
        ["ar-Gulf", "Gulf"],
        ["ar-IQ", "Iraq"],
        ["ar-Levantine", "Levant"],
        ["ar-LY", "Libya"],
        ["ar-MR", "Mauritania"],
        ["ar-MA", "Morocco"],
        ["ar-SD", "Sudan"],
        ["ar-TN", "Tunisia"],
        ["ar-YE", "Yemen"],
      ]),
    ],
  ],
  ["be", 36771925, [language("be", "Belarusian", "Беларуская")]],
  [
    "bg-sr-hr-bs-sl-mk",
    36792910,
    [
      language("bg", "Bulgarian", "Български"),
      language("sr", "Serbian", "Српски", [
        ["sr", "Cyrillic"],
        ["sr_latn", "Latin"],
      ]),
      language("hr", "Croatian", "Hrvatski"),
      language("bs", "Bosnian", "Bosanski"),
      language("sl", "Slovenian", "Slovenščina"),
      language("mk", "Macedonian", "Македонски"),
    ],
  ],
  ["bn", 35834382, [language("bn", "Bengali", "বাংলা")]],
  ["el", 35845004, [language("el", "Greek", "Ελληνικά")]],
  [
    "en-es-it-pt",
    32201841,
    [
      language("es", "Spanish", "Español"),
      language("it", "Italian", "Italiano"),
      language("pt", "Portuguese", "Português"),
    ],
  ],
  ["en-km", 30127841, [language("km", "Khmer", "ខ្មែរ")]],
  [
    "en-ru-uk",
    33400935,
    [
      language("en", "English", "English"),
      language("ru", "Russian", "Русский"),
      language("uk", "Ukrainian", "Українська"),
    ],
  ],
  ["fa", 35815690, [language("fa", "Persian", "فارسی")]],
  ["fr-de", 32274593, [language("fr", "French", "Français"), language("de", "German", "Deutsch")]],
  [
    "gu-bn-pa-si-or-as",
    38290793,
    [
      language("gu", "Gujarati", "ગુજરાતી"),
      language("pa", "Punjabi", "ਪੰਜਾਬੀ"),
      language("si", "Sinhala", "සිංහල"),
      language("or", "Odia", "ଓଡ଼ିଆ"),
      language("as", "Assamese", "অসমীয়া"),
    ],
  ],
  ["he", 37799563, [language("he", "Hebrew", "עברית")]],
  [
    "hi-mr-ur",
    31845582,
    [
      language("hi", "Hindi", "हिन्दी", [
        ["hi", "English words in Latin"],
        ["hi-Deva", "All Devanagari"],
      ]),
      language("mr", "Marathi", "मराठी", [
        ["mr", "English words in Latin"],
        ["mr-Deva", "All Devanagari"],
      ]),
      language("ur", "Urdu", "اردو"),
    ],
  ],
  [
    "hu-fi-et",
    37774766,
    [
      language("hu", "Hungarian", "Magyar"),
      language("fi", "Finnish", "Suomi"),
      language("et", "Estonian", "Eesti"),
    ],
  ],
  [
    "id-ms",
    31307736,
    [language("id", "Indonesian", "Bahasa Indonesia"), language("ms", "Malay", "Bahasa Melayu")],
  ],
  [
    "ja",
    38764152,
    [
      language("ja", "Japanese", "日本語", [
        ["ja", "Kanji and kana"],
        ["ja-Hira", "Hiragana"],
        ["ja-Kana", "Katakana"],
      ]),
    ],
  ],
  ["ka-hy", 36813389, [language("ka", "Georgian", "ქართული"), language("hy", "Armenian", "Հայերեն")]],
  ["kk-ky", 37766858, [language("kk", "Kazakh", "Қазақша"), language("ky", "Kyrgyz", "Кыргызча")]],
  ["ko", 37771646, [language("ko", "Korean", "한국어")]],
  [
    "ku",
    36787158,
    [
      language("ku-Kurmanji", "Kurdish (Kurmanji)", "Kurmancî"),
      language("ku-Sorani", "Kurdish (Sorani)", "کوردیی ناوەندی"),
    ],
  ],
  ["lt-lv", 36807639, [language("lt", "Lithuanian", "Lietuvių"), language("lv", "Latvian", "Latviešu")]],
  ["mn", 36715471, [language("mn", "Mongolian", "Монгол")]],
  ["my", 35838550, [language("my", "Burmese", "မြန်မာ")]],
  [
    "nl-sv-no-da-is-af",
    38278216,
    [
      language("nl", "Dutch", "Nederlands"),
      language("sv", "Swedish", "Svenska"),
      language("no", "Norwegian", "Norsk", [
        ["no-Bokmål", "Bokmål"],
        ["no-Nynorsk", "Nynorsk"],
      ]),
      language("da", "Danish", "Dansk"),
      language("is", "Icelandic", "Íslenska"),
      language("af", "Afrikaans", "Afrikaans"),
    ],
  ],
  [
    "pl-cs-sk",
    31813763,
    [
      language("pl", "Polish", "Polski"),
      language("cs", "Czech", "Čeština"),
      language("sk", "Slovak", "Slovenčina"),
    ],
  ],
  ["ro-sq", 36809390, [language("ro", "Romanian", "Română"), language("sq", "Albanian", "Shqip")]],
  [
    "ta-te-kn-ml",
    38749394,
    [
      language("ta", "Tamil", "தமிழ்"),
      language("te", "Telugu", "తెలుగు"),
      language("kn", "Kannada", "ಕನ್ನಡ"),
      language("ml", "Malayalam", "മലയാളം"),
    ],
  ],
  ["tg", 36742394, [language("tg", "Tajik", "Тоҷикӣ")]],
  ["th-lo", 36804870, [language("th", "Thai", "ไทย"), language("lo", "Lao", "ລາວ")]],
  ["tk", 36778359, [language("tk", "Turkmen", "Türkmençe")]],
  ["tr-az", 31313496, [language("tr", "Turkish", "Türkçe"), language("az", "Azerbaijani", "Azərbaycanca")]],
  ["tt-ba", 37754681, [language("tt", "Tatar", "Татарча"), language("ba", "Bashkir", "Башҡортса")]],
  [
    "uz",
    34192838,
    [
      language("uz", "Uzbek", "Oʻzbekcha", [
        ["uz-Latn", "Latin"],
        ["uz-Latin-Russian", "Latin, Russian words in Cyrillic"],
        ["uz-Cyrl", "Cyrillic"],
      ]),
    ],
  ],
  ["vi", 36794068, [language("vi", "Vietnamese", "Tiếng Việt")]],
  ["yue", 39728127, [language("yue", "Cantonese", "廣東話")]],
  [
    "zh",
    37248428,
    [
      language("zh", "Chinese", "中文", [
        ["zh-Hans", "Simplified"],
        ["zh-Hant", "Traditional"],
      ]),
    ],
  ],
]

export const languages: Language[] = packs
  .flatMap(([name, bytes, list]) => {
    const pack = { name: `${name}.tzf.gz`, bytes }
    return list.map((item) => ({ ...item, pack }))
  })
  .sort((a, b) => a.name.localeCompare(b.name, "en"))

const byId = new Map(languages.map((item) => [item.id, item]))
const byCode = new Map(languages.flatMap((item) => item.variants.map((variant) => [variant.code, item] as const)))

export const languageById = (id: string) => byId.get(id)
export const languageByCode = (code: string) => byCode.get(code)

/** "Turkish", or "Serbian (Latin)" when the language can be written in more than one way. */
export function codeLabel(code: string) {
  const item = byCode.get(code)
  if (!item) return code
  if (item.variants.length === 1) return item.name
  return `${item.name} (${item.variants.find((variant) => variant.code === code)?.label})`
}

/** Every file the given languages need, each once. */
export function filesFor(ids: string[]): ModelFile[] {
  const needed = ids.flatMap((id) => byId.get(id)?.pack ?? [])
  if (needed.length === 0) return []
  return [...new Set([...needed, ...sharedFiles])]
}

export const totalBytes = (files: ModelFile[]) => files.reduce((sum, file) => sum + file.bytes, 0)
