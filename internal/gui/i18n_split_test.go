package gui

import (
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"reflect"
	"strings"
	"testing"
)

func TestI18NLocaleHTMLInjectsOnlyActiveDictionaryAndCachesIt(t *testing.T) {
	h := revalidated(http.FileServer(http.FS(staticFS())))
	get := func(target string) (*httptest.ResponseRecorder, string) {
		rw := httptest.NewRecorder()
		h.ServeHTTP(rw, httptest.NewRequest(http.MethodGet, target, nil))
		return rw, rw.Body.String()
	}
	langs := []string{"zh", "zh-TW", "ja", "de", "ko"}
	etags := map[string]string{}
	for _, lang := range langs {
		rw, body := get("/?locale=" + lang)
		if rw.Code != http.StatusOK {
			t.Fatalf("%s: status %d", lang, rw.Code)
		}
		wantTag := `<script src="js/i18n/` + lang + `.js?v=`
		if strings.Count(body, wantTag) != 1 || !strings.Contains(body, `<script data-i18n-dict="`+lang+`" src="js/i18n/core.js?v=`) {
			t.Errorf("%s: want exactly one injected dictionary script and marked core tag", lang)
		}
		for _, other := range append([]string{"i18n.js"}, langs...) {
			if other == lang {
				continue
			}
			if strings.Contains(body, `src="js/i18n/`+other+`.js`) || (other == "i18n.js" && strings.Contains(body, `src="i18n.js`)) {
				t.Errorf("%s: page also loads %s dictionary", lang, other)
			}
		}
		etags[lang] = rw.Header().Get("ETag")
		if i := strings.Index(body, wantTag); i >= 0 {
			rest := body[i+len(wantTag):]
			v := rest[:strings.Index(rest, `"`)]
			asset, _ := get("/js/i18n/" + lang + ".js?v=" + v)
			if asset.Code != http.StatusOK || !strings.Contains(asset.Header().Get("Cache-Control"), "immutable") {
				t.Errorf("%s.js?v=%s: status %d cache %q, want immutable", lang, v, asset.Code, asset.Header().Get("Cache-Control"))
			}
		}
	}
	en, enBody := get("/?locale=en")
	for _, lang := range langs {
		if strings.Contains(enBody, `src="js/i18n/`+lang+`.js`) {
			t.Errorf("English HTML references %s dictionary", lang)
		}
	}
	if strings.Contains(enBody, `src="i18n.js`) || !strings.Contains(enBody, `src="js/i18n/core.js?v=`) {
		t.Error("English HTML must load core.js and no dictionary script")
	}
	for lang, tag := range etags {
		if tag == en.Header().Get("ETag") {
			t.Errorf("%s page and English page share ETag %s", lang, tag)
		}
	}
	req := httptest.NewRequest(http.MethodGet, "/?locale=system", nil)
	req.Header.Set("Accept-Language", "ko-KR,ko;q=0.9,en;q=0.8")
	rw := httptest.NewRecorder()
	h.ServeHTTP(rw, req)
	if b, _ := io.ReadAll(rw.Result().Body); !strings.Contains(string(b), `src="js/i18n/ko.js?v=`) {
		t.Error("Accept-Language ko-KR with system locale did not select ko dictionary")
	}
}

func TestSplitDictionariesMatchRollbackMirror(t *testing.T) {
	mirror, err := os.ReadFile("assets/i18n.js")
	if err != nil {
		t.Fatal(err)
	}
	all := parsePageWords(string(mirror))
	for _, lang := range []string{"zh", "zh-TW", "ja", "de", "ko"} {
		b, err := os.ReadFile("assets/js/i18n/" + lang + ".js")
		if err != nil {
			t.Fatal(err)
		}
		s := string(b)
		open, close := strings.Index(s, "{"), strings.LastIndex(s, "});")
		if open < 0 || close <= open {
			t.Fatalf("%s: dictionary registration shape not recognized", lang)
		}
		key := lang
		if strings.Contains(lang, "-") {
			key = `"` + lang + `"`
		}
		wrapped := "const I18N = {\n  " + key + ": {" + s[open+1:close] + "\n};\n"
		got := parsePageWordsIn(wrapped, lang)[lang]
		if len(got) < 4000 || !reflect.DeepEqual(got, all[lang]) {
			t.Errorf("%s: split dictionary (%d keys) differs from mirror (%d keys)", lang, len(got), len(all[lang]))
		}
	}
}
