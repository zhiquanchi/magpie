package gui

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
)

type seqFitWindows struct {
	Windows
	mu      sync.Mutex
	applied []int
}

func (w *seqFitWindows) FitPanel(height int, _ Glide) {
	w.mu.Lock()
	w.applied = append(w.applied, height)
	w.mu.Unlock()
}

func (w *seqFitWindows) list() []int {
	w.mu.Lock()
	defer w.mu.Unlock()
	return append([]int(nil), w.applied...)
}

func TestWindowFitSeqIgnoresOutOfOrderRequests(t *testing.T) {
	w := &seqFitWindows{}
	h := Handler(w, nil)
	send := func(target string) int {
		rw := httptest.NewRecorder()
		h.ServeHTTP(rw, httptest.NewRequest(http.MethodPost, target, nil))
		return rw.Code
	}
	if code := send("/api/window/fit?h=520&seq=10"); code != http.StatusNoContent {
		t.Fatalf("first fit status = %d, want 204", code)
	}
	if code := send("/api/window/fit?h=410&seq=9"); code != http.StatusNoContent {
		t.Fatalf("stale fit status = %d, want success 204", code)
	}
	if code := send("/api/window/fit?h=610&seq=11"); code != http.StatusNoContent {
		t.Fatalf("newer fit status = %d, want 204", code)
	}
	got := w.list()
	if len(got) != 2 || got[0] != 520 || got[1] != 610 {
		t.Fatalf("applied heights = %v, want [520 610]: seq=9 must not apply", got)
	}
	// Unsequenced legacy callers still fit.
	send("/api/window/fit?h=430")
	if got = w.list(); got[len(got)-1] != 430 {
		t.Fatalf("legacy unsequenced fit was dropped: %v", got)
	}
}

func TestWindowFitSeqConcurrentLatestWins(t *testing.T) {
	w := &seqFitWindows{}
	h := Handler(w, nil)
	var wg sync.WaitGroup
	for i := 1; i <= 60; i++ {
		wg.Add(1)
		go func(seq int) {
			defer wg.Done()
			rw := httptest.NewRecorder()
			// Heights increase with seq; completion order is deliberately arbitrary.
			h.ServeHTTP(rw, httptest.NewRequest(http.MethodPost, fmt.Sprintf("/api/window/fit?h=%d&seq=%d", 1000+seq, seq), nil))
		}(i)
	}
	wg.Wait()
	applied := w.list()
	if len(applied) == 0 || applied[len(applied)-1] != 1060 {
		t.Fatalf("final applied fit is %v (last), want highest seq height 1060", lastInt(applied))
	}
	for i := 1; i < len(applied); i++ {
		if applied[i] <= applied[i-1] {
			t.Fatalf("applied heights not in seq order: %v", applied)
		}
	}
}

func lastInt(s []int) int {
	if len(s) == 0 {
		return 0
	}
	return s[len(s)-1]
}
