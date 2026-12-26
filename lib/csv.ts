/**
 * A cell that starts with = + - or @ is run as a formula by Excel and Sheets.
 * People type their own names and addresses on a public form, so any of them
 * could be one, and +639171234567 would turn into an error. The apostrophe says
 * "this is text"; both apps swallow it.
 */
export const notAFormula = (text: string) => (/^[=+\-@\t\r]/.test(text) ? `'${text}` : text)
