/** What a spreadsheet takes for the start of a formula, with the wide forms that Excel accepts too. */
const STARTS = "=+\\-@＝＋－＠";
const FORMULA = new RegExp(`^(?:[\\t\\r\\n]|\\s*[${STARTS}])`);
/** Excel set to a semicolon language splits a CSV line at these, even inside quotes. */
const INNER = new RegExp(`([;\\t\\r\\n]\\s*)(?=[${STARTS}])`, "g");

/** Text from a document must stay text. An apostrophe in front tells a spreadsheet so. */
export const escapeCell = (text: string): string => (FORMULA.test(text) ? `'${text}` : text);

export const escapeCsvCell = (text: string): string => escapeCell(text.replace(INNER, "$1'"));
