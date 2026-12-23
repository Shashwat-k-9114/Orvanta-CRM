// Build step: every piece of text written directly in a screen is looked up in the reader's language.
// <h1>Settings</h1> becomes <h1>{__t("Settings")}</h1>. Only text in the source is touched, never a
// customer's data, because data always arrives through a variable.
const ATTRS = new Set(['placeholder', 'title', 'aria-label', 'empty', 'alt']);
const CALLS = new Set(['toast', 'confirm', 'prompt', 'Error']);
const SPEAKS = new Set(['run', 'send', 'save']); // helpers whose later arguments are shown in a toast

// The same whitespace rules React uses for text between tags.
function clean(text) {
  const lines = text.split(/\r\n|\n|\r/);
  let last = 0;
  lines.forEach((l, i) => { if (/[^ \t]/.test(l)) last = i; });
  return lines.map((line, i) => {
    let s = line.replace(/\t/g, ' ');
    if (i !== 0) s = s.replace(/^ +/, '');
    if (i !== lines.length - 1) { s = s.replace(/ +$/, ''); if (s && i !== last) s += ' '; }
    return s;
  }).join('');
}
export const words = (s) => /\p{L}{2,}/u.test(s);

export default function i18nBabel({ types: t }, { onString = () => {}, from = '/src/i18n/index.js' } = {}) {
  const say = (s) => { onString(s.trim()); return t.callExpression(t.identifier('__t'), [t.stringLiteral(s)]); };
  function wrap(node) {
    if (t.isStringLiteral(node)) return words(node.value) ? say(node.value) : node;
    if (t.isTemplateLiteral(node)) {
      const text = node.quasis.map((q, i) => q.value.cooked + (i < node.expressions.length ? `{${i}}` : '')).join('');
      if (!words(text.replace(/\{\d\}/g, ''))) return node;
      onString(text.trim());
      return t.callExpression(t.identifier('__f'), [t.stringLiteral(text), t.arrayExpression(node.expressions.map(wrap))]);
    }
    if (t.isConditionalExpression(node)) return t.conditionalExpression(node.test, wrap(node.consequent), wrap(node.alternate));
    if (t.isLogicalExpression(node)) return t.logicalExpression(node.operator, node.operator === '&&' ? node.left : wrap(node.left), wrap(node.right));
    return node;
  }
  // An expression that gives text or a number, never an element.
  const plain = (e) => {
    let ok = !(t.isIdentifier(e) && ['children', 'body', 'what', 'help'].includes(e.name));
    t.traverseFast(e, (n) => { if (t.isJSX(n) || (t.isCallExpression(n) && t.isMemberExpression(n.callee) && n.callee.property.name === 'map')) ok = false; });
    return ok;
  };
  const callee = (c) => (t.isIdentifier(c) ? c.name : t.isMemberExpression(c) && t.isIdentifier(c.property) ? c.property.name : '');
  return {
    visitor: {
      Program: { exit(path, state) {
        if (state.file.path.toString().includes('__t(') || state.file.path.toString().includes('__f(')) {
          const need = ['__t', '__f'].filter((n) => !path.scope.hasBinding(n));
          if (need.length) path.unshiftContainer('body', t.importDeclaration(need.map((n) => t.importSpecifier(t.identifier(n), t.identifier(n))), t.stringLiteral(from)));
        }
      } },
      // "New {name}" is one sentence, so it is translated as one: languages order words differently.
      'JSXElement|JSXFragment': (path) => {
        const out = [];
        let run = [];
        const flush = () => {
          const kept = run.filter((c) => !t.isJSXText(c) || clean(c.value));
          if (kept.some((c) => t.isJSXText(c) && words(clean(c.value))) && kept.some((c) => !t.isJSXText(c))) {
            const values = [];
            const text = kept.map((c) => (t.isJSXText(c) ? clean(c.value) : t.isStringLiteral(c.expression) ? c.expression.value : `{${values.push(wrap(c.expression)) - 1}}`)).join('');
            onString(text.trim());
            const call = t.jsxExpressionContainer(t.callExpression(t.identifier('__f'), [t.stringLiteral(text), t.arrayExpression(values)]));
            call.__done = true;
            out.push(call);
          } else out.push(...run);
          run = [];
        };
        for (const c of path.node.children) {
          if (t.isJSXText(c) || (t.isJSXExpressionContainer(c) && !t.isJSXEmptyExpression(c.expression) && plain(c.expression))) run.push(c);
          else { flush(); out.push(c); }
        }
        flush();
        path.node.children = out;
      },
      JSXText(path) {
        const s = clean(path.node.value);
        if (words(s)) path.replaceWith(t.jsxExpressionContainer(say(s)));
      },
      JSXExpressionContainer(path) {
        if (path.node.__done) return;
        path.node.__done = true;
        const attr = t.isJSXAttribute(path.parent) ? path.parent.name.name : null;
        if (attr && !ATTRS.has(attr)) return;
        if (!t.isJSXEmptyExpression(path.node.expression)) path.node.expression = wrap(path.node.expression);
      },
      JSXAttribute(path) {
        const { name, value } = path.node;
        if (ATTRS.has(name.name) && t.isStringLiteral(value) && words(value.value)) path.node.value = t.jsxExpressionContainer(say(value.value));
      },
      'CallExpression|NewExpression': (path) => {
        if (path.node.__done) return;
        path.node.__done = true;
        const name = callee(path.node.callee);
        const args = path.node.arguments;
        if (CALLS.has(name) && args[0]) args[0] = wrap(args[0]);
        else if (SPEAKS.has(name)) args.forEach((a, i) => { if (i) args[i] = wrap(a); });
        else if (['t', '__t'].includes(name) && t.isStringLiteral(args[0])) onString(args[0].value.trim());
        else if (name === 't' && t.isConditionalExpression(args[0])) for (const b of [args[0].consequent, args[0].alternate]) if (t.isStringLiteral(b)) onString(b.value.trim());
      },
    },
  };
}
