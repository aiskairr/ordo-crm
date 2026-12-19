const LATIN = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`";
const CYRILLIC = "йцукенгшщзхъфывапролджэячсмитьбюё";

const toCyrillic = new Map<string, string>();
const toLatin = new Map<string, string>();
[...LATIN].forEach((latin, index) => {
  const cyrillic = CYRILLIC[index];
  toCyrillic.set(latin, cyrillic);
  toLatin.set(cyrillic, latin);
});

function convert(text: string, map: Map<string, string>) {
  return [...text]
    .map((char) => {
      const lower = char.toLowerCase();
      const mapped = map.get(lower);
      if (!mapped) return char;
      return char === lower ? mapped : mapped.toUpperCase();
    })
    .join("");
}

/** Текст, набранный в неверной раскладке (EN ↔ RU), превращает в тот, что имелся в виду. Если менять нечего — возвращает исходную строку. */
export function swapKeyboardLayout(text: string) {
  const letters = [...text.toLowerCase()];
  const latinCount = letters.filter((char) => toCyrillic.has(char) && /[a-z]/.test(char)).length;
  const cyrillicCount = letters.filter((char) => toLatin.has(char)).length;
  if (!latinCount && !cyrillicCount) return text;
  return cyrillicCount > latinCount ? convert(text, toLatin) : convert(text, toCyrillic);
}
