import { nodesIn, ts } from './source.mjs';

/** The names a declaration binds: one, or those of its pattern. */
const namesIn = (name) =>
  ts.isIdentifier(name)
    ? [name]
    : name.elements.flatMap((each) =>
        ts.isOmittedExpression(each) ? [] : namesIn(each.name),
      );

/** What a node declares for what is in it, or for its neighbours where it is a statement. */
function declaredBy(node) {
  if (ts.isVariableStatement(node)) return declaredBy(node.declarationList);
  if (ts.isVariableDeclarationList(node))
    return node.declarations.flatMap(({ name }) => namesIn(name));
  if (ts.isFunctionDeclaration(node)) return node.name ? [node.name] : [];
  if (ts.isCatchClause(node))
    return node.variableDeclaration
      ? namesIn(node.variableDeclaration.name)
      : [];
  return [];
}
function declaredIn(scope) {
  if (ts.isFunctionLike(scope))
    return scope.parameters.flatMap(({ name }) => namesIn(name));
  if (ts.isForStatement(scope) || ts.isForOfStatement(scope))
    return scope.initializer && ts.isVariableDeclarationList(scope.initializer)
      ? declaredBy(scope.initializer)
      : [];
  if (scope.statements) return scope.statements.flatMap(declaredBy);
  return declaredBy(scope);
}

/** Where a name that is used was bound in the file; undefined where it was imported, or is everybody's. */
function bindingOf(used) {
  for (let scope = used.parent; scope; scope = scope.parent) {
    const found = declaredIn(scope).find(({ text }) => text === used.text);
    if (found) return found;
  }
  return undefined;
}

/** The names used in a node, and not those of members, types or declarations. */
const usedIn = (node) =>
  nodesIn(node).filter((each) => {
    if (!ts.isIdentifier(each)) return false;
    const { parent } = each;
    if (ts.isPropertyAccessExpression(parent)) return parent.name !== each;
    if (ts.isShorthandPropertyAssignment(parent)) return true;
    if (parent.name === each || parent.propertyName === each) return false;
    for (let up = parent; up && up !== node; up = up.parent)
      if (ts.isTypeNode(up)) return false;
    return true;
  });

/** The declaration a name is of: a parameter, a variable or a function. */
function declarationOf(binding) {
  let node = binding.parent;
  while (
    ts.isBindingElement(node) ||
    ts.isObjectBindingPattern(node) ||
    ts.isArrayBindingPattern(node)
  )
    node = node.parent;
  return node;
}

/** The value an expression is a member of, as `context` is of `context.db`. */
function rootOf(expression) {
  let node = expression;
  while (
    ts.isPropertyAccessExpression(node) ||
    ts.isElementAccessExpression(node) ||
    ts.isNonNullExpression(node) ||
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node)
  )
    node = node.expression;
  return node;
}

/** What a transaction is opened on, from the expression it is executed of; undefined where it is none. */
function openedOn(expression) {
  const node = rootOf(expression);
  if (ts.isIdentifier(node)) {
    const binding = bindingOf(node);
    const { initializer } = binding ? declarationOf(binding) : {};
    return initializer && openedOn(initializer);
  }
  if (!ts.isCallExpression(node)) return undefined;
  const { expression: callee } = node;
  if (!ts.isPropertyAccessExpression(callee)) return undefined;
  return callee.name.text === 'transaction'
    ? callee.expression
    : openedOn(callee.expression);
}

/**
 * All that stands for what a database came with: the parameter it is of, with every name that has it or a
 * member of it, and every function that uses one. What such a one was asked for is only a value.
 */
function cameWith(database) {
  const given = new Set();
  const from = (expression) => {
    const root = rootOf(expression);
    const binding = ts.isIdentifier(root) ? bindingOf(root) : undefined;
    if (!binding || given.has(binding)) return;
    const declared = declarationOf(binding);
    if (declared.name)
      for (const name of namesIn(declared.name)) given.add(name);
    if (declared.initializer) from(declared.initializer);
  };
  from(database);

  const isGiven = (used) => given.has(bindingOf(used));
  const has = (value) => {
    const root = rootOf(value);
    if (ts.isIdentifier(root)) return isGiven(root);
    if (ts.isFunctionLike(root)) return usedIn(root).some(isGiven);
    if (ts.isObjectLiteralExpression(root))
      return root.properties.some((each) => {
        if (ts.isShorthandPropertyAssignment(each)) return isGiven(each.name);
        if (ts.isMethodDeclaration(each)) return has(each);
        const of = each.initializer ?? each.expression;
        return of !== undefined && has(of);
      });
    if (ts.isArrayLiteralExpression(root)) return root.elements.some(has);
    if (ts.isConditionalExpression(root))
      return has(root.whenTrue) || has(root.whenFalse);
    return false;
  };
  const declarations = nodesIn(database.getSourceFile()).filter(
    (node) =>
      (ts.isVariableDeclaration(node) && node.initializer) ||
      (ts.isFunctionDeclaration(node) && node.name),
  );
  for (let before = -1; before < given.size;) {
    before = given.size;
    for (const node of declarations)
      if (has(ts.isFunctionDeclaration(node) ? node : node.initializer))
        for (const name of namesIn(node.name)) given.add(name);
  }
  return isGiven;
}

/** What a call runs its callback in a transaction of, by `execute` or by `undoable`; undefined where it is no such call. */
function transactionOf(call) {
  const { expression: callee, arguments: given } = call;
  if (ts.isIdentifier(callee) && callee.text === 'undoable')
    return given[0] && openedOn(given[0]);
  return ts.isPropertyAccessExpression(callee) && callee.name.text === 'execute'
    ? openedOn(callee.expression)
    : undefined;
}

/**
 * What is used in a transaction and is not of it: in the callback of `db.transaction()...execute(...)`, or of
 * `undoable(db.transaction()..., ...)`, each name that stands for `db` or for anything given with it. A callback that is a function of the file's is
 * looked into, and one that is imported has what it is given alone.
 */
export function usedOutside(file) {
  const found = new Set();
  for (const call of nodesIn(file)) {
    if (!ts.isCallExpression(call)) continue;
    const database = transactionOf(call);
    if (!database) continue;
    const isGiven = cameWith(database);
    for (const argument of call.arguments.slice(-1))
      for (const used of usedIn(argument)) if (isGiven(used)) found.add(used);
  }
  return [...found];
}
