#!/usr/bin/env node
/**
 * This script is temporary. It is used because the API of NumaHOP is not
 * compliant with the oas v3.1 REST specification.
 *
 * It scrapes the source code of NumaHOP using tree-sitter (web-tree-sitter and
 * the java grammar) and some regexes to get the information necessary to
 * document the API.
 *
 * It does not report on the usage of the API in the front-end yet.
 *
 * The links to the implementations point to the scraped revision of NumaHOP
 * (its tag, or its commit), the paths change between the versions.
 *
 * Usage: node developper_manual/scripts/grep_api/index.mjs <NumaHOP source> -o <markdown> [--ref <git ref>]
 */
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {parseArgs} from 'node:util';
import {Language, Parser, Query} from 'web-tree-sitter';

const require = createRequire(import.meta.url);

// Java package of the controllers, before and after its renaming.
const BACK_END_ROOTS = [
  'src/main/java/org/numahop/numahop',
  'src/main/java/fr/progilone/pgcn',
];

/*
 * Regexes, applied to the text of the annotations and of the arguments.
 */

// The path parameters out of the method arguments.
const PATH_VARIABLE = /@PathVariable(?:[(](?<realName>.*?)[)])?\sfinal\s(?<ty>[\w\s<>]*?)\s(?<varName>\w*)[),]/g;
// The query parameters out of the method arguments.
const REQUEST_PARAM = /@RequestParam(?:[(](?<param>(?:[^)]|\s)*?)[)])?\sfinal\s(?<ty>[\w\s<>]*)\s(?<varName>\w*)[),]/g;
const REQUEST_PARAM_NAME = /(?:name|value)\s=\s"(?<named>.*?)"|^"(?<unnamed>.*?)"$/;
const REQUEST_PARAM_REQUIRED = /required\s=\s(true|false)/;
const REQUEST_PARAM_DEFAULT = /defaultValue\s=\s"(?<dval>.*?)"/;
// The HTTP method, route and query parameters from the handler annotations.
const MAPPING_METHOD = /\s*@RequestMapping[(].*method\s=\sRequestMethod\.(?<method>GET|POST|DELETE)/;
const MAPPING_ROUTE = /\s*@RequestMapping[(].*value\s=\s"(?<route>[^"]*)"/;
const MAPPING_PARAMS = /\s*@RequestMapping[(].*params\s=\s(?:[{](?<single>[^}]*)[}]|"(?<multiple>[^"]*)")/s;
const ROLES = /@RolesAllowed[(](?<single>\w+)[)]|@RolesAllowed[(][{](?<multiple>.*)[}][)]/;

/*
 * Tree-sitter queries.
 */

// The class level annotations that can combine with method level ones.
const CLASS_QUERY = `
(class_declaration
    (modifiers) @meta
)
`;

// The methods name, body, annotations and parameters.
const HANDLER_QUERY = `
(method_declaration
	(modifiers
        (annotation
            name: (identifier) @req_map
            (#eq? @req_map "RequestMapping"))
    ) @meta
	type: (_) @ret_ty
	name: (_) @fun
	parameters: (formal_parameters) @args
    body: (_) @body
) @method
`;

/** The tag of the checked out revision of the source, or its commit. */
function sourceRef(source) {
  const git = (...args) => {
    const result = spawnSync('git', ['-C', source, ...args], {encoding: 'utf8'});
    return result.status === 0 ? result.stdout.trim() : '';
  };
  const ref = git('describe', '--tags', '--exact-match', 'HEAD') || git('rev-parse', 'HEAD');
  if (!ref) fail(`${source}: not a git checkout, give the revision with --ref.`);
  return ref;
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

/**
 * The files of a directory tree in the order of Python's os.walk: the files
 * of a directory in the order of the file system, then its sub-directories.
 */
function walk(root, include) {
  const files = [];
  const directories = [];
  const directory = fs.opendirSync(root);
  for (let entry = directory.readSync(); entry; entry = directory.readSync()) {
    const file = path.join(root, entry.name);
    const isDirectory =
      entry.isDirectory() ||
      (entry.isSymbolicLink() && fs.statSync(file, {throwIfNoEntry: false})?.isDirectory());
    if (isDirectory) {
      // Like os.walk, the symbolic links to directories are not followed.
      if (!entry.isSymbolicLink()) directories.push(file);
    } else if (include(file)) {
      files.push(file);
    }
  }
  directory.closeSync();
  for (const subdirectory of directories) files.push(...walk(subdirectory, include));
  return files;
}

const isBackEndController = (file) => {
  const name = path.basename(file);
  return name.endsWith('Controller.java') && name !== 'AbstractRestController.java';
};

/** Escapes the markdown html. */
const escape = (content) => content.replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** Captures of the matches of a query: [{name: text or node}]. */
function matches(query, node) {
  return query.matches(node).map((match) =>
    Object.fromEntries(match.captures.map((capture) => [capture.name, capture.node])),
  );
}

class Controller {
  constructor(root, file, queries, parser) {
    this.filePath = path.relative(root, file);
    const tree = parser.parse(fs.readFileSync(file, 'utf8'));
    const [controller] = matches(queries.controller, tree.rootNode);
    const baseRoute = controller.meta.text.match(MAPPING_ROUTE);
    if (!baseRoute) fail(`${file} controller base route not found.`);
    this.baseRoute = baseRoute.groups.route;
    this.handlers = matches(queries.handler, tree.rootNode).map(
      (match) => new Handler(this, match),
    );
  }

  routeWithoutPrefix() {
    return this.baseRoute.replace('/api/rest', '');
  }

  name() {
    return path.basename(this.filePath);
  }
}

class Handler {
  constructor(controller, match) {
    this.controller = controller;
    this.start = match.method.startPosition.row + 1;
    this.end = match.method.endPosition.row + 1;
    this.returnType = match.ret_ty.text;
    this.functionality = match.fun.text;
    this.roles = [];
    this.params = [];
    this.parseAnnotations(match.meta.text);
    this.parseArguments(
      match.args.text.replace(/^\(+/, '').replace(/\)+$/, '').replaceAll('\n', ''),
    );
  }

  parseAnnotations(meta) {
    const method = meta.match(MAPPING_METHOD);
    if (!method) fail(`${this.functionality} handler doesn't have a method`);
    this.method = method.groups.method;

    const roles = meta.match(ROLES);
    if (roles?.groups.single) this.roles.push(roles.groups.single);
    if (roles?.groups.multiple) this.roles.push(...roles.groups.multiple.replaceAll(' ', '').split(','));

    this.route = meta.match(MAPPING_ROUTE)?.groups.route ?? '';

    const params = meta.match(MAPPING_PARAMS);
    const list = params?.groups.single || params?.groups.multiple;
    if (list) this.params = list.split(',').map((p) => p.replace(/^[" ]+|[" ]+$/g, ''));
  }

  parseArguments(args) {
    this.pathVariables = new Map();
    for (const {groups} of args.matchAll(PATH_VARIABLE)) {
      const name = groups.realName || groups.varName;
      if (name) this.pathVariables.set(name, groups.ty);
    }
    this.queryParams = [...args.matchAll(REQUEST_PARAM)].map(({groups}) => {
      let name = groups.varName;
      let required = 'false';
      let defaultValue = null;
      if (groups.param) {
        const named = groups.param.match(REQUEST_PARAM_NAME);
        if (named) name = named.groups.named || named.groups.unnamed;
        required = groups.param.match(REQUEST_PARAM_REQUIRED)?.[1] ?? required;
        defaultValue = groups.param.match(REQUEST_PARAM_DEFAULT)?.groups.dval ?? null;
      }
      return {name, ty: groups.ty, required: required.toLowerCase() === 'true', defaultValue};
    });
  }

  locationLink(ref) {
    return `https://github.com/NumaHOP/NumaHOP/blob/${ref}/${this.controller.filePath}#L${this.start}-L${this.end}`;
  }
}

/**
 * A route path. The path parameters are equal whatever their names and are
 * ignored in the alphabetical sorting of the routes.
 */
class RoutePath {
  constructor(route) {
    this.segments = route.split('/').map((segment) =>
      segment.startsWith('{')
        ? {name: segment.slice(1, -1), parameter: true}
        : {name: segment, parameter: false},
    );
  }

  /** Identity of the path: "/user/{id}" and "/user/{identifier}" are equal. */
  key() {
    return this.segments.map((s) => (s.parameter ? '\u0000' : s.name)).join('/');
  }

  sortKey() {
    return this.segments.map((s) => (s.parameter ? '' : s.name)).join('');
  }

  toString() {
    return this.segments.map((s) => (s.parameter ? `\\{${s.name}\\}` : s.name)).join('/');
  }
}

class Route {
  constructor(routePath, method, implementation, param) {
    this.path = routePath;
    this.method = method;
    this.param = param;
    this.implementation = implementation;
  }

  renderRoles() {
    let roles = '\n**Required Role\\(s\\):** ';
    const {roles: list} = this.implementation;
    if (list.length === 1) roles += list[0];
    else if (list.length > 1) roles += list.map((role) => `\n- ${role}`).join('');
    else {
      roles +=
        'This method is either unprotected or the roles are verified manualy in the implementation. Check implementation details for more information.';
    }
    return roles;
  }

  renderQueryParams() {
    const params = this.implementation.queryParams;
    if (!params.length) return '';
    let table = `
**QueryParameters:**
| name | type | required | default value |
|-|-|-|-|
`;
    for (const param of params) {
      // The required value is a boolean: the Python script compared it with
      // "True", the column always says "no".
      table += `|${param.name}|\`${param.ty}\`|no|\`${param.defaultValue ?? 'None'}\`|\n`;
    }
    return table;
  }

  renderContent(ref) {
    const method = `<span api-method=${this.method}>${this.method}</span>`;
    const title = this.param.length
      ? `${method} ${this.path}?${this.param.join('&')}`
      : `${method} ${this.path}`;
    const {implementation} = this;
    const impl = `**Implementation:** [${implementation.controller.name()}](${implementation.locationLink(ref)})`;
    const returnType =
      implementation.returnType && implementation.returnType !== 'void'
        ? `**Response Body:** ${escape(implementation.returnType)}`
        : '';
    return `
### ${title}
${impl}

${this.renderRoles()}

**Functionality:** ${implementation.functionality}

**Request Body:** TODO

${this.renderQueryParams()}

${returnType}
`;
  }
}

/** The routes by path, then by HTTP method. */
class RouteIndex {
  constructor() {
    this.routes = new Map();
  }

  register(route) {
    const key = route.path.key();
    if (!this.routes.has(key)) this.routes.set(key, {path: route.path, methods: new Map()});
    const {methods} = this.routes.get(key);
    if (!methods.has(route.method)) methods.set(route.method, []);
    methods.get(route.method).push(route);
  }

  /** The groups sorted by path (stable: the ties keep their order). */
  groups() {
    return [...this.routes.values()].sort((a, b) => {
      const [x, y] = [a.path.sortKey(), b.path.sortKey()];
      return x < y ? -1 : x > y ? 1 : 0;
    });
  }
}

function renderGroup({path: routePath, methods}, ref) {
  let markdown = `---\n# ${routePath}\n`;
  if ([...methods.values()].some((routes) => routes.length > 1)) {
    markdown += '\n> Doesn\'t respect oas v3.1.\n\n';
  }
  for (const routes of methods.values()) {
    for (const route of routes) markdown += `${route.renderContent(ref)}\n`;
  }
  return markdown;
}

async function main() {
  const {values, positionals} = parseArgs({
    allowPositionals: true,
    options: {output: {type: 'string', short: 'o'}, ref: {type: 'string'}},
  });
  const [source] = positionals;
  if (!source || !values.output) {
    fail('Usage: node developper_manual/scripts/grep_api/index.mjs <NumaHOP source> -o <markdown>');
  }
  const backEnd = BACK_END_ROOTS.map((root) => path.join(source, root)).find((root) =>
    fs.existsSync(root),
  );
  if (!backEnd) fail(`${source}: no NumaHOP java sources found.`);
  const ref = values.ref ?? sourceRef(source);

  await Parser.init();
  const java = await Language.load(require.resolve('tree-sitter-java/tree-sitter-java.wasm'));
  const parser = new Parser();
  parser.setLanguage(java);
  const queries = {controller: new Query(java, CLASS_QUERY), handler: new Query(java, HANDLER_QUERY)};

  const index = new RouteIndex();
  for (const file of walk(backEnd, isBackEndController)) {
    const controller = new Controller(source, file, queries, parser);
    for (const handler of controller.handlers) {
      index.register(
        new Route(
          new RoutePath(controller.routeWithoutPrefix() + handler.route),
          handler.method,
          handler,
          handler.params,
        ),
      );
    }
  }

  const markdown = [
    '<!-- i18n:skip -->\n',
    '> This documentation page is temporary. When the api will be compliant the the oas v3.1 specification this page will be removed.\n',
    // No list of the routes: the table of contents of the page lists them.
    '# Api End Points\n',
    ...index.groups().map((group) => renderGroup(group, ref)),
  ].join('');
  fs.writeFileSync(values.output, markdown);
  console.log('Done');
}

await main();
