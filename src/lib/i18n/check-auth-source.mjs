import ts from "typescript";

/** Scoped guard for visible JSX, accessible copy, notices and translation keys. */
export function checkAuthSource(source, keys) {
  const file = ts.createSourceFile("surface.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const findings = [];
  const visibleProps = new Set(["label", "title", "description", "eyebrow", "placeholder", "aria-label", "alt", "error", "message"]);
  const constants = new Map();
  function report(node, reason) { findings.push({ line: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1, reason }); }
  function text(node) {
    if (!node) return;
    if (ts.isStringLiteralLike(node)) { if (node.text.trim()) report(node, "Visible literal must use the message catalog"); }
    else if (ts.isTemplateExpression(node)) { if (node.head.text.trim() || node.templateSpans.some((span) => span.literal.text.trim())) report(node, "Visible template text must use the message catalog"); }
    else if (ts.isConditionalExpression(node)) { text(node.whenTrue); text(node.whenFalse); }
    else if (ts.isParenthesizedExpression(node)) text(node.expression);
    else if (ts.isBinaryExpression(node)) { text(node.left); text(node.right); }
    else if (ts.isIdentifier(node) && constants.has(node.text)) text(constants.get(node.text));
    else if (ts.isPropertyAccessExpression(node) && node.name.text === "message") report(node, "Translate API errors before displaying them");
  }
  function collect(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && ts.isStringLiteralLike(node.initializer)) constants.set(node.name.text, node.initializer);
    ts.forEachChild(node, collect);
  }
  collect(file);
  function visit(node) {
    if (ts.isJsxText(node) && node.text.trim()) report(node, "JSX text must use the message catalog");
    if (ts.isJsxExpression(node) && !ts.isJsxAttribute(node.parent)) text(node.expression);
    if (ts.isJsxAttribute(node) && visibleProps.has(node.name.getText(file)) && node.initializer) {
      const tag = node.parent.parent.tagName.getText(file);
      const keyProp = tag === "AuthShell" || tag === "AuthMessage";
      if (keyProp && ts.isStringLiteralLike(node.initializer)) {
        if (!keys.has(node.initializer.text)) report(node, "Unknown translation key");
      } else text(ts.isJsxExpression(node.initializer) ? node.initializer.expression : node.initializer);
    }
    if (ts.isCallExpression(node)) {
      const name = node.expression.getText(file);
      if (name === "t" && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0]) && !keys.has(node.arguments[0].text)) report(node, "Unknown translation key");
      if (name === "setError" || name === "setMessage") {
        const arg = node.arguments[0];
        if (arg && ts.isStringLiteralLike(arg) && arg.text && !keys.has(arg.text)) report(arg, "Notice must store a translation key");
      }
    }
    if (ts.isPropertyAssignment(node) && ["title", "description"].includes(node.name.getText(file))) text(node.initializer);
    ts.forEachChild(node, visit);
  }
  visit(file);
  return findings;
}
