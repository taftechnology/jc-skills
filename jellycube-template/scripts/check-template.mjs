// Generated from jellycube-core by scripts/build-template-checker.mjs. Do not edit by hand.

// check-template-entry.ts
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

// engines/mcp/templateRules/helpers.ts
var CMS_ATTRIBUTES = /* @__PURE__ */ new Set([
  "data-cms-list",
  "data-cms-sort",
  "data-cms-filter",
  "data-cms-limit",
  "data-cms-offset",
  "data-cms-exclude",
  "data-cms-hide-empty",
  "data-cms-item",
  "data-cms-empty",
  "data-cms-field",
  "data-cms-format",
  "data-cms-text",
  "data-cms-attr",
  "data-cms-if",
  "data-cms-date",
  "data-cms-locale",
  "data-cms-each",
  "data-cms-each-item",
  "data-cms-start",
  "data-cms-fields",
  "data-cms-fields-exclude",
  "data-cms-field-item",
  "data-cms-field-label",
  "data-cms-field-value",
  "data-cms-image-class",
  "data-cms-link-class"
]);
var COLLECTION_NAME = /^[a-z][a-z0-9-]{0,47}$/;
var FIELD = /^[A-Za-z][A-Za-z0-9_]{0,47}$/;
var NAME = /^@?[A-Za-z][A-Za-z0-9_]{0,47}$/;
var PLACEHOLDER = /\{\s*(@?[A-Za-z][A-Za-z0-9_]{0,47})(?:\s*\?\?\s*(@?[A-Za-z][A-Za-z0-9_]{0,47}))?\s*(?:\|\s*(url|date)\s*)?\}/g;
var BLOCKED_ATTRIBUTES = /* @__PURE__ */ new Set(["style", "srcdoc", "srcset", "imagesrcset", "is", "xmlns"]);
var ISLAND_TAG = /^[a-z][a-z0-9-]{1,40}$/;
var DATE_PRESETS = /* @__PURE__ */ new Set(["full", "long", "medium", "short", "iso"]);
var CONFIG_NAMES = ["astro.config.mjs", "astro.config.js", "astro.config.ts", "astro.config.mts", "astro.config.cjs"];
var CMS_MANIFEST_PATH = "public/_jellycube/cms.json";
function isMarkupPath(path) {
  return /\.(astro|html)$/.test(path) && (path.startsWith("src/") || path.startsWith("public/"));
}
var HOST_SCAN_EXTENSIONS = /\.(astro|html|css|ts|js|json|md)$/i;
var HOST_SCAN_SKIP = /* @__PURE__ */ new Set(["package.json", "package-lock.json", "pnpm-lock.yaml", "yarn.lock", "bun.lock", "bun.lockb"]);
function isHostScanPath(path) {
  return HOST_SCAN_EXTENSIONS.test(path) && !HOST_SCAN_SKIP.has(path.split("/").pop() ?? "");
}
function textOf(context, path) {
  return context.byPath.get(path)?.text ?? "";
}
function field(value, name) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return void 0;
  return value[name];
}
function record(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return {};
  return value;
}
function tagsOf(source) {
  const body = source.replace(/^---[\s\S]*?\n---/, (block) => block.replace(/[^\n]/g, " "));
  const tags = [];
  const tagPattern = /<([a-zA-Z][\w.:-]*)((?:\s+(?:[^\s=>{"']+(?:\s*=\s*(?:"[^"]*"|'[^']*'|\{(?:[^{}]|\{[^{}]*\})*\}|[^\s>]+))?|\{[^{}]*\}))*)\s*\/?>/g;
  let match;
  while ((match = tagPattern.exec(body)) !== null) {
    const line = body.slice(0, match.index).split("\n").length;
    const attrs = /* @__PURE__ */ new Map();
    const attrPattern = /([^\s=>{"']+)(?:\s*=\s*("([^"]*)"|'([^']*)'|(\{(?:[^{}]|\{[^{}]*\})*\})|([^\s>]+)))?/g;
    let attr;
    while ((attr = attrPattern.exec(match[2] ?? "")) !== null) {
      const value = attr[3] ?? attr[4] ?? attr[6] ?? (attr[5] !== void 0 ? null : "");
      attrs.set(attr[1] ?? "", { value, expression: attr[5] !== void 0 });
    }
    tags.push({ name: match[1] ?? "", attrs, line });
  }
  return { tags, body };
}
function decodeEntities(value) {
  return value.replace(/&(#x[0-9a-f]+|#[0-9]+|quot|apos|amp|lt|gt);/gi, (whole, entity) => {
    const lower = entity.toLowerCase();
    const named = { quot: '"', apos: "'", amp: "&", lt: "<", gt: ">" };
    const decoded = named[lower];
    if (decoded !== void 0) return decoded;
    const code = lower.startsWith("#x") ? Number.parseInt(lower.slice(2), 16) : Number.parseInt(lower.slice(1), 10);
    return Number.isInteger(code) && code > 0 && code <= 1114111 ? String.fromCodePoint(code) : whole;
  });
}
function nearPlaceholders(template) {
  return template.match(/\{\s*@?[A-Za-z][^{}"]*\}/g) ?? [];
}
function validPlaceholders(template) {
  return new Set(template.match(PLACEHOLDER) ?? []);
}
function parseMarkup(files2) {
  return files2.filter((file) => isMarkupPath(file.path)).map((file) => {
    const source = file.text ?? "";
    const parsed = tagsOf(source);
    return {
      path: file.path,
      source,
      body: parsed.body,
      tags: parsed.tags,
      isPage: file.path.startsWith("src/pages/")
    };
  });
}
function collectFacts(markup) {
  const listNames = /* @__PURE__ */ new Set();
  let usesBindings = false;
  for (const file of markup) {
    for (const tag of file.tags) {
      for (const [name, attribute] of tag.attrs) {
        const lower = name.toLowerCase();
        if (!lower.startsWith("data-cms-")) continue;
        usesBindings = true;
        if (lower !== "data-cms-list" || attribute.expression || attribute.value === null) continue;
        const value = attribute.value.trim();
        if (value === "@current" || COLLECTION_NAME.test(value)) listNames.add(value);
      }
    }
  }
  return { listNames, usesBindings };
}
function entriesOf(value) {
  return value === null || value === void 0 ? [] : Object.entries(value);
}
function manifestShellPaths(context) {
  const manifest = record(context.cmsManifest);
  const fallback = record(field(manifest, "fallback"));
  const paths = [
    { label: "fallback.list", value: field(fallback, "list") },
    { label: "fallback.item", value: field(fallback, "item") }
  ];
  for (const [name, entry] of entriesOf(field(manifest, "collections"))) {
    if (!COLLECTION_NAME.test(name)) continue;
    paths.push({ label: `collections.${name}.list`, value: field(entry, "list") });
    paths.push({ label: `collections.${name}.item`, value: field(entry, "item") });
  }
  return paths;
}
function isShellPath(value) {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && value.length <= 512 && !value.includes("\\") && !value.includes(":") && !value.split("/").some((segment) => segment === "." || segment === "..");
}
function pagePathExists(context, path) {
  const parts = path.split("/").filter(Boolean);
  const candidates = context.pages.map((page) => page.slice("src/pages/".length, -".astro".length).split("/").filter((segment) => segment !== "index"));
  return candidates.some((segments) => segments.length === parts.length && segments.every((segment, index) => segment.startsWith("[") || segment === parts[index])) || context.paths.some((file) => file === `src/pages/${parts.join("/")}.md` || file === `src/pages/${parts.join("/")}.html`);
}

// engines/mcp/templateRules/rules/astro4BestEffort.ts
var astro4BestEffortRule = {
  id: "astro-4-best-effort",
  run(context) {
    if (context.astroRange === null) return;
    const match = /(\d+)/.exec(context.astroRange);
    const major = match?.[1] === void 0 ? null : Number.parseInt(match[1], 10);
    if (major === 4) {
      context.add("warning", "astro-4-best-effort", "Astro 4 is converted best effort; some layouts may fall back to code-only.", "package.json");
    }
  }
};

// engines/mcp/templateRules/rules/cmsAttr.ts
var cmsAttrRule = {
  id: "cms-attr",
  run(context) {
    for (const file of context.markup) {
      for (const tag of file.tags) {
        for (const [name, attribute] of tag.attrs) {
          if (name.toLowerCase() !== "data-cms-attr" || attribute.expression || attribute.value === null) continue;
          const parts = attribute.value.split(";").filter((piece) => piece.trim());
          if (parts.length > 16) {
            context.add("warning", "cms-attr", "Only the first 16 attribute bindings are used.", file.path, tag.line);
          }
          for (const part of parts) {
            const index = part.indexOf("=");
            if (index <= 0) {
              context.add("warning", "cms-attr", `"${part.trim()}" has no name= and is ignored (a ";" inside a value splits it).`, file.path, tag.line);
              continue;
            }
            const attrName = part.slice(0, index).trim();
            const attrLower = attrName.toLowerCase();
            if (!/^[a-z][a-z0-9_.:-]{0,63}$/i.test(attrName) || attrLower.startsWith("on") || attrLower.startsWith("data-cms-") || attrLower.startsWith("xmlns") || BLOCKED_ATTRIBUTES.has(attrLower)) {
              context.add(
                "warning",
                "cms-attr",
                `"${attrName}" cannot be bound (event handlers, style, srcdoc, srcset, imagesrcset, is, xmlns, data-cms-*).`,
                file.path,
                tag.line
              );
            }
          }
        }
      }
    }
  }
};

// engines/mcp/templateRules/rules/cmsCount.ts
var cmsCountRule = {
  id: "cms-count",
  run(context) {
    for (const file of context.markup) {
      for (const tag of file.tags) {
        for (const [name, attribute] of tag.attrs) {
          const lower = name.toLowerCase();
          if (lower !== "data-cms-limit" && lower !== "data-cms-offset") continue;
          if (attribute.expression || attribute.value === null) continue;
          const text = attribute.value.trim();
          if (!/^\d{1,6}$/.test(text)) {
            context.add("warning", "cms-count", `${name}="${attribute.value}" is ignored (digits only).`, file.path, tag.line);
          } else if (Number(text) > 500) {
            context.add("note", "cms-count", `${name} is capped at 500.`, file.path, tag.line);
          }
        }
      }
    }
  }
};

// engines/mcp/templateRules/rules/cmsDate.ts
var cmsDateRule = {
  id: "cms-date",
  run(context) {
    for (const file of context.markup) {
      for (const tag of file.tags) {
        for (const [name, attribute] of tag.attrs) {
          if (name.toLowerCase() !== "data-cms-date" || attribute.expression || attribute.value === null) continue;
          const text = attribute.value.trim();
          if (!DATE_PRESETS.has(text) && !/(yyyy|MMMM|MMM|MM|M|dd|d|EEEE|EEE)/.test(text)) {
            context.add(
              "warning",
              "cms-date",
              "data-cms-date is a preset (full, long, medium, short, iso) or a yyyy/MMMM/MMM/MM/M/dd/d/EEEE/EEE pattern.",
              file.path,
              tag.line
            );
          }
        }
      }
    }
  }
};

// engines/mcp/templateRules/rules/cmsExclude.ts
var cmsExcludeRule = {
  id: "cms-exclude",
  run(context) {
    for (const file of context.markup) {
      for (const tag of file.tags) {
        for (const [name, attribute] of tag.attrs) {
          if (name.toLowerCase() !== "data-cms-exclude" || attribute.expression || attribute.value === null) continue;
          if (attribute.value.trim() !== "current") {
            context.add("warning", "cms-exclude", 'data-cms-exclude only understands "current".', file.path, tag.line);
          }
        }
      }
    }
  }
};

// engines/mcp/templateRules/rules/cmsFilter.ts
var cmsFilterRule = {
  id: "cms-filter",
  run(context) {
    for (const file of context.markup) {
      for (const tag of file.tags) {
        for (const [name, attribute] of tag.attrs) {
          if (name.toLowerCase() !== "data-cms-filter" || attribute.expression || attribute.value === null) continue;
          const text = attribute.value.trim();
          for (const part of text.split(";").filter((piece) => piece.trim())) {
            if (!/^\s*([A-Za-z][A-Za-z0-9_]{0,47})\s*(!=|=)\s*(.*?)\s*$/.test(part)) {
              context.add("warning", "cms-filter", `Filter "${part.trim()}" is ignored (use field=value or field!=value).`, file.path, tag.line);
            }
          }
          if (text.split(";").filter((piece) => piece.trim()).length > 8) {
            context.add("warning", "cms-filter", "Only the first 8 filters are used.", file.path, tag.line);
          }
        }
      }
    }
  }
};

// engines/mcp/templateRules/rules/cmsFormat.ts
var cmsFormatRule = {
  id: "cms-format",
  run(context) {
    for (const file of context.markup) {
      for (const tag of file.tags) {
        for (const [name, attribute] of tag.attrs) {
          if (name.toLowerCase() !== "data-cms-format" || attribute.expression || attribute.value === null) continue;
          if (!["markdown", "date", "text"].includes(attribute.value.trim())) {
            context.add("warning", "cms-format", 'data-cms-format is "markdown" or "date".', file.path, tag.line);
          }
        }
      }
    }
  }
};

// engines/mcp/templateRules/rules/cmsItem.ts
var cmsItemRule = {
  id: "cms-item",
  run(context) {
    for (const file of context.markup) {
      for (const tag of file.tags) {
        for (const [name, attribute] of tag.attrs) {
          if (name.toLowerCase() !== "data-cms-item" || attribute.expression || attribute.value === null) continue;
          const text = attribute.value.trim();
          if (text !== "" && text !== "first") {
            context.add("warning", "cms-item", 'data-cms-item takes no value, or "first".', file.path, tag.line);
          }
        }
      }
    }
  }
};

// engines/mcp/templateRules/rules/cmsListName.ts
var cmsListNameRule = {
  id: "cms-list-name",
  run(context) {
    for (const file of context.markup) {
      for (const tag of file.tags) {
        for (const [name, attribute] of tag.attrs) {
          if (name.toLowerCase() !== "data-cms-list" || attribute.expression || attribute.value === null) continue;
          const value = attribute.value.trim();
          if (value !== "@current" && !COLLECTION_NAME.test(value)) {
            context.add("warning", "cms-list-name", `data-cms-list="${attribute.value}" is not a collection name (^[a-z][a-z0-9-]{0,47}$) or @current.`, file.path, tag.line);
          }
        }
      }
    }
  }
};

// engines/mcp/templateRules/rules/cmsManifestPage.ts
var MANIFEST = "public/_jellycube/cms.json";
var cmsManifestPageRule = {
  id: "cms-manifest-page",
  run(context) {
    for (const shell of manifestShellPaths(context)) {
      if (!isShellPath(shell.value)) continue;
      const path = shell.value;
      if (!pagePathExists(context, path)) {
        context.add("warning", "cms-manifest-page", `${shell.label}: no page in src/pages builds ${path}.`, MANIFEST);
      }
    }
  }
};

// engines/mcp/templateRules/rules/cmsManifestPath.ts
var MANIFEST2 = "public/_jellycube/cms.json";
var cmsManifestPathRule = {
  id: "cms-manifest-path",
  run(context) {
    for (const shell of manifestShellPaths(context)) {
      if (shell.value === void 0 || shell.value === null || isShellPath(shell.value)) continue;
      context.add("warning", "cms-manifest-path", `${shell.label}: "${String(shell.value)}" is not a site path like /events/harvest-supper; it is dropped.`, MANIFEST2);
    }
  }
};

// engines/mcp/templateRules/rules/cmsManifest.ts
var MANIFEST3 = "public/_jellycube/cms.json";
var cmsManifestRule = {
  id: "cms-manifest",
  run(context) {
    if (!context.byPath.has(MANIFEST3)) {
      if (context.usesBindings) {
        context.add("note", "cms-manifest", "Bindings are used but there is no public/_jellycube/cms.json; automatic collection pages then have no template pages.");
      }
      return;
    }
    const value = context.cmsManifest;
    if (value === void 0 || typeof value !== "object" || value === null || Array.isArray(value)) {
      context.add("warning", "cms-manifest", "cms.json is not a JSON object; Jellycube ignores it.", MANIFEST3);
      return;
    }
    const manifest = value;
    if (field(manifest, "version") !== 1) {
      context.add("note", "cms-manifest", 'cms.json has no "version": 1 (the documented shape).', MANIFEST3);
    }
    if ((context.byPath.get(MANIFEST3)?.size ?? 0) > 64 * 1024) {
      context.add("warning", "cms-manifest", "cms.json is over 64 KB; the import does not read it.", MANIFEST3);
    }
    for (const [name, entry] of entriesOf(field(manifest, "collections"))) {
      if (!COLLECTION_NAME.test(name)) {
        context.add("warning", "cms-manifest", `Collection "${name}" is not a valid name and is dropped.`, MANIFEST3);
        continue;
      }
      const keep = field(entry, "keep");
      const slugs = Array.isArray(keep) ? keep : typeof keep === "string" ? [...keep] : [];
      for (const slug of slugs) {
        if (typeof slug !== "string" || !/^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/.test(slug)) {
          context.add("warning", "cms-manifest", `keep: "${slug}" is not a valid slug and is dropped.`, MANIFEST3);
        }
      }
      if (!context.listNames.has(name)) {
        context.add("note", "cms-manifest", `Collection "${name}" is named in cms.json but no literal data-cms-list="${name}" was found.`, MANIFEST3);
      }
    }
  }
};

// engines/mcp/templateRules/rules/cmsName.ts
var cmsNameRule = {
  id: "cms-name",
  run(context) {
    for (const file of context.markup) {
      for (const tag of file.tags) {
        for (const [name, attribute] of tag.attrs) {
          if (attribute.expression || attribute.value === null) continue;
          const lower = name.toLowerCase();
          if (lower === "data-cms-field" || lower === "data-cms-each") {
            if (!NAME.test(attribute.value.trim())) {
              context.add("warning", "cms-name", `${name}="${attribute.value}" is not a field, built-in or @role name.`, file.path, tag.line);
            }
          } else if (lower === "data-cms-if") {
            if (!NAME.test(attribute.value.trim().replace(/^!\s*/, ""))) {
              context.add("warning", "cms-name", `data-cms-if="${attribute.value}" is not a field, built-in or @role name.`, file.path, tag.line);
            }
          }
        }
      }
    }
  }
};

// engines/mcp/templateRules/rules/cmsPlaceholder.ts
function checkPlaceholders(context, template, path, line, attribute) {
  const near = nearPlaceholders(template);
  const valid = validPlaceholders(template);
  for (const token of near) {
    if (!valid.has(token)) {
      context.add(
        "warning",
        "cms-placeholder",
        `${attribute}: "${token}" is not a placeholder ({field}, {a ?? b}, |url, |date) and prints literally.`,
        path,
        line
      );
    }
  }
}
var cmsPlaceholderRule = {
  id: "cms-placeholder",
  run(context) {
    for (const file of context.markup) {
      for (const tag of file.tags) {
        for (const [name, attribute] of tag.attrs) {
          if (attribute.expression || attribute.value === null) continue;
          const lower = name.toLowerCase();
          if (lower === "data-cms-text") {
            checkPlaceholders(context, attribute.value, file.path, tag.line, name);
          } else if (lower === "data-cms-attr") {
            for (const part of attribute.value.split(";").filter((piece) => piece.trim())) {
              const index = part.indexOf("=");
              if (index <= 0) continue;
              const attrName = part.slice(0, index).trim();
              checkPlaceholders(context, part.slice(index + 1), file.path, tag.line, `${name} ${attrName}`);
            }
          }
        }
      }
    }
  }
};

// engines/mcp/templateRules/rules/cmsSort.ts
var cmsSortRule = {
  id: "cms-sort",
  run(context) {
    for (const file of context.markup) {
      for (const tag of file.tags) {
        for (const [name, attribute] of tag.attrs) {
          if (name.toLowerCase() !== "data-cms-sort" || attribute.expression || attribute.value === null) continue;
          const text = attribute.value.trim();
          for (const part of text.split(",").map((piece) => piece.trim()).filter(Boolean)) {
            const [field2 = "", direction] = part.split(":").map((piece) => piece.trim());
            if (!FIELD.test(field2) || direction !== void 0 && !/^(asc|desc)$/i.test(direction)) {
              context.add("warning", "cms-sort", `Sort key "${part}" is ignored (use field or field:asc|desc).`, file.path, tag.line);
            }
          }
          if (text.split(",").filter((piece) => piece.trim()).length > 4) {
            context.add("warning", "cms-sort", "Only the first 4 sort keys are used.", file.path, tag.line);
          }
        }
      }
    }
  }
};

// engines/mcp/templateRules/rules/cmsStart.ts
var cmsStartRule = {
  id: "cms-start",
  run(context) {
    for (const file of context.markup) {
      for (const tag of file.tags) {
        for (const [name, attribute] of tag.attrs) {
          if (name.toLowerCase() !== "data-cms-start" || attribute.expression || attribute.value === null) continue;
          const text = attribute.value.trim();
          if (text !== "after-current" && text !== "after-current-wrap") {
            context.add("warning", "cms-start", 'data-cms-start is "after-current" or "after-current-wrap".', file.path, tag.line);
          }
        }
      }
    }
  }
};

// engines/mcp/templateRules/rules/cmsUnbindable.ts
var cmsUnbindableRule = {
  id: "cms-unbindable",
  run(context) {
    for (const file of context.markup) {
      for (const tag of file.tags) {
        const tagName = tag.name.toLowerCase();
        if (tagName !== "script" && tagName !== "style") continue;
        for (const [name] of tag.attrs) {
          const lower = name.toLowerCase();
          if (lower === "data-cms-field" || lower === "data-cms-text") {
            context.add("warning", "cms-unbindable", "<script> and <style> never take bound values.", file.path, tag.line);
          }
        }
      }
    }
  }
};

// engines/mcp/templateRules/rules/cmsUnknownAttribute.ts
var cmsUnknownAttributeRule = {
  id: "cms-unknown-attribute",
  run(context) {
    for (const file of context.markup) {
      for (const tag of file.tags) {
        for (const [name] of tag.attrs) {
          const lower = name.toLowerCase();
          if (lower.startsWith("data-cms-") && !CMS_ATTRIBUTES.has(lower)) {
            context.add("warning", "cms-unknown-attribute", `${name} is not part of the binding contract: it does nothing and stays on served pages.`, file.path, tag.line);
          }
        }
      }
    }
  }
};

// engines/mcp/templateRules/rules/codeOnlyRoute.ts
var codeOnlyRouteRule = {
  id: "code-only-route",
  run(context) {
    for (const page of context.pages) {
      const segments = page.slice("src/pages/".length, -".astro".length).split("/");
      const dynamic = segments.filter((segment) => segment.includes("[") || segment.includes("]"));
      if (dynamic.length > 0 && !dynamic.every((segment) => /^\[[A-Za-z_$][\w$]*\]$/.test(segment))) {
        context.add("warning", "code-only-route", "Rest ([...x]) or mixed ([a]-[b]) route: it stays code only in the editor.", page);
      }
    }
  }
};

// engines/mcp/templateRules/rules/pageStyle.ts
var pageStyleRule = {
  id: "page-style",
  run(context) {
    if (!context.host) return;
    for (const file of context.markup) {
      if (!file.path.startsWith("src/pages/")) continue;
      const style = file.tags.find((tag) => tag.name.toLowerCase() === "style");
      if (style !== void 0) {
        context.add("error", "page-style", "A page with a <style> block stays code only, so the template check fails. Move the CSS to a stylesheet file and import it, or put the block in a layout or component.", file.path, style.line);
      }
    }
  }
};

// engines/mcp/templateRules/rules/editorAttribute.ts
var KEPT = /* @__PURE__ */ new Set(["data-jc-island", "data-jc-props", "data-jc-form"]);
var editorAttributeRule = {
  id: "editor-attribute",
  run(context) {
    for (const file of context.markup) {
      for (const tag of file.tags) {
        for (const [name] of tag.attrs) {
          const lower = name.toLowerCase();
          if (lower.startsWith("data-jc-") && !KEPT.has(lower)) {
            context.add("warning", "editor-attribute", `${name} is a Jellycube editor attribute; the import strips it.`, file.path, tag.line);
          }
        }
      }
    }
  }
};

// engines/mcp/templateRules/rules/generatedImageSrc.ts
var generatedImageSrcRule = {
  id: "generated-image-src",
  run(context) {
    for (const file of context.markup) {
      if (!file.path.endsWith(".astro")) continue;
      const frontmatter = /^---([\s\S]*?)\n---/.exec(file.source)?.[1] ?? "";
      if (/from\s+['"]astro:assets['"]/.test(frontmatter)) {
        context.add(
          "note",
          "generated-image-src",
          "Uses astro:assets: those images have generated src values the editor cannot replace (a trade-off, not an error).",
          file.path
        );
      }
    }
  }
};

// engines/mcp/templateRules/rules/islandDynamic.ts
var islandDynamicRule = {
  id: "island-dynamic",
  run(context) {
    for (const file of context.markup) {
      for (const tag of file.tags) {
        const island = tag.attrs.get("data-jc-island");
        if (island !== void 0 && (island.expression || island.value === null)) {
          context.add("note", "island-dynamic", "data-jc-island is set from code; check the built HTML.", file.path, tag.line);
        }
      }
    }
  }
};

// engines/mcp/templateRules/rules/islandProps.ts
var islandPropsRule = {
  id: "island-props",
  run(context) {
    for (const file of context.markup) {
      for (const tag of file.tags) {
        const island = tag.attrs.get("data-jc-island");
        if (island === void 0) continue;
        const props = tag.attrs.get("data-jc-props");
        if (props === void 0 || props.expression || props.value === null) continue;
        let parsed;
        try {
          parsed = JSON.parse(decodeEntities(props.value));
        } catch {
          parsed = void 0;
        }
        if (parsed === void 0 || parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
          context.add("warning", "island-props", "data-jc-props is not a JSON object: the island will render its empty state.", file.path, tag.line);
        }
      }
    }
  }
};

// engines/mcp/templateRules/rules/islandTag.ts
var islandTagRule = {
  id: "island-tag",
  run(context) {
    for (const file of context.markup) {
      for (const tag of file.tags) {
        const island = tag.attrs.get("data-jc-island");
        if (island === void 0 || island.expression || island.value === null) continue;
        const tagName = tag.name.toLowerCase();
        if (island.value !== tagName) {
          context.add("warning", "island-tag", `data-jc-island="${island.value}" must equal the element's own tag name (<${tagName}>).`, file.path, tag.line);
        } else if (!ISLAND_TAG.test(tagName) || !tagName.includes("-")) {
          context.add("warning", "island-tag", `<${tagName}> is not a valid island tag (^[a-z][a-z0-9-]{1,40}$ with a "-").`, file.path, tag.line);
        }
      }
    }
  }
};

// engines/mcp/templateRules/rules/jellycubeDomain.ts
var jellycubeDomainRule = {
  id: "jellycube-domain",
  run(context) {
    if (!context.host) return;
    const named = context.paths.filter((path) => isHostScanPath(path) && /jellycube\.(cc|dev|com)/i.test(textOf(context, path)));
    if (named.length > 0) {
      context.add(
        "warning",
        "jellycube-domain",
        `Mentions a Jellycube domain (upload warning, still accepted): ${named.slice(0, 20).join(", ")}${named.length > 20 ? ` and ${named.length - 20} more` : ""}.`
      );
    }
  }
};

// engines/mcp/templateRules/rules/lockedLoop.ts
var lockedLoopRule = {
  id: "locked-loop",
  run(context) {
    for (const file of context.markup) {
      if (!file.isPage) continue;
      const loops = (file.body.match(/\{[^{}]*\.(map|filter)\s*\(/g) ?? []).length;
      if (loops > 0) {
        context.add("note", "locked-loop", `${loops} loop(s) in the markup render as locked code regions in the editor.`, file.path);
      }
    }
  }
};

// engines/mcp/templateRules/rules/linuxNativeLockfile.ts
var NATIVE_NEEDS = [
  // Review fix: the build container is Alpine (musl), so the musl builds are
  // the ones that matter; esbuild's Linux package serves both libcs.
  { entry: "node_modules/rollup", linux: ["rollup-linux-x64-musl", "rollup-linux-arm64-musl"] },
  { entry: "node_modules/@tailwindcss/oxide", linux: ["oxide-linux-x64-musl", "oxide-linux-arm64-musl"] },
  { entry: "node_modules/lightningcss", linux: ["lightningcss-linux-x64-musl", "lightningcss-linux-arm64-musl"] },
  { entry: "node_modules/esbuild", linux: ["@esbuild/linux-x64", "@esbuild/linux-arm64"] }
];
function hasEntry(text, entry) {
  const last = entry.split("/").pop() ?? entry;
  return text.includes(`"${entry}":`) || text.includes(`node_modules/${last}":`);
}
var linuxNativeLockfileRule = {
  id: "linux-native-lockfile",
  run(context) {
    if (context.lockfile !== "package-lock.json") return;
    const text = context.byPath.get("package-lock.json")?.text;
    if (text === null || text === void 0 || text === "") return;
    const missing = NATIVE_NEEDS.filter(
      ({ entry, linux }) => hasEntry(text, entry) && !linux.some((name) => text.includes(name))
    ).map(({ entry }) => entry.replace("node_modules/", ""));
    if (missing.length === 0) return;
    context.add(
      "warning",
      "linux-native-lockfile",
      `The lockfile lists ${missing.join(", ")} but no matching Linux build (${missing.map(() => "*-linux-x64-musl").join(", ")}). It was probably made on Windows or macOS. Jellycube builds on Linux: run \`npm install --package-lock-only --os=linux --cpu=x64 --libc=musl\` (npm 10+) or delete package-lock.json and node_modules and run npm install again, then upload again.`,
      "package-lock.json"
    );
  }
};

// engines/mcp/templateRules/rules/missingLockfile.ts
var missingLockfileRule = {
  id: "missing-lockfile",
  run(context) {
    if (context.lockfile !== void 0) return;
    context.add(
      "error",
      "missing-lockfile",
      context.byPath.has("bun.lock") ? "Only bun.lock was found; the import recognises package-lock.json, pnpm-lock.yaml, yarn.lock or bun.lockb." : "No lockfile at the root (package-lock.json, pnpm-lock.yaml, yarn.lock or bun.lockb)."
    );
  }
};

// engines/mcp/templateRules/rules/missingPackageJson.ts
var missingPackageJsonRule = {
  id: "missing-package-json",
  run(context) {
    if (!context.byPath.has("package.json")) {
      context.add("error", "missing-package-json", "No package.json at the project root.");
    }
  }
};

// engines/mcp/templateRules/rules/monorepoRoot.ts
var monorepoRootRule = {
  id: "monorepo-root",
  run(context) {
    if (context.paths.some((path) => /^packages\/[^/]+\/package\.json$/.test(path))) {
      context.add("error", "monorepo-root", "Monorepo root: packages/*/package.json found. Import the individual project.");
    } else if (context.paths.some((path) => /^apps\/[^/]+\/package\.json$/.test(path))) {
      context.add("error", "monorepo-root", "Monorepo root: apps/*/package.json found. Import the individual project.");
    }
    if (context.pages.length === 0 && context.paths.some((path) => path.includes("/src/pages/"))) {
      context.add("error", "monorepo-root", "A nested src/pages was found: this looks like a monorepo root.");
    }
  }
};

// engines/mcp/templateRules/rules/noPackageManager.ts
var noPackageManagerRule = {
  id: "no-package-manager",
  run(context) {
    if (context.pkg !== null && typeof field(context.pkg, "packageManager") !== "string") {
      context.add("note", "no-package-manager", `No packageManager field; the lockfile (${context.lockfile ?? "none"}) decides.`, "package.json");
    }
  }
};

// engines/mcp/templateRules/rules/noPages.ts
var noPagesRule = {
  id: "no-pages",
  run(context) {
    if (context.pages.length === 0) {
      context.add("error", "no-pages", "No .astro pages under src/pages.");
    }
  }
};

// engines/mcp/templateRules/rules/nodeEngine.ts
var BUILD_NODE_VERSION = "22.23.5";
function parseVersion(value) {
  const cleaned = value.trim().replace(/^[v=\s]+/, "").replace(/[-+].*$/, "");
  const parts = cleaned.split(".");
  if (parts.length > 3) return null;
  const numbers = [];
  for (const part of parts) {
    if (part === "" || part === "*" || part.toLowerCase() === "x") {
      numbers.push(0);
      continue;
    }
    if (!/^\d+$/.test(part)) return null;
    numbers.push(Number.parseInt(part, 10));
  }
  while (numbers.length < 3) numbers.push(0);
  return [numbers[0], numbers[1], numbers[2]];
}
function compare(left, right) {
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) {
      return left[index] < right[index] ? -1 : 1;
    }
  }
  return 0;
}
function caretUpper(target, minorGiven, patchGiven) {
  if (target[0] !== 0) return [target[0] + 1, 0, 0];
  if (minorGiven && target[1] !== 0) return [0, target[1] + 1, 0];
  if (minorGiven && patchGiven) return [0, target[1], target[2] + 1];
  return [0, target[1] + 1, 0];
}
function satisfiesComparator(version, comparator) {
  const trimmed = comparator.trim();
  if (trimmed === "" || trimmed === "*" || trimmed.toLowerCase() === "x") return true;
  const operator = (/^(>=|<=|>|<|=|~|\^|v)/.exec(trimmed)?.[1] ?? "").replace(/^v/, "");
  const rest = operator === "" || operator === "=" ? trimmed.replace(/^v/, "") : trimmed.slice(operator.length === 1 && (operator === "~" || operator === "^") ? 1 : operator.length).trim();
  const dotted = rest.split(".");
  const target = parseVersion(rest);
  if (target === null) return null;
  const minorGiven = dotted.length >= 2 && dotted[1] !== "" && dotted[1] !== void 0 && dotted[1].toLowerCase() !== "x" && dotted[1] !== "*";
  const patchGiven = dotted.length >= 3;
  switch (operator) {
    case "":
    case "=":
      if (!minorGiven) return version[0] === target[0];
      if (dotted[1] !== void 0 && (dotted[1].toLowerCase() === "x" || dotted[1] === "*")) return version[0] === target[0];
      if (!patchGiven) return version[0] === target[0] && version[1] === target[1];
      if (dotted[2] !== void 0 && (dotted[2].toLowerCase() === "x" || dotted[2] === "*")) return version[0] === target[0] && version[1] === target[1];
      return compare(version, target) === 0;
    case ">=":
      return compare(version, target) >= 0;
    case "<=":
      return compare(version, target) <= 0;
    case ">":
      return compare(version, target) > 0;
    case "<":
      return compare(version, target) < 0;
    case "^":
      return compare(version, target) >= 0 && compare(version, caretUpper(target, minorGiven, patchGiven)) < 0;
    case "~":
      return compare(version, target) >= 0 && compare(version, minorGiven ? [target[0], target[1] + 1, 0] : [target[0] + 1, 0, 0]) < 0;
    default:
      return null;
  }
}
function satisfiesNodeRange(version, range) {
  const parsed = parseVersion(version);
  if (parsed === null) return null;
  let answer = null;
  for (const alternative of range.split("||")) {
    const comparators = alternative.trim().split(/\s+/).filter((part) => part !== "" && part.toLowerCase() !== "||");
    let holds = true;
    for (const comparator of comparators) {
      if (comparator === "-") {
        holds = null;
        break;
      }
      const part = satisfiesComparator(parsed, comparator);
      if (part === null) {
        holds = null;
        break;
      }
      if (!part) {
        holds = false;
        break;
      }
    }
    if (holds === true) return true;
    if (holds === false) answer = false;
  }
  return answer;
}
function astroEngineFromLockfile(text) {
  const anchor = text.indexOf('"node_modules/astro"');
  if (anchor === -1) return null;
  const window = text.slice(anchor, anchor + 3e3);
  const nextPackage = window.slice(1).search(/"node_modules\//);
  const scope = nextPackage === -1 ? window : window.slice(0, nextPackage + 1);
  const version = /"version"\s*:\s*"([^"]+)"/.exec(scope)?.[1];
  const node = /"node"\s*:\s*"([^"]+)"/.exec(scope)?.[1];
  if (version === void 0 || node === void 0) return null;
  return { version, node };
}
var nodeEngineRule = {
  id: "node-engine",
  run(context) {
    const engines = record(field(context.pkg, "engines"));
    const required = engines["node"];
    if (typeof required === "string" && required.trim() !== "") {
      const ok = satisfiesNodeRange(BUILD_NODE_VERSION, required);
      if (ok === false) {
        context.add(
          "error",
          "node-engine",
          `package.json requires Node ${required}, but Jellycube builds on Node ${BUILD_NODE_VERSION} (pinned). Loosen engines.node to include it, or the import's own build will fail the same way.`,
          "package.json"
        );
      }
    }
    if (context.lockfile === "package-lock.json") {
      const text = context.byPath.get("package-lock.json")?.text;
      if (typeof text === "string" && text !== "") {
        const astro = astroEngineFromLockfile(text);
        if (astro !== null && satisfiesNodeRange(BUILD_NODE_VERSION, astro.node) === false) {
          context.add(
            "error",
            "node-engine",
            `The lockfile resolves Astro ${astro.version}, which needs Node ${astro.node}, but Jellycube builds on Node ${BUILD_NODE_VERSION} (pinned). Pin Astro to a version the build supports (for example the 7.3 line), or the import's own build will refuse to run.`,
            "package-lock.json"
          );
        }
      }
    }
  }
};

// engines/mcp/templateRules/rules/notAnAstroProject.ts
var notAnAstroProjectRule = {
  id: "not-an-astro-project",
  run(context) {
    if (!context.byPath.has("package.json")) return;
    if (!context.packageJsonValid) {
      context.add("error", "not-an-astro-project", "package.json is not valid JSON, so Astro cannot be found.", "package.json");
      return;
    }
    if (context.astroRange === null) {
      context.add("error", "not-an-astro-project", "astro is not in dependencies or devDependencies.", "package.json");
    }
  }
};

// engines/mcp/templateRules/rules/reservedPath.ts
var reservedPathRule = {
  id: "reserved-path",
  run(context) {
    for (const prefix of ["jellycube/", ".jellycube/", "src/components/jellycube/", "src/lib/jellycube/"]) {
      const hit = context.paths.find((path) => path.startsWith(prefix));
      if (hit !== void 0) {
        context.add("warning", "reserved-path", `${prefix} is written by the Jellycube import; keep your own files out of it.`, hit);
      }
    }
    for (const path of context.paths.filter((candidate) => candidate.startsWith("public/_jellycube/") && candidate !== "public/_jellycube/cms.json")) {
      context.add("warning", "reserved-path", "Only cms.json in public/_jellycube/ is authored; Jellycube writes the other files there.", path);
    }
  }
};

// engines/mcp/templateRules/rules/scriptsNotRun.ts
var scriptsNotRunRule = {
  id: "scripts-not-run",
  run(context) {
    const names = Object.keys(record(field(context.pkg, "scripts"))).filter((name) => /^(pre|post)?install$|^prepare$|^(pre|post)build$/.test(name));
    if (names.length > 0) {
      context.add(
        "note",
        "scripts-not-run",
        `The import never runs these scripts: ${names.join(", ")}. It installs with --ignore-scripts and runs astro build directly.`,
        "package.json"
      );
    }
  }
};

// engines/mcp/templateRules/rules/sourceTooLarge.ts
var MAX_BYTES = 64 * 1024 * 1024;
var MAX_FILES = 2e4;
var sourceTooLargeRule = {
  id: "source-too-large",
  run(context) {
    if (context.totalBytes > MAX_BYTES) {
      context.add(
        "error",
        "source-too-large",
        `The project is ${(context.totalBytes / 1048576).toFixed(1)} MB (without node_modules, dist, .astro, .git); the limit is 64 MB.`
      );
    }
    if (context.files.length > MAX_FILES) {
      context.add("error", "source-too-large", `The project has ${context.files.length} files; the limit is ${MAX_FILES}.`);
    }
  }
};

// engines/mcp/templateRules/rules/tailwindBelow41.ts
var tailwindBelow41Rule = {
  id: "tailwind-below-4-1",
  run(context) {
    const range = context.deps["tailwindcss"];
    if (typeof range !== "string") return;
    const version = /(\d+)\.(\d+)/.exec(range);
    const major = version?.[1] === void 0 ? null : Number(version[1]);
    const minor = version?.[2] === void 0 ? null : Number(version[2]);
    if (major === 4 && minor !== null && minor < 1) {
      context.add(
        "warning",
        "tailwind-below-4-1",
        `Tailwind ${range}: Jellycube needs 4.1+ to keep its generated files out of the class scan; below that pages can fail verification (code-only).`,
        "package.json"
      );
    }
  }
};

// engines/mcp/templateRules/rules/tailwindBuiltOnly.ts
var tailwindBuiltOnlyRule = {
  id: "tailwind-built-only",
  run(context) {
    const range = context.deps["tailwindcss"];
    if (typeof range !== "string") return;
    const version = /(\d+)\.(\d+)/.exec(range);
    const major = version?.[1] === void 0 ? null : Number(version[1]);
    if (major === 3) {
      context.add("note", "tailwind-built-only", "Tailwind v3: the editor preview runs built-only (no in-browser compiler).", "package.json");
    }
  }
};

// engines/mcp/templateRules/rules/unresolvedPageImport.ts
var IMPORT_SPECIFIER = /import\s+(?:[^'";]*?\s+from\s+)?['"](\.[^'"]+)['"]/g;
var RESOLVABLE_EXTENSIONS = [".astro", ".ts", ".js", ".mjs", ".cjs", ".mts", ".cts", ".json", ".css"];
function resolveRelative(fromPath, specifier, paths) {
  const directory = fromPath.includes("/") ? fromPath.slice(0, fromPath.lastIndexOf("/")) : "";
  const absolute = directory === "" ? [] : directory.split("/");
  for (const segment of specifier.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      if (absolute.length === 0) return false;
      absolute.pop();
      continue;
    }
    absolute.push(segment);
  }
  const target = absolute.join("/");
  if (target === "") return false;
  if (paths.has(target)) return true;
  for (const extension of RESOLVABLE_EXTENSIONS) {
    if (paths.has(`${target}${extension}`)) return true;
    if (paths.has(`${target}/index${extension}`)) return true;
  }
  return false;
}
var unresolvedPageImportRule = {
  id: "unresolved-page-import",
  run(context) {
    const paths = new Set(context.paths);
    for (const file of context.files) {
      if (file.text === null || file.text === "") continue;
      if (!/\.(astro|[cm]?[jt]s)$/.test(file.path)) continue;
      if (file.path.includes("jellycube/") || file.path.startsWith(".jellycube/")) continue;
      IMPORT_SPECIFIER.lastIndex = 0;
      let match;
      const reported = /* @__PURE__ */ new Set();
      while ((match = IMPORT_SPECIFIER.exec(file.text)) !== null) {
        const specifier = match[1];
        if (reported.has(specifier) || resolveRelative(file.path, specifier, paths)) continue;
        reported.add(specifier);
        const line = file.text.slice(0, match.index).split("\n").length;
        context.add(
          "warning",
          "unresolved-page-import",
          `\u201C${file.path}\u201D imports \u201C${specifier}\u201D, which is not in the project. The import's build will fail to resolve it \u2014 check the path (extensionless and /index imports are allowed) or the file it should point at.`,
          file.path,
          line
        );
      }
    }
  }
};

// engines/mcp/templateRules/rules/unsupportedAstroVersion.ts
var unsupportedAstroVersionRule = {
  id: "unsupported-astro-version",
  run(context) {
    if (context.astroRange === null) return;
    const match = /(\d+)/.exec(context.astroRange);
    const major = match?.[1] === void 0 ? null : Number.parseInt(match[1], 10);
    if (major === null || major < 5 && major !== 4) {
      context.add(
        "error",
        "unsupported-astro-version",
        `Astro ${context.astroRange} is not supported. Jellycube imports Astro 5 and every later major.`,
        "package.json"
      );
    }
  }
};

// engines/mcp/templateRules/rules/unsupportedFeature.ts
var unsupportedFeatureRule = {
  id: "unsupported-feature",
  run(context) {
    const configPath = CONFIG_NAMES.find((name) => context.byPath.has(name));
    if (configPath !== void 0 && /\bonRequest\b/.test(textOf(context, configPath))) {
      context.add("error", "unsupported-feature", 'The word "onRequest" appears in the Astro config (middleware hook; comments count too).', configPath);
    }
    if (context.byPath.has("src/middleware.ts") || context.byPath.has("src/middleware.js")) {
      context.add("error", "unsupported-feature", "Astro middleware (src/middleware.*) is not supported.");
    }
    if (context.paths.some((path) => path.startsWith("src/actions/"))) {
      context.add("error", "unsupported-feature", "Astro Actions (src/actions/) are not supported.");
    }
    if (context.paths.some((path) => path.startsWith(".github/workflows/"))) {
      context.add("error", "unsupported-feature", ".github/workflows/ in the project is refused by the import.");
    }
  }
};

// engines/mcp/templateRules/rules/unsupportedOutputMode.ts
var unsupportedOutputModeRule = {
  id: "unsupported-output-mode",
  run(context) {
    const configPath = CONFIG_NAMES.find((name) => context.byPath.has(name));
    if (configPath !== void 0) {
      const source = textOf(context, configPath);
      const declared = /(?:^|[\s,{])output\s*:\s*['"`]([^'"`]+)['"`]/.exec(source)?.[1] ?? null;
      const leavesDefault = !/\boutput\b/.test(source) && !/\badapter\b/.test(source) && !source.includes("...") && (/export\s+default\s+defineConfig\s*\(\s*\{/.test(source) || /export\s+default\s*\{/.test(source));
      const output = declared === "static" || declared === "server" || declared === "hybrid" ? declared : leavesDefault ? "static" : "unknown";
      if (output !== "static") {
        context.add(
          "error",
          "unsupported-output-mode",
          output === "unknown" ? 'Output mode could not be proven static. Set output: "static", or remove every mention of "output", "adapter" and "..." (comments included) and export an inline defineConfig({ \u2026 }).' : `Output mode "${output}" is not supported. Set output: "static" and remove any adapter.`,
          configPath
        );
      }
    }
    for (const page of context.pages) {
      if (/export\s+const\s+prerender\s*=\s*false/.test(textOf(context, page))) {
        context.add("error", "unsupported-output-mode", "On-demand page (export const prerender = false).", page);
      }
    }
  }
};

// engines/mcp/templateRules/index.ts
var LOCKFILES = ["package-lock.json", "pnpm-lock.yaml", "yarn.lock", "bun.lockb"];
var RULES = [
  missingPackageJsonRule,
  notAnAstroProjectRule,
  unsupportedAstroVersionRule,
  astro4BestEffortRule,
  missingLockfileRule,
  monorepoRootRule,
  sourceTooLargeRule,
  unsupportedOutputModeRule,
  unsupportedFeatureRule,
  noPagesRule,
  noPackageManagerRule,
  scriptsNotRunRule,
  reservedPathRule,
  codeOnlyRouteRule,
  pageStyleRule,
  tailwindBelow41Rule,
  tailwindBuiltOnlyRule,
  generatedImageSrcRule,
  lockedLoopRule,
  linuxNativeLockfileRule,
  editorAttributeRule,
  cmsUnknownAttributeRule,
  cmsListNameRule,
  cmsSortRule,
  cmsFilterRule,
  cmsCountRule,
  cmsExcludeRule,
  cmsStartRule,
  cmsItemRule,
  cmsFormatRule,
  cmsDateRule,
  cmsNameRule,
  cmsUnbindableRule,
  cmsPlaceholderRule,
  cmsAttrRule,
  islandDynamicRule,
  islandTagRule,
  islandPropsRule,
  cmsManifestRule,
  cmsManifestPathRule,
  cmsManifestPageRule,
  jellycubeDomainRule,
  nodeEngineRule,
  unresolvedPageImportRule
];
function needsText(path, options) {
  return path === "package.json" || path === "package-lock.json" && !options.host || path === CMS_MANIFEST_PATH || CONFIG_NAMES.includes(path) || isMarkupPath(path) || options.host && isHostScanPath(path);
}
function checkTemplate(files2, options) {
  const ordered = [...files2].sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0);
  const byPath = new Map(ordered.map((file) => [file.path, file]));
  const paths = ordered.map((file) => file.path);
  const totalBytes2 = ordered.reduce((sum, file) => sum + file.size, 0);
  let pkg = null;
  let packageJsonValid = false;
  const packageText = byPath.get("package.json")?.text;
  if (packageText !== void 0) {
    try {
      pkg = JSON.parse(packageText ?? "");
      packageJsonValid = true;
    } catch {
      pkg = null;
    }
  }
  const dependencies = record(field(pkg, "dependencies"));
  const devDependencies = record(field(pkg, "devDependencies"));
  const astroCandidate = dependencies["astro"] ?? devDependencies["astro"] ?? null;
  const astroRange = astroCandidate === null ? null : String(astroCandidate);
  const lockfile = LOCKFILES.find((name) => byPath.has(name));
  const pages2 = paths.filter((path) => path.startsWith("src/pages/") && path.endsWith(".astro"));
  const markup = parseMarkup(ordered);
  const facts = collectFacts(markup);
  const manifestText = byPath.get("public/_jellycube/cms.json")?.text ?? null;
  let cmsManifest = void 0;
  if (manifestText !== null) {
    try {
      cmsManifest = JSON.parse(manifestText);
    } catch {
      cmsManifest = void 0;
    }
  }
  const findings2 = [];
  const add = (level, rule, message, file = null, line = null) => {
    findings2.push({ level, rule, file, line, message, fix: message });
  };
  const context = {
    paths,
    files: ordered,
    byPath,
    totalBytes: totalBytes2,
    host: options.host,
    pkg,
    packageJsonValid,
    deps: { ...devDependencies, ...dependencies },
    astroRange,
    lockfile,
    pages: pages2,
    markup,
    listNames: facts.listNames,
    usesBindings: facts.usesBindings,
    cmsManifest,
    cmsText: manifestText,
    add
  };
  for (const rule of RULES) rule.run(context);
  return { findings: findings2, ok: !findings2.some((finding) => finding.level === "error") };
}

// check-template-entry.ts
var args = process.argv.slice(2);
var root = args.find((arg) => !arg.startsWith("--"));
var hostMode = args.includes("--host");
var jsonMode = args.includes("--json");
if (root === void 0 || !existsSync(root) || !statSync(root).isDirectory()) {
  console.error("Usage: node check-template.mjs <project-folder> [--host] [--json]");
  process.exit(2);
}
var SKIP_DIRS = /* @__PURE__ */ new Set(["node_modules", "dist", ".astro", ".git", ".cache"]);
var projects = [];
var totalBytes = 0;
function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(full);
    } else if (entry.isFile()) {
      const size = statSync(full).size;
      projects.push({ path: relative(root, full).split(sep).join("/"), size });
      totalBytes += size;
    }
  }
}
walk(root);
projects.sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0);
var files = projects.map((file) => ({
  path: file.path,
  size: file.size,
  text: needsText(file.path, { host: hostMode }) ? readFileSync(join(root, file.path), "utf8") : null
}));
var pages = projects.filter((file) => file.path.startsWith("src/pages/") && file.path.endsWith(".astro")).length;
var result = checkTemplate(files, { host: hostMode });
var levels = { error: "error", warning: "warn", note: "info" };
var findings = result.findings.map((finding) => ({
  level: levels[finding.level],
  code: finding.rule,
  message: finding.message,
  ...finding.file ? { file: finding.line === null ? finding.file : finding.file + ":" + finding.line } : {}
}));
var counts = { error: 0, warn: 0, info: 0 };
for (const finding of findings) counts[finding.level] += 1;
if (jsonMode) {
  console.log(JSON.stringify({ root, files: files.length, bytes: totalBytes, pages, counts, findings }, null, 2));
} else {
  console.log("Jellycube template check: " + root);
  console.log(files.length + " files, " + (totalBytes / 1048576).toFixed(2) + " MB, " + pages + " .astro page(s)" + (hostMode ? ", host template" : "") + "\n");
  for (const level of ["error", "warn", "info"]) {
    for (const finding of findings.filter((candidate) => candidate.level === level)) {
      console.log(level.toUpperCase().padEnd(5) + " " + finding.code + (finding.file ? "  " + finding.file : "") + "\n      " + finding.message);
    }
  }
  console.log("\n" + counts.error + " error(s), " + counts.warn + " warning(s), " + counts.info + " note(s).");
  console.log(counts.error === 0 ? "Pre-flight requirements: pass." : "Pre-flight requirements: FAIL (the import would refuse this project).");
}
process.exit(counts.error > 0 ? 1 : 0);
