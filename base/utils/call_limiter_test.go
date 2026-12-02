package utils

import (
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestCallLimiter(t *testing.T) {
	t.Parallel()

	pause := 10 * time.Millisecond
	oa := NewCallLimiter2(pause)
	var testWg sync.WaitGroup

	// One execution should gobble up the whole batch.
	// We are doing this without sleep in function, so dummy exec first to trigger first pause.
	oa.Do(func() {})
	// Start
	//
	// A round may be served by more than one execution: the 100 goroutines are
	// spawned by the loop below, and the ones that are scheduled only after the
	// running execution has finished legitimately start the next batch. The two
	// properties that matter are checked instead: the function must never run twice
	// at the same time, and a round must never pass without any execution - which is
	// what the old "only one execution per round" check turned into a flaky
	// "concurrent execution!" report.
	for round := range 10 {
		var (
			executions int32
			inFlight   atomic.Int32
		)

		testWg.Add(100)
		for range 100 {
			go func() {
				oa.Do(func() {
					if inFlight.Add(1) != 1 {
						t.Errorf("concurrent execution!")
					}
					defer inFlight.Add(-1)

					atomic.AddInt32(&executions, 1)
				})
				testWg.Done()
			}()
		}
		testWg.Wait()

		// Check if function was executed at least once.
		if executions == 0 {
			t.Errorf("no execution in round %d!", round)
		}
	}

	// Wait for 2x pause to reset.
	time.Sleep(2 * pause)

	// Continuous use with re-execution: one caller arrives every 1ms, one execution
	// takes 10ms and the limiter keeps a pause of 10ms between executions.
	//
	// The exact number of executions depends on how much the scheduler stretches the
	// 1ms arrivals - a loaded machine turns the nominal 100ms of arrivals into
	// several hundred milliseconds and therefore produces more executions - so it is
	// not pinned down by margins anymore. What is checked is what the limiter is
	// there for: the calls of a burst are bundled instead of being served one by one
	// (a run without bundling reports 100), the execution is repeated afterwards, no
	// two executions overlap, and the minimum pause between them is kept.
	var (
		startsMu sync.Mutex
		starts   []time.Time
	)
	testWg.Add(100)
	for range 100 {
		go func() {
			oa.Do(func() {
				startsMu.Lock()
				starts = append(starts, time.Now())
				startsMu.Unlock()

				time.Sleep(10 * time.Millisecond)
			})
			testWg.Done()
		}()

		// Start one goroutine every 1ms.
		time.Sleep(1 * time.Millisecond)
	}

	testWg.Wait()

	execs := len(starts)
	if execs < 2 {
		t.Errorf("expected the function to be re-executed after the first batch, got %d executions", execs)
	}
	if execs >= 100 {
		t.Errorf("expected the calls to be batched, but the function ran on every call (%d)", execs)
	}
	for i := 1; i < execs; i++ {
		if gap := starts[i].Sub(starts[i-1]); gap < pause-time.Millisecond {
			t.Errorf("execution %d started %s after the previous one, the limiter has to keep a pause of %s", i, gap, pause)
		}
	}

	// Wait for 2x pause to reset.
	time.Sleep(2 * pause)

	// Check if the limiter correctly handles panics.
	testWg.Add(100)
	for range 100 {
		go func() {
			defer func() {
				_ = recover()
				testWg.Done()
			}()
			oa.Do(func() {
				time.Sleep(1 * time.Millisecond)
				panic("test")
			})
		}()
		time.Sleep(100 * time.Microsecond)
	}
	testWg.Wait()
}
