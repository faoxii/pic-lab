// Texte que XC8 (mode C99, analyseur Clang) donnerait pour nos erreurs et avertissements
const E = [
  [/^séquence d'échappement inconnue (.*)/, m => `unknown escape sequence '${m[1]}'`],
  [/^caractère inattendu « (.) »/, m => m[1] > '~' ? 'non-ASCII characters are not allowed outside of literals and identifiers' : 'expected expression'],
  [/^nombre octal invalide .*?([89])/, m => `invalid digit '${m[1]}' in octal constant`], [/^caractère vide/, 'empty character constant'], [/^constante trop grande/, 'integer literal is too large to be represented in any integer type'],
  [/^(#elif|#else|#endif) sans #if/, m => `${m[1]} without #if`], [/^#define mal formé/, 'macro name must be an identifier'], [/^#error (.*)/, m => m[1]], [/sans #endif$/, 'unterminated conditional directive'],
  [/^appel de macro/, 'unterminated function-like macro invocation'], [/^macro .* : (\d+) .*, (\d+) donné/, m => `too ${+m[2] < +m[1] ? 'few' : 'many'} arguments provided to function-like macro invocation`],
  [/^types incompatibles « (\S+)/, m => `cannot combine with previous '${m[1]}' declaration specifier`], [/^nom attendu dans enum|^nom de champ attendu/, 'expected identifier'], [/^expression constante attendue/, 'expression is not an integer constant expression'],
  [/^déclaration attendue avant « } »/, "extraneous closing brace ('}')"], [/^nom de variable attendu|^déclaration attendue/, "expected identifier or '('"], [/^type de paramètre attendu/, 'expected parameter declarator'], [/^expression attendue/, 'expected expression'],
  [/^« while » attendu/, "expected 'while' in do/while loop"], [/^la fonction (\S+) est définie deux fois|^la variable globale (\S+) est déclarée deux fois|^« (\S+) » est déjà déclaré/, m => `redefinition of '${m[1] || m[2] || m[3]}'`],
  [/^(\S+) n'a pas de champ (\S+)/, m => `no member named '${m[2]}' in '${m[1]}_t'`], [/^indexation \[\]/, 'subscripted value is not an array, pointer, or vector'], [/^déréférencement/, 'indirection requires pointer operand'], [/^l'indice d'un tableau/, 'array subscript is not an integer'],
  [/lvalue attendue/, 'expression is not assignable'], [/_XTAL_FREQ/, "use of undeclared identifier '_XTAL_FREQ'"], [/variable const$/, 'cannot assign to variable with const-qualified type'], [/^opérateur (?:\S+) invalide entre (.*) et (.*)/, m => `invalid operands to binary expression ('${m[1]}' and '${m[2]}')`],
  [/n'est pas une fonction$/, 'called object type is not a function or function pointer'], [/^fonction « (\S+) » non déclarée/, m => `implicit declaration of function '${m[1]}' is invalid in C99`],
  [/^case (\S+) en double/, m => `duplicate case value '${m[1]}'`], [/^« (\S+) » en dehors d'un switch/, m => `'${m[1]}' statement not in switch statement`], [/^break en dehors/, "'break' statement not in loop or switch statement"], [/^continue en dehors/, "'continue' statement not in loop statement"],
  [/^trop de valeurs d'initialisation/, 'excess elements in array initializer'], [/^un tableau s'initialise/, 'array initializer must be an initializer list or string literal'], [/^taille du tableau manquante/, 'definition of variable with array type needs an explicit size or an initializer'], [/de type void$/, "variable has incomplete type 'void'"],
  [/^fonction main\(\) introuvable/, '(1091) main function "_main" not defined'],
];
const W = [
  [/^la constante (-?\d+) ne tient pas dans un (.*?) \(max/, m => /char/.test(m[2]) ? `implicit conversion from 'int' to '${m[2]}' changes value from ${m[1]} to ${/unsigned/.test(m[2]) ? m[1] & 255 : m[1] << 24 >> 24} [-Wconstant-conversion]` : ''],
  [/^return sans valeur/, 'non-void function should return a value [-Wreturn-type]'], [/^#warning (.*)/, m => `${m[1]} [-W#warnings]`],
];
const pick = (T, s) => { for (const [r, f] of T) { const m = r.exec(s); if (m) return typeof f === 'string' ? f : f(m); } return ''; };
export const xc8Error = msg => pick(E, msg), xc8Warning = msg => pick(W, msg);
// Colonne montrée par le ^ : juste après la ligne pour un « ; » oublié, sinon sur le nom cité, sinon au début de l'instruction
export function column(line, text) {
  const code = line.replace(/\/\/.*$|\/\*.*?(\*\/|$)/g, x => ' '.repeat(x.length)).trimEnd();
  if (/^expected ';'/.test(text)) return code.length + 1;
  const q = /'(\w+)'/.exec(text), i = q ? code.search(new RegExp(`\\b${q[1]}\\b`)) : -1; return (i >= 0 ? i : Math.max(0, code.search(/\S/))) + 1;
}
// Les lignes d'une erreur ou d'un avertissement dans Output
export function report({ f, n, msg, xc8 }, src, warn) {
  const help = { t: `   [PIC Lab] ${msg}`, c: 'help' }, c = warn ? 'warn' : 'err';
  if (/^\(1091\)/.test(xc8)) return [{ t: `:: error: ${xc8}`, c }, help];
  if (!xc8) return [{ t: `${n ? `${f}:${n}: ` : ''}[PIC Lab] ${msg}`, c, f: n && f, n }];
  const line = src.split('\n')[n - 1] || '', col = column(line, xc8), pad = line.slice(0, col - 1).replace(/[^\t]/g, ' '), imp = /^implicit declaration of function '(\w+)'/.exec(xc8), semi = /^expected ';'/.test(xc8);
  return [{ t: `${f}:${n}:${col}: ${warn || imp ? 'warning' : 'error'}: ${xc8}${imp ? ' [-Wimplicit-function-declaration]' : ''}`, c, f, n }, line, { t: pad + '^', c: 'ok' }, ...(semi ? [{ t: pad + ';', c: 'ok' }] : []), ...(imp ? [{ t: ':0:: error: (499) undefined symbol:', c }, { t: `\t_${imp[1]}`, c }] : []), help];
}
