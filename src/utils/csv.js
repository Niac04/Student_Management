// Spreadsheets run cells that start with these as formulas, so they are
// marked as plain text. Phone numbers such as +234 803 are safe as they are.
const looksLikeFormula = (text) => /^[=+\-@\t\r]/.test(text) && !/^\+[\d ]+$/.test(text);

function cell(value) {
  let text = String(value ?? "");
  if (looksLikeFormula(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

/** `columns` maps each heading to a field name. */
export default function toCsv(columns, rows) {
  const lines = [Object.keys(columns).map(cell), ...rows.map((row) => Object.values(columns).map((field) => cell(row[field])))];
  return `\uFEFF${lines.map((line) => line.join(",")).join("\r\n")}\r\n`; // the mark helps Excel read names with accents
}
