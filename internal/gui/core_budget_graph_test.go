package gui

import (
	"encoding/json"
	"io/fs"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"testing"
)

// New budgets beside appScriptBudget and coreScriptBudget (which are never
// raised). They cover what the index-only test could not see: imported
// modules, layered CSS, per-language dictionaries and lazy plugin files.
const (
	coreCSSBudget         = 1_115_000 // all index stylesheets (baseline 804,349 raw bytes)
	localeDictBudget      = 960_000   // one language's dictionary, code bytes
	i18nCoreBudget        = 34_000    // t(), locale, translateStatic, notice helpers
	pluginLazyTotalBudget = 122_000   // unindexed plugin implementations loaded via import()
	lazyCoreTotalBudget   = 965_000   // dynamically imported core modules + their static deps (baseline 345,636)
)

type moduleGraph struct {
	static map[string]bool // index scripts plus their static import closure
	lazy   map[string]bool // reached dynamically (and their static imports)
}

var (
	scriptTagRE  = regexp.MustCompile(`<script[^>]+src="([^"]+)"`)
	cssLinkTagRE = regexp.MustCompile(`<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"`)
)

func cleanAssetRef(ref string) string { return strings.TrimPrefix(strings.SplitN(ref, "?", 2)[0], "/") }

// moduleSpecs tokenizes JavaScript enough to read literal import() and
// import/export-from strings while skipping comments, other string literals
// and regex literals (so examples inside strings/comments are never edges).
func moduleSpecs(src []byte) (static, dynamic []string) {
	s := string(src)
	dynRe := regexp.MustCompile(`^import\s*\(\s*["']([^"']+\.js)["']\s*\)`)
	stRe := regexp.MustCompile(`^import\s+(?:[^"'()\n;]*?\s+from\s+)?["']([^"']+\.js)["']`)
	exRe := regexp.MustCompile(`^export\s+[^"'()\n;]*?\s+from\s+["']([^"']+\.js)["']`)
	ident := func(c byte) bool {
		return c == '_' || c == '$' || c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' || c >= '0' && c <= '9'
	}
	prevSig := byte(0)
	for i := 0; i < len(s); {
		c := s[i]
		if c == ' ' || c == '\t' || c == '\r' || c == '\n' {
			i++
			continue
		}
		if c == '/' && i+1 < len(s) && s[i+1] == '/' {
			for i < len(s) && s[i] != '\n' {
				i++
			}
			continue
		}
		if c == '/' && i+1 < len(s) && s[i+1] == '*' {
			i += 2
			for i+1 < len(s) && !(s[i] == '*' && s[i+1] == '/') {
				i++
			}
			if i+1 < len(s) {
				i += 2
			}
			continue
		}
		if c == '"' || c == '\'' || c == '`' {
			q := c
			i++
			for i < len(s) {
				if s[i] == '\\' {
					i += 2
					continue
				}
				if s[i] == q {
					i++
					break
				}
				i++
			}
			prevSig = q
			continue
		}
		if c == '/' && (prevSig == 0 || strings.ContainsRune("(=,:;[!&|?{}\n", rune(prevSig))) {
			i++
			cls := false
			for i < len(s) {
				if s[i] == '\\' {
					i += 2
					continue
				}
				if s[i] == '[' {
					cls = true
				} else if s[i] == ']' {
					cls = false
				} else if s[i] == '/' && !cls {
					i++
					break
				}
				i++
			}
			for i < len(s) && ((s[i] >= 'a' && s[i] <= 'z') || (s[i] >= 'A' && s[i] <= 'Z')) {
				i++
			}
			prevSig = '/'
			continue
		}
		if (c == 'i' || c == 'e') && (i == 0 || !ident(s[i-1])) {
			rest := s[i:]
			if c == 'i' && strings.HasPrefix(rest, "import") && (len(rest) == 6 || !ident(rest[6])) {
				if m := dynRe.FindStringSubmatch(rest); m != nil {
					dynamic = append(dynamic, m[1])
					i += len(m[0])
					prevSig = ')'
					continue
				}
				if m := stRe.FindStringSubmatch(rest); m != nil {
					static = append(static, m[1])
					i += len(m[0])
					prevSig = ')'
					continue
				}
			}
			if c == 'e' && strings.HasPrefix(rest, "export") {
				if m := exRe.FindStringSubmatch(rest); m != nil {
					static = append(static, m[1])
					i += len(m[0])
					prevSig = ')'
					continue
				}
			}
		}
		prevSig = c
		i++
	}
	return
}

func resolveModule(from, spec string) string {
	if strings.HasPrefix(spec, "/") {
		return cleanAssetRef(spec)
	}
	return path.Clean(path.Join(path.Dir(from), spec))
}

// esmModuleGraph walks literal static and dynamic imports. state: 1 lazy, 2 static.
func esmModuleGraph(entries []string, read func(string) ([]byte, error)) moduleGraph {
	g := moduleGraph{static: map[string]bool{}, lazy: map[string]bool{}}
	state := map[string]int{}
	queue := []string{}
	add := func(name string, kind int) {
		if prev := state[name]; prev >= kind {
			return
		}
		state[name] = kind
		queue = append(queue, name)
	}
	for _, e := range entries {
		add(e, 2)
	}
	for len(queue) > 0 {
		name := queue[0]
		queue = queue[1:]
		kind := state[name]
		if kind == 2 {
			g.static[name] = true
			delete(g.lazy, name)
		} else if !g.static[name] {
			g.lazy[name] = true
		}
		b, err := read(name)
		if err != nil {
			continue
		} // server-generated (boot.js) or missing: caller checks index files
		st, dy := moduleSpecs(b)
		for _, spec := range st {
			if strings.HasPrefix(spec, ".") || strings.HasPrefix(spec, "/") {
				add(resolveModule(name, spec), kind)
			}
		}
		for _, spec := range dy {
			if strings.HasPrefix(spec, ".") || strings.HasPrefix(spec, "/") {
				add(resolveModule(name, spec), 1)
			}
		}
	}
	return g
}

func codeBytesOf(read func(string) ([]byte, error), names map[string]bool) (int, int, error) {
	total, n := 0, 0
	for name := range names {
		b, err := read(name)
		if os.IsNotExist(err) {
			continue
		} // server-generated boot.js is not on disk
		if err != nil {
			return 0, 0, err
		}
		total += codeBytes(b)
		n++
	}
	return total, n, nil
}

func checkCoreScriptBudget(t *testing.T) {
	read := func(name string) ([]byte, error) {
		return os.ReadFile(filepath.Join("assets", filepath.FromSlash(name)))
	}
	page, err := read("index.html")
	if err != nil {
		t.Fatal(err)
	}
	var coreEntries, allIndexJS, indexCSS []string
	for _, m := range scriptTagRE.FindAllStringSubmatch(string(page), -1) {
		name := cleanAssetRef(m[1])
		if !strings.HasSuffix(name, ".js") {
			continue
		}
		allIndexJS = append(allIndexJS, name)
		if strings.HasPrefix(name, "plugins/") || name == "i18n.js" || strings.HasPrefix(name, "js/i18n/") {
			continue
		}
		coreEntries = append(coreEntries, name)
	}
	if len(coreEntries) < 5 {
		t.Fatalf("found only %d core scripts in index.html", len(coreEntries))
	}
	for _, m := range cssLinkTagRE.FindAllStringSubmatch(string(page), -1) {
		indexCSS = append(indexCSS, cleanAssetRef(m[1]))
	}

	g := esmModuleGraph(coreEntries, read)
	// Preserve the original app.js-only check on its exact budget.
	appB, err := read("app.js")
	if err != nil {
		t.Fatal(err)
	}
	if code := codeBytes(appB); code > appScriptBudget {
		t.Errorf("app.js is %d bytes of code, over its budget of %d", code, appScriptBudget)
	}
	// Keep the historical core budget's meaning (index scripts) and also guard
	// the static ESM closure at the same cap so moving code into a static import
	// cannot smuggle bytes past it.
	indexOnly := map[string]bool{}
	for _, n := range coreEntries {
		indexOnly[n] = true
	}
	coreTotal, _, err := codeBytesOf(read, indexOnly)
	if err != nil {
		t.Fatal(err)
	}
	if coreTotal > coreScriptBudget {
		t.Errorf("core index scripts are %d bytes of code, over budget %d", coreTotal, coreScriptBudget)
	}
	staticTotal, staticN, err := codeBytesOf(read, g.static)
	if err != nil {
		t.Fatal(err)
	}
	if staticTotal > coreScriptBudget {
		t.Errorf("core static ESM closure (%d files) is %d bytes of code, over budget %d", staticN, staticTotal, coreScriptBudget)
	}

	cssTotal := 0
	for _, f := range indexCSS {
		b, err := read(f)
		if err != nil {
			t.Fatal(err)
		}
		cssTotal += len(b)
	}
	if cssTotal > coreCSSBudget {
		t.Errorf("linked core CSS is %d bytes, over budget %d", cssTotal, coreCSSBudget)
	}

	lazyCore := map[string]bool{}
	for n := range g.lazy {
		if !strings.HasPrefix(n, "plugins/") && !strings.HasPrefix(n, "js/i18n/") {
			lazyCore[n] = true
		}
	}
	lazyTotal, lazyN, err := codeBytesOf(read, lazyCore)
	if err != nil {
		t.Fatal(err)
	}
	if lazyTotal > lazyCoreTotalBudget {
		t.Errorf("lazy core ESM closure (%d files) is %d bytes, over budget %d", lazyN, lazyTotal, lazyCoreTotalBudget)
	}

	// Plugin lazy implementations: unindexed files under plugins/ that any
	// script dynamically imports (or static children of such modules).
	inIndex := map[string]bool{}
	for _, n := range allIndexJS {
		inIndex[n] = true
	}
	pluginLazy := map[string]bool{}
	for n := range g.lazy {
		if strings.HasPrefix(n, "plugins/") && !inIndex[n] {
			pluginLazy[n] = true
		}
	}
	// Walk plugin index scripts too, since a plugin's index client can import() a helper.
	pentries := []string{}
	for _, n := range allIndexJS {
		if strings.HasPrefix(n, "plugins/") {
			pentries = append(pentries, n)
		}
	}
	pg := esmModuleGraph(pentries, read)
	for n := range pg.lazy {
		if strings.HasPrefix(n, "plugins/") && !inIndex[n] {
			pluginLazy[n] = true
		}
	}
	pluginLazyTotal, pluginLazyN, err := codeBytesOf(read, pluginLazy)
	if err != nil {
		t.Fatal(err)
	}
	if pluginLazyTotal > pluginLazyTotalBudget {
		t.Errorf("lazy plugin implementations (%d files: %v) are %d code bytes, over budget %d", pluginLazyN, sortedKeys(pluginLazy), pluginLazyTotal, pluginLazyTotalBudget)
	}

	dictDir, err := os.Stat("assets/js/i18n")
	localeBytes := 0
	if err == nil && dictDir.IsDir() {
		for _, lang := range []string{"zh", "zh-TW", "ja", "de", "ko"} {
			if b, rerr := read("js/i18n/" + lang + ".js"); rerr == nil {
				if c := codeBytes(b); c > localeBytes {
					localeBytes = c
				}
			}
		}
	}
	t.Logf("budget measured: coreIndex=%d coreStaticClosure=%d lazyCore=%d pluginLazy=%d maxLocaleDict=%d css=%d", coreTotal, staticTotal, lazyTotal, pluginLazyTotal, localeBytes, cssTotal)

	// Per-language dictionaries: either the new per-locale files or legacy i18n.js.
	if err == nil && dictDir.IsDir() {
		langs := []string{"zh", "zh-TW", "ja", "de", "ko"}
		for _, lang := range langs {
			b, err := read("js/i18n/" + lang + ".js")
			if err != nil {
				t.Fatal(err)
			}
			if c := codeBytes(b); c > localeDictBudget {
				t.Errorf("%s dictionary is %d code bytes, over %d", lang, c, localeDictBudget)
			}
		}
		b, err := read("js/i18n/core.js")
		if err != nil {
			t.Fatal(err)
		}
		if c := codeBytes(b); c > i18nCoreBudget {
			t.Errorf("i18n core is %d code bytes, over %d", c, i18nCoreBudget)
		}
	} else if b, err := read("i18n.js"); err == nil {
		if c := codeBytes(b); c > 2_660_000 {
			t.Errorf("combined i18n.js is %d code bytes, over baseline cap", c)
		}
	} else {
		t.Fatal(err)
	}
}

func sortedKeys(m map[string]bool) []string {
	out := make([]string, 0, len(m))
	for k := range m {
		out = append(out, k)
	}
	sort.Strings(out)
	return out
}

func TestCoreBudgetReport(t *testing.T) {
	read := func(name string) ([]byte, error) {
		return os.ReadFile(filepath.Join("assets", filepath.FromSlash(name)))
	}
	index, _ := read("index.html")
	var entries, links []string
	for _, m := range scriptTagRE.FindAllStringSubmatch(string(index), -1) {
		n := cleanAssetRef(m[1])
		if strings.HasSuffix(n, ".js") && !strings.HasPrefix(n, "plugins/") && n != "i18n.js" && !strings.HasPrefix(n, "js/i18n/") {
			entries = append(entries, n)
		}
	}
	for _, m := range cssLinkTagRE.FindAllStringSubmatch(string(index), -1) {
		links = append(links, cleanAssetRef(m[1]))
	}
	g := esmModuleGraph(entries, read)
	core, _, _ := codeBytesOf(read, g.static)
	lazy := map[string]bool{}
	for n := range g.lazy {
		if !strings.HasPrefix(n, "plugins/") {
			lazy[n] = true
		}
	}
	lz, lzn, _ := codeBytesOf(read, lazy)
	cssB := 0
	for _, l := range links {
		b, _ := read(l)
		cssB += len(b)
	}
	report, _ := json.MarshalIndent(map[string]any{
		"core_index_entries": len(entries), "core_static_esm_files": len(g.static), "core_static_code_bytes": core,
		"core_index_css_links": len(links), "core_css_raw_bytes": cssB, "lazy_esm_files": lzn, "lazy_esm_code_bytes": lz,
		"app_script_budget": appScriptBudget, "core_script_budget": coreScriptBudget, "lazy_core_budget": lazyCoreTotalBudget,
	}, "", "  ")
	t.Logf("core budget report (reproduce: go test ./internal/gui -run TestCoreBudgetReport -v):\n%s", report)
}

func TestCoreBudgetGraphFindsESMOnlyModule(t *testing.T) {
	files := map[string][]byte{
		"index.html":        []byte(`<script src="main.js"></script>`),
		"main.js":           []byte("// import('./from-comment.js')\nconst s = \"import('./from-string.js')\";\nimport './static-part.js';\nexport const boot = () => import('./lazy/unindexed.js');"),
		"static-part.js":    []byte("export const part = 1;"),
		"lazy/unindexed.js": []byte("import './helper.js'; export const hiddenModuleMarker = 42;"),
		"lazy/helper.js":    []byte("export const h = 1;"),
	}
	read := func(n string) ([]byte, error) {
		b, ok := files[n]
		if !ok {
			return nil, fs.ErrNotExist
		}
		return b, nil
	}
	g := esmModuleGraph([]string{"main.js"}, read)
	if !g.static["static-part.js"] {
		t.Fatal("static import from index script was not put in static closure")
	}
	if !g.lazy["lazy/unindexed.js"] || !g.lazy["lazy/helper.js"] {
		t.Fatalf("dynamic ESM module or its static child missing: lazy=%v", g.lazy)
	}
	if g.static["lazy/unindexed.js"] {
		t.Fatal("dynamically imported module wrongly counted as first-paint static module")
	}
	if filesContain(g.lazy, "from-comment.js") || filesContain(g.lazy, "from-string.js") {
		t.Fatal("comment/string literal produced a false import edge")
	}
	indexScripts := []string{"main.js"} // what the old index-only budget saw
	for _, got := range sortedKeys(g.lazy) {
		for _, i := range indexScripts {
			if i == got {
				t.Fatalf("fixture error: %s was indexed", got)
			}
		}
	}
	// A module that old measurement never counted must now push a bounded lazy total over its cap.
	lazyBytes, n, err := codeBytesOf(read, map[string]bool{"lazy/unindexed.js": true, "lazy/helper.js": true})
	if err != nil || n != 2 {
		t.Fatalf("lazy closure bytes not measurable: n=%d err=%v", n, err)
	}
	cap := codeBytes(files["lazy/unindexed.js"]) // fits only one of the two files
	if lazyBytes <= cap {
		t.Fatalf("hidden dependency bytes (%d) did not exceed single-file cap (%d)", lazyBytes, cap)
	}
}

func filesContain(m map[string]bool, suffix string) bool {
	for k := range m {
		if strings.HasSuffix(k, suffix) {
			return true
		}
	}
	return false
}
