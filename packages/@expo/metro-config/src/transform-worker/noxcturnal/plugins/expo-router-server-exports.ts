import type {
  Code,
  DefinedNativePlugin,
  NativeNodePath,
  NativeScope,
  SourceFragment,
} from 'noxcturnal';
import path from 'path';

import {
  expoPluginInput,
  resolveInputFilename,
  isPathInsideRoot,
  type Noxcturnal,
  type NoxcturnalTransformInput,
} from '../noxcturnal-transformer';

interface ExpoRouterExportState {
  input: NoxcturnalTransformInput;
  enabled: boolean;
  isLoaderBundle: boolean;
  isServer: boolean;
  loaderReference?: string;
  performConstantFolding: boolean;
  /** Declarators to remove, by statement, so that each statement gets one edit. */
  removedDeclarators: Map<number, { statement: NativeNodePath; declaratorIds: Set<number> }>;
  /** Loader bundle: locals that a local `export { name as loader }` exports. */
  loaderSpecifierLocals: Set<string>;
  /** Loader bundle: non-loader exports that stay as locals only if retained code uses them. */
  deferredExports: DeferredExport[];
  /** Loader bundle: removed code, whose references do not keep a deferred export. */
  removedRanges: SourceRange[];
  programScope?: NativeScope;
}

type SourceRange = { readonly start: number; readonly end: number };

type EditablePath = { remove(): void; replaceWith(code: Code): void };

type DeferredExport =
  | { kind: 'function'; statement: EditablePath; name: string; source: SourceFragment }
  | {
      kind: 'variable';
      statement: EditablePath;
      declarationKind: string;
      declarators: {
        id: number;
        name: string | undefined;
        source: SourceFragment;
        range: SourceRange;
      }[];
    };

function isRemovedSpecifier(state: ExpoRouterExportState, exported: string): boolean {
  return state.isLoaderBundle ? exported !== 'loader' : exported === 'loader';
}

export function createExpoRouterServerExportsPlugin(
  nox: Noxcturnal
): DefinedNativePlugin<ExpoRouterExportState> {
  return nox.defineNativePlugin<ExpoRouterExportState>({
    name: 'expo-router-server-exports',
    editEffect: 'bindings',
    contract: {
      metadata: { writes: ['loaderReference', 'performConstantFolding'] },
    },
    createState: (context) => {
      const input = expoPluginInput(context);
      const routerRootOption = input.options.customTransformOptions?.routerRoot;
      const routerRoot = typeof routerRootOption === 'string' ? decodeURI(routerRootOption) : 'app';
      const absoluteRouterRoot = path.isAbsolute(routerRoot)
        ? routerRoot
        : path.join(input.projectRoot, routerRoot);
      return {
        input,
        enabled: isPathInsideRoot(absoluteRouterRoot, resolveInputFilename(input)),
        isLoaderBundle: String(input.options.customTransformOptions?.isLoaderBundle) === 'true',
        isServer: input.options.customTransformOptions?.environment === 'node',
        performConstantFolding: false,
        removedDeclarators: new Map(),
        loaderSpecifierLocals: new Set(),
        deferredExports: [],
        removedRanges: [],
      };
    },
    visitors: [
      nox.defineVisitor('ExportDefaultDeclaration', {}, (exportPath, state) => {
        if (!state.enabled) return;
        if (!state.isLoaderBundle) return;
        exportPath.remove();
        state.removedRanges.push(exportPath);
        state.performConstantFolding = true;
      }),
      nox.defineVisitor(
        'ExportNamedDeclaration',
        {
          fields: ['source', 'exportKind'],
          scope: true,
          ancestry: {
            mode: 'parent',
            routes: {
              VariableDeclaration: {
                children: { declarations: { route: 'VariableDeclarator' } },
              },
            },
          },
          children: {
            declaration: {
              route: 'FunctionDeclaration|VariableDeclaration',
              fields: ['nodeKind', 'name', 'kind'],
              children: {
                declarations: {
                  route: 'VariableDeclarator',
                  children: {
                    id: {
                      route: 'Identifier|ObjectPattern|ArrayPattern',
                      fields: ['name'],
                    },
                  },
                },
              },
            },
            specifiers: { route: 'ExportSpecifier', fields: ['local', 'exported', 'exportKind'] },
          },
        },
        (exportPath, state) => {
          if (!state.enabled) return;
          if (exportPath.node.exportKind && exportPath.node.exportKind !== 'value') return;
          const specifiers = exportPath.getChildList('specifiers');
          if (specifiers.length > 0) {
            const retained = specifiers.filter((specifier) => {
              if (specifier.node.exportKind !== 'value') return true;
              if (specifier.node.exported === 'loader') {
                state.loaderReference = resolveInputFilename(state.input);
                const local = specifier.node.local;
                if (exportPath.node.source == null && typeof local === 'string') {
                  state.loaderSpecifierLocals.add(local);
                }
              }
              return !isRemovedSpecifier(state, specifier.node.exported);
            });
            if (retained.length === specifiers.length) return;
            state.performConstantFolding = true;
            if (exportPath.node.source == null) {
              const removed = specifiers.filter((specifier) => !retained.includes(specifier));
              state.removedRanges.push(...removed);
              removeUnusedLocalDeclarations(
                exportPath.scope,
                removed.map((specifier) => specifier.node.local),
                removed,
                state.removedDeclarators
              );
            }
            if (retained.length === 0) {
              exportPath.remove();
            } else {
              const source = exportPath.node.source;
              exportPath.replaceWith({
                kind: 'composite',
                parts: [
                  'export { ',
                  ...retained.flatMap((specifier, index) => [
                    ...(index === 0 ? [] : [', ']),
                    specifier.getSource(),
                  ]),
                  ' }',
                  ...(typeof source === 'string' ? [` from ${JSON.stringify(source)}`] : []),
                  ';',
                ],
              });
            }
            return;
          }
          if (exportPath.node.source) return;
          const declaration = exportPath.getChild('declaration');
          if (!declaration) return;
          if (declaration.node.type === 'Function') {
            const name = declaration.node.name;
            if (typeof name !== 'string') {
              throw declaration.buildCodeFrameError(
                'FunctionDeclaration route omitted its parsed declaration name'
              );
            }
            if (name === 'loader') {
              state.loaderReference = resolveInputFilename(state.input);
            }
            const remove = state.isLoaderBundle
              ? name !== 'loader'
              : name === 'loader' || (!state.isServer && name === 'generateMetadata');
            if (!remove) return;
            state.performConstantFolding = true;
            if (state.isLoaderBundle) {
              state.programScope ??= exportPath.scope.getProgramParent();
              state.deferredExports.push({
                kind: 'function',
                statement: exportPath,
                name,
                source: declaration.getSource(),
              });
            } else {
              exportPath.remove();
            }
            return;
          }
          if (declaration.node.type !== 'VariableDeclaration') return;
          const declarators = declaration.getChildList('declarations').map((declarator) => {
            const id = declarator.getChild('id');
            return {
              id: declarator.id,
              name: id?.node.type === 'Identifier' ? id.node.name : undefined,
              source: declarator.getSource(),
              range: { start: declarator.start, end: declarator.end },
            };
          });
          const retained = declarators.filter(({ name }) => {
            if (name === 'loader') {
              state.loaderReference = resolveInputFilename(state.input);
            }
            return state.isLoaderBundle
              ? name === 'loader'
              : name !== 'loader' && (state.isServer || name !== 'generateMetadata');
          });
          if (retained.length === declarators.length) return;
          state.performConstantFolding = true;
          const kind = declaration.node.kind;
          if (typeof kind !== 'string') {
            throw declaration.buildCodeFrameError(
              'VariableDeclaration route omitted its parsed declaration kind'
            );
          }
          if (state.isLoaderBundle) {
            state.programScope ??= exportPath.scope.getProgramParent();
            state.deferredExports.push({
              kind: 'variable',
              statement: exportPath,
              declarationKind: kind,
              declarators,
            });
          } else if (retained.length === 0) {
            exportPath.remove();
          } else {
            exportPath.replaceWith({
              kind: 'composite',
              parts: variableDeclarationParts('export ', kind, retained),
            });
          }
        }
      ),
    ],
    post(context, state) {
      if (!state.enabled) return;
      applyDeferredExports(state);
      for (const { statement, declaratorIds } of state.removedDeclarators.values()) {
        removeDeclarators(statement, declaratorIds);
      }
      if (state.loaderReference) {
        context.metadata.set('loaderReference', state.loaderReference);
      }
      if (state.performConstantFolding) {
        context.metadata.set('performConstantFolding', true);
      }
    },
  });
}

function variableDeclarationParts(
  prefix: string,
  kind: string,
  declarators: readonly { source: SourceFragment }[]
): (string | SourceFragment)[] {
  if (declarators.length === 0) return [];
  return [
    `${prefix}${kind} `,
    ...declarators.flatMap(({ source }, index) => [...(index === 0 ? [] : [', ']), source]),
    ';',
  ];
}

const isInsideRange = (range: SourceRange, reference: SourceRange) =>
  reference.start >= range.start && reference.end <= range.end;

/**
 * Applies the loader bundle edits to the deferred non-loader exports. Each export becomes a local
 * when retained code uses it, and is removed otherwise. Removing one export can leave another
 * unused, so this repeats until nothing changes.
 */
function applyDeferredExports(state: ExpoRouterExportState): void {
  const scope = state.programScope;
  if (!scope || state.deferredExports.length === 0) return;
  const removedRanges = [...state.removedRanges];
  // A destructuring declarator stays only when a loader specifier names one of its bindings.
  const loaderLocalDeclaratorIds = new Set(
    [...state.loaderSpecifierLocals].map((name) => scope.getBinding(name)?.path?.id)
  );
  const isKeptPattern = (declarator: { id: number; name: string | undefined }) =>
    declarator.name === undefined && loaderLocalDeclaratorIds.has(declarator.id);
  const candidateNames = new Set<string>();
  for (const deferred of state.deferredExports) {
    if (deferred.kind === 'function') {
      candidateNames.add(deferred.name);
      continue;
    }
    for (const declarator of deferred.declarators) {
      if (declarator.name === undefined) {
        if (!isKeptPattern(declarator)) removedRanges.push(declarator.range);
      } else if (declarator.name !== 'loader') {
        candidateNames.add(declarator.name);
      }
    }
  }

  const removedNames = new Set<string>();
  let hasRemoved = true;
  while (hasRemoved) {
    hasRemoved = false;
    for (const name of candidateNames) {
      if (removedNames.has(name)) continue;
      const binding = scope.getBinding(name);
      const declaration = binding?.path;
      if (!binding || !declaration) continue;
      // Type references such as `typeof getData` are neither reads nor writes.
      const isUsed = binding.references.some(
        (reference) =>
          (reference.read || reference.write) &&
          !isInsideRange(declaration, reference) &&
          !removedRanges.some((range) => isInsideRange(range, reference))
      );
      if (!isUsed) {
        removedNames.add(name);
        removedRanges.push(declaration);
        hasRemoved = true;
      }
    }
  }

  for (const deferred of state.deferredExports) {
    if (deferred.kind === 'function') {
      if (removedNames.has(deferred.name)) {
        deferred.statement.remove();
      } else {
        deferred.statement.replaceWith({ kind: 'composite', parts: [deferred.source] });
      }
      continue;
    }
    const exported = deferred.declarators.filter(({ name }) => name === 'loader');
    const unexported = deferred.declarators.filter((declarator) =>
      declarator.name === undefined
        ? isKeptPattern(declarator)
        : declarator.name !== 'loader' && !removedNames.has(declarator.name)
    );
    if (exported.length === 0 && unexported.length === 0) {
      deferred.statement.remove();
      continue;
    }
    deferred.statement.replaceWith({
      kind: 'composite',
      parts: [
        ...variableDeclarationParts('', deferred.declarationKind, unexported),
        ...(unexported.length > 0 && exported.length > 0 ? [' '] : []),
        ...variableDeclarationParts('export ', deferred.declarationKind, exported),
      ],
    });
  }
}

function removeUnusedLocalDeclarations(
  scope: NativeScope,
  names: readonly unknown[],
  removedSpecifiers: readonly SourceRange[],
  removedDeclaratorsByStatement: ExpoRouterExportState['removedDeclarators']
): void {
  for (const name of new Set(names)) {
    const declaration = findUnusedTopLevelDeclaration(scope, name, removedSpecifiers);
    if (!declaration) continue;
    if (declaration.type !== 'VariableDeclarator') {
      declaration.remove();
      continue;
    }
    const statement = declaration.parentPath!;
    const group = removedDeclaratorsByStatement.get(statement.id) ?? {
      statement,
      declaratorIds: new Set<number>(),
    };
    group.declaratorIds.add(declaration.id);
    removedDeclaratorsByStatement.set(statement.id, group);
  }
}

/**
 * Returns the function, class, or single-name variable declarator of `name` when it is
 * declared at the top level and only the removed specifiers refer to it.
 */
function findUnusedTopLevelDeclaration(
  scope: NativeScope,
  name: unknown,
  removedSpecifiers: readonly SourceRange[]
): NativeNodePath | null {
  if (typeof name !== 'string') return null;
  const binding = scope.getBinding(name);
  const declaration = binding?.path;
  if (!binding || !declaration) return null;
  // Type references such as `typeof getData` are neither reads nor writes.
  const isUsed = binding.references.some(
    (reference) =>
      (reference.read || reference.write) &&
      !isInsideRange(declaration, reference) &&
      !removedSpecifiers.some((specifier) => isInsideRange(specifier, reference))
  );
  if (isUsed) return null;
  if (declaration.type === 'Function' || declaration.type === 'Class') {
    return declaration.parent?.type === 'Program' ? declaration : null;
  }
  const statement = declaration.parentPath;
  const isSingleNameDeclarator =
    declaration.type === 'VariableDeclarator' && binding.declaration?.parentId === declaration.id;
  if (
    !isSingleNameDeclarator ||
    statement?.type !== 'VariableDeclaration' ||
    statement.parent?.type !== 'Program'
  ) {
    return null;
  }
  return declaration;
}

function removeDeclarators(statement: NativeNodePath, declaratorIds: ReadonlySet<number>): void {
  const declarators = statement.getChildList('declarations');
  const retained = declarators.filter((declarator) => !declaratorIds.has(declarator.id));
  if (retained.length === 0) {
    statement.remove();
    return;
  }
  statement.replaceWith({
    kind: 'composite',
    parts: [
      statement.sourceText().slice(0, declarators[0]!.start - statement.start),
      ...retained.flatMap((declarator, index) => [
        ...(index === 0 ? [] : [', ']),
        declarator.getSource(),
      ]),
      ';',
    ],
  });
}
