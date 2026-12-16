// Only the browser's on-device Translator API is used. Creating an instance
// can install language models, so do it only inside the user's translate action.
type Copy = { title: string; body: string; alt: string };
type Pair = { sourceLanguage: string; targetLanguage: string };
type LocalTranslator = {
  translate(input: string, options: { signal: AbortSignal }): Promise<string>;
  destroy(): void;
};
type TranslatorFactory = {
  availability(pair: Pair): Promise<string>;
  create(
    options: Pair & {
      signal: AbortSignal;
      monitor(m: {
        addEventListener(
          name: "downloadprogress",
          fn: (e: ProgressEvent) => void,
        ): void;
      }): void;
    },
  ): Promise<LocalTranslator>;
};

class TranslationError extends Error {}

function protectedText(latin: string) {
  const patterns = [
    /(?:[Hh][Tt][Tt][Pp][Ss]?:\/\/|[Ww]{3}\.)[^\s<>"「」『』、。！？]+/.source,
    /[\w.+-]+@[\w.-]+\.[a-zA-Z]{2,}/.source,
    /[A-Z]{2,}(?:[-_][A-Z0-9]+)+/.source,
    // Numeric expressions and alphanumeric identifiers, including full-width digits.
    /[+−-]?[０-９0-9]+(?:[,.:，．：][０-９0-9]+)+[%％]?/.source,
    /(?=[a-zA-Z０-９0-9_./-]*[０-９0-9])[a-zA-Z０-９0-9]+(?:[-_./][a-zA-Z０-９0-9]+)*[%％]?/
      .source,
  ];
  if (latin.trim())
    patterns.unshift(latin.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(patterns.join("|"), "g");
}

export async function translateCopy(
  copy: Copy,
  source: string,
  target: string,
  latin: string,
  signal: AbortSignal,
  progress: (note: string) => void,
): Promise<Copy> {
  const api = (
    globalThis as typeof globalThis & { Translator?: TranslatorFactory }
  ).Translator;
  const check = () => {
    if (signal.aborted) throw new TranslationError("翻訳を中止しました。");
  };
  check();
  if (
    !source?.trim() ||
    !target?.trim() ||
    source.toLowerCase() === target.toLowerCase()
  ) {
    throw new TranslationError(
      "翻訳元と翻訳先に異なる言語を指定してください。",
    );
  }
  const fields = ["title", "body", "alt"] as const;
  if (
    fields.some((k) => typeof copy?.[k] !== "string") ||
    !fields.some((k) => copy[k].trim())
  ) {
    throw new TranslationError("翻訳する原文を入力してください。");
  }
  if (!api?.availability || !api.create) {
    throw new TranslationError(
      "このブラウザーでは端末内翻訳を利用できません。対応するChromeで開くか、手入力してください。",
    );
  }
  const pattern = protectedText(latin || "");
  const pair = { sourceLanguage: source, targetLanguage: target };
  let translator: LocalTranslator | undefined;
  try {
    progress("端末内の翻訳機能を確認中です。");
    const status = await api.availability(pair);
    check();
    if (!["available", "downloadable", "downloading"].includes(status)) {
      throw new TranslationError(
        "この言語の組み合わせは端末内で翻訳できません。手入力してください。",
      );
    }
    if (status !== "available")
      progress("ブラウザーの翻訳モデルを準備中です。");
    translator = await api.create({
      ...pair,
      signal,
      monitor(m) {
        m.addEventListener("downloadprogress", (e) => {
          if (!signal.aborted && e.total > 0) {
            progress(
              "翻訳モデルを準備中 " +
                Math.round((100 * e.loaded) / e.total) +
                "%",
            );
          }
        });
      },
    });
    check();
    const output = { ...copy };
    for (const field of fields) {
      progress(
        { title: "タイトル", body: "本文", alt: "代替テキスト" }[field] +
          "を端末内で翻訳中です。",
      );
      const lines = copy[field].split(/(\r\n|\r|\n)/);
      for (let i = 0; i < lines.length; i += 2) {
        check();
        const line = lines[i];
        const text = line.trim();
        if (!text || !text.replace(pattern, "").trim()) continue;
        const values: string[] = [];
        const masked = text.replace(
          pattern,
          (value) => "⟦" + (values.push(value) - 1) + "⟧",
        );
        const translated = (
          await translator.translate(masked, { signal })
        ).trim();
        check();
        if (!translated)
          throw new TranslationError(
            "翻訳結果が空です。原文を確認してください。",
          );
        let count = 0;
        const restored = translated.replace(/⟦[0-9]+⟧/g, (token) => {
          if (token !== "⟦" + count + "⟧" || count >= values.length)
            return token;
          return values[count++];
        });
        const actual = restored.match(pattern) || [];
        if (
          count !== values.length ||
          /[⟦⟧]/.test(restored) ||
          actual.length !== values.length ||
          actual.some((v, j) => v !== values[j])
        ) {
          throw new TranslationError(
            "学名・作品番号・URL・数字の保持を確認できないため、翻訳結果を破棄しました。手入力してください。",
          );
        }
        lines[i] = line.replace(text, () => restored);
      }
      output[field] = lines.join("");
    }
    check();
    return output;
  } catch (failure) {
    check();
    if (failure instanceof TranslationError) throw failure;
    throw new TranslationError(
      "端末内翻訳に失敗しました。ブラウザーの言語設定と翻訳モデルを確認し、再試行してください。",
    );
  } finally {
    translator?.destroy();
  }
}
